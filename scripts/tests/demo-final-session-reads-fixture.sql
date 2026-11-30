\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database()<>'mwd_reads_fixture' THEN RAISE EXCEPTION 'wrong database'; END IF; END $$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA mwd_pickup_private;
CREATE SCHEMA mwd_agents_private;
CREATE SCHEMA mwd_partners_private;
CREATE SCHEMA mwd_finance_private;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean NOT NULL DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users(id),not_after timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.user_id',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('fixture.jwt',true),'')::jsonb,'{}'::jsonb) $$;
CREATE TABLE public.mwd_admin_roles(user_id uuid,role text);
CREATE TABLE public.mwd_merchants(owner_user_id uuid,business_name text);
CREATE TABLE public.mwd_payment_requests(id uuid PRIMARY KEY,merchant_user_id uuid,status text,amount_cents bigint,currency_code text,description text);
CREATE TABLE public.mwd_operations(id uuid PRIMARY KEY,request_id uuid,kind text,source_user_id uuid,destination_user_id uuid,amount_cents bigint,created_at timestamptz DEFAULT now());
CREATE TABLE mwd_partners_private.partners(id uuid PRIMARY KEY,legal_name text,country_code text,review_status text);
CREATE TABLE mwd_agents_private.demo_assignments(user_id uuid,partner_id uuid,status text,expires_at timestamptz);
CREATE TABLE mwd_finance_private.demo_fee_routes(origin_country text,destination_country text,simulator_enabled boolean,country_name text,payout_currency text,min_fee_cents bigint,fee_bps integer,provider_cost_cents bigint,card_extra_cost_cents bigint);
CREATE TABLE mwd_finance_private.world_country_catalog(country_code text,country_name_es text,regulatory_status text);
\ir ../proposals/demo-reservation-session-guard.sql
CREATE OR REPLACE FUNCTION public.mwd_agent_my_scope_demo()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid:=auth.uid(); v_scopes jsonb;
begin
 if v_actor is null then raise exception 'Inicia sesión' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'partnerName',p.legal_name,'country',p.country_code,
  'expiresAt',a.expires_at,'readOnly',true,
  'canViewOrders',false,'canSimulatePickup',false
 ) order by p.country_code,p.legal_name),'[]'::jsonb) into v_scopes
 from mwd_agents_private.demo_assignments a
 join mwd_partners_private.partners p on p.id=a.partner_id
 where a.user_id=v_actor and a.status='active'
   and a.expires_at>clock_timestamp() and p.review_status<>'archived';
 return jsonb_build_object('mode','demo_only','scopes',v_scopes,
  'realPaymentsEnabled',false,'canPayCash',false);
end; $function$;
CREATE OR REPLACE FUNCTION public.mwd_get_payment_request_demo(p_payment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ DECLARE v_request public.mwd_payment_requests%rowtype; v_name text; v_actor uuid := auth.uid(); BEGIN IF v_actor IS NULL THEN RAISE EXCEPTION 'Debes iniciar sesion'; END IF; IF p_payment_id IS NULL THEN RAISE EXCEPTION 'Solicitud invalida'; END IF; SELECT * INTO v_request FROM public.mwd_payment_requests WHERE id=p_payment_id AND (status='pending' OR merchant_user_id=v_actor); IF NOT FOUND THEN RAISE EXCEPTION 'Solicitud no disponible'; END IF; SELECT business_name INTO v_name FROM public.mwd_merchants WHERE owner_user_id=v_request.merchant_user_id; RETURN jsonb_build_object('id',v_request.id,'business_name',v_name,'amount_cents',v_request.amount_cents,'currency_code',v_request.currency_code,'status',v_request.status,'description',v_request.description); END $function$;
CREATE OR REPLACE FUNCTION public.mwd_history_demo()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when auth.uid() is null then
    '[]'::jsonb
  else coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', h.id,
    'kind', h.kind,
    'source_user_id', h.source_user_id,
    'destination_user_id', h.destination_user_id,
    'amount_cents', h.amount_cents,
    'created_at', h.created_at,
    'is_merchant_payment', h.is_merchant_payment
  ) order by h.created_at desc), '[]'::jsonb)
  end
  from (
    select o.id, o.kind, o.source_user_id, o.destination_user_id, o.amount_cents, o.created_at,
      exists (
        select 1 from public.mwd_payment_requests p
        where p.id = o.request_id
          and p.merchant_user_id = o.destination_user_id
          and p.amount_cents = o.amount_cents
          and p.status = 'paid'
      ) as is_merchant_payment
    from public.mwd_operations o
    where auth.uid() is not null
      and (o.source_user_id = auth.uid() or o.destination_user_id = auth.uid())
    order by o.created_at desc
    limit 50
  ) h
$function$;
CREATE OR REPLACE FUNCTION public.mwd_quote_international_demo(p_destination_country text, p_amount_cents bigint, p_method text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_route mwd_finance_private.demo_fee_routes%rowtype;
  v_fee bigint;
  v_cost bigint;
  v_is_owner boolean;
  v_quote jsonb;
begin
  if v_actor is null then
    raise exception 'Inicia sesión para consultar la simulación'
      using errcode = '42501';
  end if;
  if p_destination_country is null or
     p_destination_country !~ '^[A-Z]{2}$'
     or p_amount_cents is null or p_amount_cents < 100 or p_amount_cents > 10000000
     or p_method not in ('bank','card') or p_method is null then
    raise exception 'Parámetros de simulación inválidos'
      using errcode = '22023';
  end if;

  select * into v_route from mwd_finance_private.demo_fee_routes
    where origin_country = 'US'
      and destination_country = p_destination_country
      and simulator_enabled is true;
  if not found then
    raise exception 'Ruta de simulación no disponible'
      using errcode = '22023';
  end if;

  v_fee := greatest(v_route.min_fee_cents,
    ceil(p_amount_cents::numeric * v_route.fee_bps::numeric / 10000)::bigint);
  v_cost := v_route.provider_cost_cents +
    case when p_method = 'card' then v_route.card_extra_cost_cents else 0 end;

  v_quote := pg_catalog.jsonb_build_object(
    'status', 'simulation_only',
    'origin', 'US',
    'destination', v_route.destination_country,
    'country', v_route.country_name,
    'sourceCurrency', 'USD',
    'destinationCurrency', v_route.payout_currency,
    'method', p_method,
    'amountCents', p_amount_cents,
    'feeCents', v_fee,
    'totalPayCents', p_amount_cents + v_fee,
    'receiverAmountCents',
      case when v_route.payout_currency = 'USD' then p_amount_cents else null end,
    'fxRate', case when v_route.payout_currency = 'USD' then 1 else null end,
    'realPaymentsEnabled', false
  );

  select exists (
    select 1 from public.mwd_admin_roles
    where user_id = v_actor and role = 'owner'
  ) into v_is_owner;
  if v_is_owner then
    v_quote := v_quote || pg_catalog.jsonb_build_object(
      'costEstimateCents', v_cost,
      'illustrativeMarginCents', v_fee - v_cost
    );
  end if;
  return v_quote;
end
$function$;
CREATE OR REPLACE FUNCTION public.mwd_world_countries_demo()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid:=auth.uid();
declare v_countries jsonb;
begin
  if v_actor is null then
    raise exception 'Es necesario iniciar sesión para consultar países'
      using errcode='42501';
  end if;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'code', c.country_code,
    'name', c.country_name_es,
    'status', c.regulatory_status,
    'demoAvailable', exists(
      select 1 from mwd_finance_private.demo_fee_routes r
       where r.origin_country='US' and r.destination_country=c.country_code
         and r.simulator_enabled is true
    ),
    'realPaymentsEnabled',false
  ) order by c.country_name_es), '[]'::jsonb) into v_countries
  from mwd_finance_private.world_country_catalog c;
  return v_countries;
end $function$;
REVOKE ALL ON FUNCTION public.mwd_agent_my_scope_demo(),public.mwd_get_payment_request_demo(uuid),public.mwd_history_demo(),public.mwd_quote_international_demo(text,bigint,text),public.mwd_world_countries_demo() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_agent_my_scope_demo(),public.mwd_get_payment_request_demo(uuid),public.mwd_history_demo(),public.mwd_quote_international_demo(text,bigint,text),public.mwd_world_countries_demo() TO authenticated;
SELECT set_config('mwd.disposable_fixture','final-reads-20261130',false);
\ir ../proposals/demo-final-session-reads-rehearsal.sql
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
INSERT INTO auth.sessions(id,user_id) VALUES ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002');
INSERT INTO public.mwd_admin_roles VALUES ('00000000-0000-4000-8000-000000000001','owner');
INSERT INTO public.mwd_merchants VALUES ('00000000-0000-4000-8000-000000000001','Fixture merchant');
INSERT INTO public.mwd_payment_requests VALUES ('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','pending',1000,'MWD','fixture pending'),('20000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','paid',2000,'MWD','fixture paid');
INSERT INTO public.mwd_operations(id,request_id,kind,source_user_id,destination_user_id,amount_cents) VALUES ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','transfer','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001',2000),('30000000-0000-4000-8000-000000000002',gen_random_uuid(),'transfer','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003',1000);
INSERT INTO mwd_partners_private.partners VALUES ('40000000-0000-4000-8000-000000000001','Fixture partner','HN','active');
INSERT INTO mwd_agents_private.demo_assignments VALUES ('00000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','active',clock_timestamp()+interval '1 hour');
INSERT INTO mwd_finance_private.demo_fee_routes VALUES ('US','HN',true,'Honduras','HNL',100,200,50,25);
INSERT INTO mwd_finance_private.world_country_catalog VALUES ('HN','Honduras','fixture');
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
SET ROLE authenticated;
DO $$ DECLARE j jsonb; BEGIN
 IF jsonb_array_length(public.mwd_agent_my_scope_demo()->'scopes')<>1 THEN RAISE EXCEPTION 'agent own scope'; END IF;
 IF public.mwd_get_payment_request_demo('20000000-0000-4000-8000-000000000002')->>'status' IS DISTINCT FROM 'paid' THEN RAISE EXCEPTION 'merchant own request'; END IF;
 j:=public.mwd_history_demo();
 IF jsonb_array_length(j)<>1 OR j->0->>'id' IS DISTINCT FROM '30000000-0000-4000-8000-000000000001' OR j->0->>'is_merchant_payment' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'history ownership or settlement flag'; END IF;
 j:=public.mwd_quote_international_demo('HN',1000,'card');
 IF j->>'feeCents' IS DISTINCT FROM '100' OR j->>'costEstimateCents' IS DISTINCT FROM '75' OR j->>'realPaymentsEnabled' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'quote owner'; END IF;
 IF jsonb_array_length(public.mwd_world_countries_demo())<>1 THEN RAISE EXCEPTION 'country catalog'; END IF;
END $$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mwd_agent_my_scope_demo(); RAISE EXCEPTION 'revoked scope'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_get_payment_request_demo('20000000-0000-4000-8000-000000000002'); RAISE EXCEPTION 'revoked payment'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_history_demo(); RAISE EXCEPTION 'revoked history'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_quote_international_demo('HN',1000,'bank'); RAISE EXCEPTION 'revoked quote'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_world_countries_demo(); RAISE EXCEPTION 'revoked countries'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000002',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"}',false);
DO $$ DECLARE j jsonb; BEGIN
 IF jsonb_array_length(public.mwd_agent_my_scope_demo()->'scopes')<>0 THEN RAISE EXCEPTION 'scope leak'; END IF;
 IF public.mwd_get_payment_request_demo('20000000-0000-4000-8000-000000000001')->>'status' IS DISTINCT FROM 'pending' THEN RAISE EXCEPTION 'pending payment unavailable'; END IF;
 BEGIN PERFORM public.mwd_get_payment_request_demo('20000000-0000-4000-8000-000000000002'); RAISE EXCEPTION 'unexpected access'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Solicitud no disponible' THEN RAISE; END IF; END;
 IF jsonb_array_length(public.mwd_history_demo())<>2 THEN RAISE EXCEPTION 'history participant access'; END IF;
 j:=public.mwd_quote_international_demo('HN',1000,'bank');
 IF j ? 'costEstimateCents' OR j ? 'illustrativeMarginCents' THEN RAISE EXCEPTION 'owner quote data leak'; END IF;
 IF jsonb_array_length(public.mwd_world_countries_demo())<>1 THEN RAISE EXCEPTION 'valid catalog unavailable'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN IF (SELECT count(*) FROM public.mwd_operations)<>2 OR (SELECT count(*) FROM public.mwd_payment_requests)<>2 THEN RAISE EXCEPTION 'unexpected mutation'; END IF; END $$;
\echo PASS final session read rehearsal
