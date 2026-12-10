-- Synthetic fixture for the manual integrated session rehearsal, PostgreSQL 17.
-- Not a clone, backup, or migration. No real accounts or data.
-- Provision the named empty local database and unprivileged fixture roles separately.
-- Run only with explicit authorization: psql -X -v ON_ERROR_STOP=1 -f <this file>.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='15s';
DO $guard$
BEGIN
 IF current_database()<>'mwd_rls_fixture' OR inet_server_addr() IS NOT NULL
 OR current_user<>'postgres'
 OR shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()),'pg_database')
 IS DISTINCT FROM 'MWD_DISPOSABLE_RLS_FIXTURE_ONLY'
 OR current_setting('server_version_num')::integer NOT BETWEEN 170000 AND 179999
 THEN RAISE EXCEPTION 'Marked local PostgreSQL 17 fixture required'; END IF;
 IF EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='auth' OR nspname LIKE 'mwd\_%' ESCAPE '\')
 OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f'))
 THEN RAISE EXCEPTION 'Fixture must be empty'; END IF;
 IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon','authenticated') AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb AND NOT rolcanlogin)<>2
 OR EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.member WHERE r.rolname IN ('anon','authenticated'))
 THEN RAISE EXCEPTION 'Expected isolated unprivileged fixture roles'; END IF;
END
$guard$;
CREATE SCHEMA auth;
CREATE SCHEMA mwd_pickup_private;
CREATE SCHEMA mwd_finance_private;
CREATE SCHEMA mwd_core;
CREATE SCHEMA mwd_planning;
REVOKE ALL ON SCHEMA mwd_pickup_private,mwd_finance_private,mwd_core,mwd_planning FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA auth,public TO authenticated;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE SET search_path TO '' AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE SET search_path TO '' AS $$ SELECT nullif(auth.jwt()->>'sub','')::uuid $$;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean NOT NULL DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),not_after timestamptz);
CREATE TABLE public.mwd_wallets(user_id uuid PRIMARY KEY,balance_cents bigint NOT NULL,account_code text UNIQUE NOT NULL,reserved_cents bigint NOT NULL DEFAULT 0);
CREATE TABLE public.mwd_operations(id uuid PRIMARY KEY,actor_id uuid NOT NULL,request_id uuid NOT NULL,kind text NOT NULL,source_user_id uuid,destination_user_id uuid,amount_cents bigint NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(actor_id,request_id));
CREATE TABLE public.mwd_admin_roles(user_id uuid PRIMARY KEY,role text NOT NULL);
CREATE TABLE public.mwd_profiles(user_id uuid PRIMARY KEY,display_name text NOT NULL);
CREATE TABLE public.mwd_merchants(owner_user_id uuid PRIMARY KEY,business_name text NOT NULL,country_code text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.mwd_payment_requests(id uuid PRIMARY KEY,merchant_user_id uuid NOT NULL REFERENCES public.mwd_merchants(owner_user_id),amount_cents bigint NOT NULL,currency_code text NOT NULL DEFAULT 'MWD',description text,status text NOT NULL DEFAULT 'pending',created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE mwd_finance_private.demo_fee_routes(origin_country text,destination_country text,country_name text,payout_currency text,fee_bps integer,min_fee_cents bigint,provider_cost_cents bigint,card_extra_cost_cents bigint,simulator_enabled boolean,real_payments_enabled boolean,PRIMARY KEY(origin_country,destination_country));
CREATE TABLE mwd_finance_private.world_country_catalog(country_code text PRIMARY KEY,country_name_es text,regulatory_status text);
-- Minimal catalog stand-ins; intentionally no RLS before the rehearsal.
CREATE TABLE mwd_core.countries(id integer PRIMARY KEY);
CREATE TABLE mwd_core.country_currencies(id integer PRIMARY KEY);
CREATE TABLE mwd_core.currencies(id integer PRIMARY KEY);
CREATE TABLE mwd_core.payment_corridors(id integer PRIMARY KEY);
CREATE TABLE mwd_planning.requirements(id integer PRIMARY KEY);
ALTER TABLE public.mwd_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mwd_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mwd_admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mwd_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mwd_merchants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mwd_payment_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY mwd_admin_roles_read_own ON public.mwd_admin_roles FOR SELECT TO authenticated USING ((SELECT auth.uid())=user_id);
CREATE POLICY mwd_merchants_insert_own ON public.mwd_merchants FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid())=owner_user_id);
CREATE POLICY mwd_merchants_select_own ON public.mwd_merchants FOR SELECT TO authenticated USING ((SELECT auth.uid())=owner_user_id);
CREATE POLICY mwd_merchants_update_own ON public.mwd_merchants FOR UPDATE TO authenticated USING ((SELECT auth.uid())=owner_user_id) WITH CHECK ((SELECT auth.uid())=owner_user_id);
CREATE POLICY mwd_operations_read_participant ON public.mwd_operations FOR SELECT TO authenticated USING ((SELECT auth.uid())=source_user_id OR (SELECT auth.uid())=destination_user_id);
CREATE POLICY mwd_payment_requests_insert_merchant ON public.mwd_payment_requests FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid())=merchant_user_id AND status='pending');
CREATE POLICY mwd_payment_requests_select_merchant ON public.mwd_payment_requests FOR SELECT TO authenticated USING ((SELECT auth.uid())=merchant_user_id);
CREATE POLICY mwd_profiles_read_own ON public.mwd_profiles FOR SELECT TO authenticated USING ((SELECT auth.uid())=user_id);
CREATE POLICY mwd_profiles_update_own ON public.mwd_profiles FOR UPDATE TO authenticated USING ((SELECT auth.uid())=user_id) WITH CHECK ((SELECT auth.uid())=user_id);
CREATE POLICY mwd_wallets_read_own ON public.mwd_wallets FOR SELECT TO authenticated USING ((SELECT auth.uid())=user_id);
GRANT SELECT ON public.mwd_wallets,public.mwd_operations,public.mwd_admin_roles,public.mwd_profiles,public.mwd_merchants,public.mwd_payment_requests TO authenticated;
GRANT UPDATE(display_name) ON public.mwd_profiles TO authenticated;
GRANT INSERT(business_name,country_code,created_at,owner_user_id),UPDATE(business_name,country_code) ON public.mwd_merchants TO authenticated;
GRANT INSERT(amount_cents,created_at,currency_code,description,id,merchant_user_id,status) ON public.mwd_payment_requests TO authenticated;

CREATE FUNCTION mwd_pickup_private.has_live_reservation_session_v1()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); j jsonb:=auth.jwt(); sid text;
BEGIN
 IF u IS NULL OR j->>'role' IS DISTINCT FROM 'authenticated'
 OR j->>'is_anonymous' IS DISTINCT FROM 'false' THEN RETURN false; END IF;
 sid:=j->>'session_id';
 IF sid IS NULL OR sid !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM auth.sessions s JOIN auth.users a ON a.id=s.user_id
 WHERE s.id=sid::uuid AND s.user_id=u AND (s.not_after IS NULL OR s.not_after>statement_timestamp())
 AND a.is_anonymous IS FALSE AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=statement_timestamp()));
END $fn$;
REVOKE ALL ON FUNCTION mwd_pickup_private.has_live_reservation_session_v1() FROM PUBLIC,anon,authenticated;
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
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
INSERT INTO auth.sessions VALUES
 ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001',NULL),
 ('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002',NULL),
 ('10000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001',now()-interval '1 day');
INSERT INTO public.mwd_wallets(user_id,balance_cents,account_code) VALUES ('00000000-0000-4000-8000-000000000001',10000,'SYNTH-A'),('00000000-0000-4000-8000-000000000002',20000,'SYNTH-B');
INSERT INTO public.mwd_admin_roles VALUES ('00000000-0000-4000-8000-000000000001','owner');
INSERT INTO public.mwd_profiles VALUES ('00000000-0000-4000-8000-000000000001','Synthetic A'),('00000000-0000-4000-8000-000000000002','Synthetic B');
INSERT INTO public.mwd_operations(id,actor_id,request_id,kind,source_user_id,amount_cents) VALUES
 ('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','contribution','00000000-0000-4000-8000-000000000001',100),
 ('20000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','contribution','00000000-0000-4000-8000-000000000002',200);
INSERT INTO mwd_finance_private.demo_fee_routes VALUES ('US','HN','Honduras','HNL',110,50,30,10,true,false);
INSERT INTO mwd_finance_private.world_country_catalog VALUES ('HN','Honduras','simulation_only');
-- Fail closed if PostgreSQL deparsing or reconstructed baseline differs.
DO $fingerprints$
BEGIN
 IF md5(pg_get_functiondef('public.mwd_history_demo()'::regprocedure)) IS DISTINCT FROM 'ffebc25f4a31ce7153b84a8bbbf14796'
 OR md5(pg_get_functiondef('public.mwd_quote_international_demo(text,bigint,text)'::regprocedure)) IS DISTINCT FROM '10ca7a495ebbb3fe54c44f1c9b7f0b88'
 OR md5(pg_get_functiondef('public.mwd_world_countries_demo()'::regprocedure)) IS DISTINCT FROM '9bd1d9b0b5ff5a3ba094346dc1d26049'
 OR md5(pg_get_functiondef('mwd_pickup_private.has_live_reservation_session_v1()'::regprocedure)) IS DISTINCT FROM '444c0074c04712edb97ae03cefafeb02'
 OR (SELECT md5(string_agg(row(tablename,policyname,permissive,cmd,roles,qual,with_check)::text,E'\n' ORDER BY tablename,policyname)) FROM pg_policies WHERE schemaname='public' AND tablename IN ('mwd_wallets','mwd_operations','mwd_admin_roles','mwd_profiles','mwd_merchants','mwd_payment_requests')) IS DISTINCT FROM 'a991f903728535dcc2749fc1abcaf7d8'
 THEN RAISE EXCEPTION 'Fixture baseline mismatch; do not repin without review'; END IF;
END
$fingerprints$;
-- This COMMIT persists synthetic fixture setup ONLY, not any security proposal.
COMMIT;
