-- PROPOSAL ONLY. Not a migration. Do not execute on shared DEMO or production.
-- Review and rehearse on an isolated database with the exact baseline.
-- Existing response contracts preserved: history returns [] for invalid session,
-- other endpoints reject with 42501. Existing grants are unchanged by replacement.
-- Mandatory rollback even on successful rehearsal; no commit in this file.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
DO $fixture_guard$
BEGIN
 IF current_database() <> 'mwd_rls_fixture'
 OR shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()),'pg_database')
 IS DISTINCT FROM 'MWD_DISPOSABLE_RLS_FIXTURE_ONLY'
 THEN RAISE EXCEPTION 'Disposable fixture required'; END IF;
END
$fixture_guard$;
DO $baseline$
BEGIN
  IF md5(pg_get_functiondef('public.mwd_history_demo()'::regprocedure)) IS DISTINCT FROM 'ffebc25f4a31ce7153b84a8bbbf14796' THEN
    RAISE EXCEPTION 'Unexpected baseline; stop and review';
  END IF;
  IF md5(pg_get_functiondef('public.mwd_quote_international_demo(text,bigint,text)'::regprocedure)) IS DISTINCT FROM '10ca7a495ebbb3fe54c44f1c9b7f0b88' THEN
    RAISE EXCEPTION 'Unexpected baseline; stop and review';
  END IF;
  IF md5(pg_get_functiondef('public.mwd_world_countries_demo()'::regprocedure)) IS DISTINCT FROM '9bd1d9b0b5ff5a3ba094346dc1d26049' THEN
    RAISE EXCEPTION 'Unexpected baseline; stop and review';
  END IF;
END;
$baseline$;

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
      and mwd_pickup_private.has_live_reservation_session_v1()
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
  if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() then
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
  if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() then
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

-- Required future differential checks: valid/invalid/expired/revoked session,
-- own history only, existing owner-only quote fields and unchanged country catalog.
-- App.js refreshAccount uses direct table reads, not mwd_history_demo.
-- This proposal does NOT protect those paths. Require separate RLS session
-- enforcement and a differential review before declaring session closure.
ROLLBACK;
