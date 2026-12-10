-- PROPOSAL ONLY: differential rehearsal; never execute on hosted DEMO.
-- Extracted unchanged from joint-session candidate blob 2496305a2b1ac6d66c214b586da9d43e446d0f58.
-- New subset not yet tested; requires separate authorization for rehearsal.
-- Keep original full proposal and its regression evidence unchanged.
-- No commercial settlement, conversion or pickup changes.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL statement_timeout='20s';
SET LOCAL lock_timeout='2s';
DO $gate$
BEGIN
 IF current_database()<>'mwd_joint_session_differential_fixture'
 OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'joint-session-differential-20261210'
 OR current_setting('server_version_num')::int/10000<>17
 OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database())
    IS DISTINCT FROM 'MWD_DISPOSABLE_JOINT_SESSION_DIFFERENTIAL_20261210'
 THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF;
 IF (WITH expected(signature,digest,auth_exec) AS (VALUES
 ('public.mwd_history_demo()','ffebc25f4a31ce7153b84a8bbbf14796',true),
 ('public.mwd_quote_international_demo(text,bigint,text)','10ca7a495ebbb3fe54c44f1c9b7f0b88',true),
 ('public.mwd_world_countries_demo()','9bd1d9b0b5ff5a3ba094346dc1d26049',true),
 ('mwd_pickup_private.has_live_reservation_session_v1()','444c0074c04712edb97ae03cefafeb02',false)
 ) SELECT count(*) FROM expected e JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
 WHERE CASE WHEN p.prokind='f' THEN md5(pg_get_functiondef(p.oid)) END=e.digest
 AND pg_get_userbyid(p.proowner)='postgres'
 AND p.provolatile='s' AND p.prosecdef AND p.proconfig=ARRAY['search_path=""']::text[]
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 AND has_function_privilege('authenticated',p.oid,'EXECUTE')=e.auth_exec)<>4
 THEN RAISE EXCEPTION 'DIFFERENTIAL_BASELINE_MISMATCH'; END IF;
END $gate$;
CREATE TEMP TABLE mwd_differential_metadata_before ON COMMIT DROP AS
 SELECT p.oid, to_jsonb(p)-ARRAY['prosrc','prolang','prosqlbody'] AS metadata
 FROM pg_proc p WHERE p.oid IN (to_regprocedure('public.mwd_history_demo()'),to_regprocedure('public.mwd_quote_international_demo(text,bigint,text)'),to_regprocedure('public.mwd_world_countries_demo()'));
CREATE OR REPLACE FUNCTION public.mwd_history_demo()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF auth.uid() IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Inicia sesión' USING ERRCODE='42501'; END IF;
 RETURN (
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
 );
END;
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
  IF v_actor IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN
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
  IF v_actor IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN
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
DO $verify$
BEGIN
 IF (SELECT count(*) FROM mwd_differential_metadata_before)<>3 OR EXISTS (
 SELECT 1 FROM mwd_differential_metadata_before b LEFT JOIN pg_proc p ON p.oid=b.oid
 WHERE p.oid IS NULL OR (to_jsonb(p)-ARRAY['prosrc','prolang','prosqlbody']) IS DISTINCT FROM b.metadata
 OR p.prolang<>(SELECT oid FROM pg_language WHERE lanname='plpgsql')
 OR position('mwd_pickup_private.has_live_reservation_session_v1()' in p.prosrc)=0
 ) THEN RAISE EXCEPTION 'DIFFERENTIAL_METADATA_MISMATCH'; END IF;
END $verify$;
\ir ../tests/demo-session-remaining-three-behavior.sql
-- Deliberately roll back; this is a structural and behavioral rehearsal, not installer.
ROLLBACK;
