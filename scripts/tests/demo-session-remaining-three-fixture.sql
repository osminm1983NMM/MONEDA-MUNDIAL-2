\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database()<>'mwd_joint_session_differential_fixture' THEN RAISE EXCEPTION 'wrong database'; END IF; END $$;
DO $fixture_guard$ BEGIN
 IF current_setting('server_version_num')::int/10000<>17
 OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM 'MWD_DISPOSABLE_JOINT_SESSION_DIFFERENTIAL_20261210'
 THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF;
END $fixture_guard$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA mwd_pickup_private;
CREATE SCHEMA mwd_swap_private;
CREATE SCHEMA mwd_finance_private;
CREATE SCHEMA extensions;
CREATE SCHEMA mwd_agents_private;
CREATE SCHEMA mwd_partners_private;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean NOT NULL DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users(id),not_after timestamptz);
CREATE TABLE public.mwd_wallets(user_id uuid PRIMARY KEY,account_code text);
CREATE TABLE mwd_swap_private.demo_quotes(id uuid PRIMARY KEY,user_id uuid,status text,expires_at timestamptz,from_asset text,to_asset text,amount_in_micro bigint,amount_out_micro bigint,fee_out_micro bigint);
CREATE TABLE mwd_swap_private.demo_conversions(id uuid PRIMARY KEY,quote_id uuid,user_id uuid,from_asset text,to_asset text,amount_in_micro bigint,amount_out_micro bigint,fee_out_micro bigint,stable_per_coin numeric,settled_at timestamptz);
CREATE TABLE mwd_swap_private.demo_balances(user_id uuid,asset_code text,balance_micro bigint,PRIMARY KEY(user_id,asset_code));
CREATE TABLE mwd_pickup_private.demo_orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),sender_user_id uuid NOT NULL,client_request_id uuid NOT NULL,destination_country text,amount_cents bigint,pickup_code_sha256 text,expires_at timestamptz,created_at timestamptz DEFAULT clock_timestamp(),processed_at timestamptz,currency_code text DEFAULT 'MWD',status text DEFAULT 'pending',UNIQUE(sender_user_id,client_request_id));
CREATE TABLE mwd_pickup_private.demo_order_events(order_id uuid,event_kind text,actor_id uuid);
CREATE TABLE public.mwd_admin_roles(user_id uuid,role text);
CREATE TABLE public.mwd_merchants(owner_user_id uuid,business_name text);
CREATE TABLE mwd_partners_private.partners(id uuid PRIMARY KEY,legal_name text,country_code text,review_status text);
CREATE TABLE mwd_agents_private.demo_assignments(user_id uuid,partner_id uuid,status text,expires_at timestamptz);
CREATE TABLE mwd_finance_private.world_country_catalog(country_code text,country_name_es text,regulatory_status text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.user_id',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('fixture.jwt',true),'')::jsonb,'{}'::jsonb) $$;
CREATE FUNCTION mwd_swap_private.ensure_demo_balances(u uuid) RETURNS void LANGUAGE sql AS $$ INSERT INTO mwd_swap_private.demo_balances VALUES (u,'COIN',1000000),(u,'STABLE',1000000) ON CONFLICT DO NOTHING $$;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE TABLE public.mwd_payment_requests(id uuid PRIMARY KEY,merchant_user_id uuid NOT NULL,status text NOT NULL,amount_cents bigint,currency_code text,description text);
CREATE TABLE public.mwd_operations(id uuid PRIMARY KEY,actor_id uuid,request_id uuid,kind text,source_user_id uuid,destination_user_id uuid,amount_cents bigint,created_at timestamptz DEFAULT now());
CREATE TABLE mwd_finance_private.demo_fee_routes(origin_country text,destination_country text,simulator_enabled boolean,real_payments_enabled boolean,country_name text,payout_currency text,min_fee_cents bigint,fee_bps integer,provider_cost_cents bigint,card_extra_cost_cents bigint);
\ir ../proposals/demo-reservation-session-guard.sql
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
REVOKE ALL ON FUNCTION public.mwd_history_demo(),public.mwd_quote_international_demo(text,bigint,text),public.mwd_world_countries_demo() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_history_demo(),public.mwd_quote_international_demo(text,bigint,text),public.mwd_world_countries_demo() TO authenticated;
SELECT set_config('mwd.disposable_fixture','joint-session-differential-20261210',false);
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
INSERT INTO auth.sessions(id,user_id) VALUES ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002');
INSERT INTO public.mwd_admin_roles VALUES ('00000000-0000-4000-8000-000000000001','owner');
INSERT INTO public.mwd_operations(id,actor_id,request_id,kind,source_user_id,destination_user_id,amount_cents) VALUES
 ('30000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','transfer','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003',100),
 ('30000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002','transfer','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003',200);
INSERT INTO mwd_finance_private.demo_fee_routes VALUES ('US','HN',true,false,'Honduras','HNL',100,200,50,25);
INSERT INTO mwd_finance_private.world_country_catalog VALUES ('HN','Honduras','fixture');
CREATE TEMP TABLE original_definitions AS SELECT oid,md5(pg_get_functiondef(oid)) AS digest,to_jsonb(p) AS metadata FROM pg_proc p WHERE oid IN (to_regprocedure('public.mwd_history_demo()'),to_regprocedure('public.mwd_quote_international_demo(text,bigint,text)'),to_regprocedure('public.mwd_world_countries_demo()'),to_regprocedure('mwd_pickup_private.has_live_reservation_session_v1()'));
-- Record exact baseline outputs and data locally in the synthetic fixture.
CREATE TEMP TABLE mwd_three_expected(actor text PRIMARY KEY,jwt text NOT NULL,history jsonb,quote jsonb,countries jsonb);
DO $baseline$
DECLARE actor text; sid text; claims text;
BEGIN
 FOR actor,sid IN VALUES
 ('00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002')
 LOOP
  claims:=jsonb_build_object('role','authenticated','is_anonymous',false,'session_id',sid)::text;
  PERFORM set_config('fixture.user_id',actor,false);
  PERFORM set_config('fixture.jwt',claims,false);
  INSERT INTO mwd_three_expected VALUES(actor,claims,public.mwd_history_demo(),public.mwd_quote_international_demo('HN',10000,'card'),public.mwd_world_countries_demo());
 END LOOP;
END $baseline$;
GRANT SELECT ON mwd_three_expected TO authenticated;
CREATE TEMP TABLE mwd_three_data_before AS SELECT
 (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM public.mwd_operations t) AS operations,
 (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM auth.sessions t) AS sessions,
 (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM auth.users t) AS users,
 (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.destination_country) FROM mwd_finance_private.demo_fee_routes t) AS routes,
 (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.country_code) FROM mwd_finance_private.world_country_catalog t) AS countries;
-- Execute exact proposal, including its intentional rollback; then verify the original four definitions.
\ir ../proposals/demo-session-remaining-three-rehearsal.sql
DO $$ BEGIN
 IF (SELECT count(*) FROM original_definitions)<>4 OR EXISTS (
 SELECT 1 FROM original_definitions b LEFT JOIN pg_proc p ON p.oid=b.oid
 WHERE p.oid IS NULL OR md5(pg_get_functiondef(p.oid)) IS DISTINCT FROM b.digest OR to_jsonb(p) IS DISTINCT FROM b.metadata
 ) THEN RAISE EXCEPTION 'ORIGINAL_DEFINITION_OR_ACL_NOT_RESTORED'; END IF;
 IF EXISTS (SELECT 1 FROM mwd_three_data_before b WHERE
 b.operations IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM public.mwd_operations t)
 OR b.sessions IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM auth.sessions t)
 OR b.users IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM auth.users t)
 OR b.routes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.destination_country) FROM mwd_finance_private.demo_fee_routes t)
 OR b.countries IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.country_code) FROM mwd_finance_private.world_country_catalog t))
 THEN RAISE EXCEPTION 'FIXTURE_DATA_CHANGED'; END IF;
END $$;
\echo PASS: differential structural rehearsal rolled back; exact original function catalog preserved
