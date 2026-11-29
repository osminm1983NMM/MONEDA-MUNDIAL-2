-- DEMO only: install previously tested owner session checks without changing grants or business logic.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $guard$ BEGIN
 IF current_database()<>'postgres' OR current_user<>'postgres'
 OR md5(pg_get_functiondef(to_regprocedure('mwd_partners_private.assert_owner()'))) IS DISTINCT FROM '1ee48db56e2b3257698dfe6c17451a92'
 OR md5(pg_get_functiondef(to_regprocedure('mwd_remittance_demo_private.assert_owner()'))) IS DISTINCT FROM '3ae0d558762bf86cc83e47acedb068f8'
 OR md5(pg_get_functiondef(to_regprocedure('public.mwd_owner_demo_fee_catalog()'))) IS DISTINCT FROM '74f1cc1704552b508c21c4bcfc98729f'
 OR md5(pg_get_functiondef(to_regprocedure('public.mwd_owner_summary_demo()'))) IS DISTINCT FROM '8dd865f27967ba5c06e3b63c7ed325c4'
 OR md5(pg_get_functiondef(to_regprocedure('public.mwd_owner_update_demo_fee(text,integer,bigint)'))) IS DISTINCT FROM '63a93ad6e510cff5e4aa354f772d0bee'
 OR to_regprocedure('mwd_pickup_private.has_live_reservation_session_v1()') IS NULL
 THEN RAISE EXCEPTION 'OWNER_SESSION_PRECONDITION_FAILED'; END IF;
END $guard$;
CREATE TEMP TABLE owner_rpc_acl_before ON COMMIT DROP AS SELECT p.oid,p.proacl,p.proowner FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE (n.nspname='public' AND p.proname LIKE 'mwd_owner_%') OR (n.nspname IN ('mwd_partners_private','mwd_remittance_demo_private') AND p.proname='assert_owner');
-- PROPOSAL: require a current non-anonymous session as well as the owner role.
-- Five reviewed entry points cover 38 owner RPCs; preserve existing error messages and business logic.
-- Test in disposable databases before hosted deployment.

CREATE OR REPLACE FUNCTION mwd_partners_private.assert_owner()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid := auth.uid();
begin
  if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() or not exists (
    select 1 from public.mwd_admin_roles r
    where r.user_id = v_actor and r.role = 'owner'
  ) then
    raise exception 'Acceso exclusivo del propietario'
      using errcode = '42501';
  end if;
  return v_actor;
end; $function$;

CREATE OR REPLACE FUNCTION mwd_remittance_demo_private.assert_owner()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid := auth.uid();
begin
  if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() or not exists (
    select 1 from public.mwd_admin_roles r
    where r.user_id=v_actor and r.role='owner'
  ) then
    raise exception 'Acceso exclusivo del propietario a remesas ficticias'
      using errcode='42501';
  end if;
  return v_actor;
end; $function$;

CREATE OR REPLACE FUNCTION public.mwd_owner_demo_fee_catalog()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_actor uuid := auth.uid();
 v_rows jsonb;
begin
 if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() or not exists (
   select 1 from public.mwd_admin_roles where user_id=v_actor and role='owner'
 ) then raise exception 'Solo el propietario puede consultar este catálogo'
   using errcode='42501'; end if;
 select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
     'destination',r.destination_country,
     'country',r.country_name,
     'currency',r.payout_currency,
     'feeBps',r.fee_bps,
     'minFeeCents',r.min_fee_cents,
     'providerCostCents',r.provider_cost_cents,
     'cardExtraCostCents',r.card_extra_cost_cents,
     'simulationEnabled',r.simulator_enabled,
     'realPaymentsEnabled',r.real_payments_enabled,
     'updatedAt',r.updated_at
   ) order by r.country_name), '[]'::jsonb)
 into v_rows from mwd_finance_private.demo_fee_routes r where r.origin_country='US';
 return v_rows;
end $function$;

CREATE OR REPLACE FUNCTION public.mwd_owner_summary_demo()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null or not mwd_pickup_private.has_live_reservation_session_v1() or not exists
     (select 1 from public.mwd_admin_roles
      where user_id = auth.uid() and role = 'owner') then
    raise exception 'Acceso denegado' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'cuentas', (select count(*) from public.mwd_wallets),
    'comercios', (select count(*) from public.mwd_merchants),
    'transferencias', (select count(*) from public.mwd_operations where kind='transfer'),
    'aportaciones', (select count(*) from public.mwd_operations where kind='contribution'),
    'cobros_pagados', (select count(*) from public.mwd_payment_requests where status='paid'),
    'saldo_demo_centavos', (select coalesce(sum(balance_cents),0) from public.mwd_wallets)
  );
end
$function$;

CREATE OR REPLACE FUNCTION public.mwd_owner_update_demo_fee(p_destination_country text, p_fee_bps integer, p_min_fee_cents bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_actor uuid := auth.uid();
 v_current mwd_finance_private.demo_fee_routes%rowtype;
 v_new mwd_finance_private.demo_fee_routes%rowtype;
begin
 if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() or not exists (
   select 1 from public.mwd_admin_roles where user_id=v_actor and role='owner'
 ) then raise exception 'Solo el propietario puede cambiar tarifas ficticias'
   using errcode='42501'; end if;
 if p_destination_country is null or p_destination_country !~ '^[A-Z]{2}$'
    or p_fee_bps is null or p_fee_bps < 10 or p_fee_bps > 1000
    or p_min_fee_cents is null or p_min_fee_cents < 0 or p_min_fee_cents > 5000
 then raise exception 'Valores fuera de límites de simulación'
    using errcode='22023'; end if;
 select * into v_current
 from mwd_finance_private.demo_fee_routes
 where origin_country='US' and destination_country=p_destination_country
   and simulator_enabled=true and real_payments_enabled=false
 for update;
 if not found then
   raise exception 'Ruta ficticia no disponible'
   using errcode='22023';
 end if;
 if v_current.fee_bps=p_fee_bps and v_current.min_fee_cents=p_min_fee_cents then
   return pg_catalog.jsonb_build_object('status','unchanged_simulation',
     'country',v_current.country_name,'destination',p_destination_country,
     'feeBps',p_fee_bps,'minFeeCents',p_min_fee_cents);
 end if;
 update mwd_finance_private.demo_fee_routes
 set fee_bps=p_fee_bps, min_fee_cents=p_min_fee_cents,updated_at=now()
 where origin_country='US' and destination_country=p_destination_country
   and real_payments_enabled=false
 returning * into v_new;
 insert into mwd_finance_private.demo_fee_change_audit(
   actor_id,origin_country,destination_country,old_fee_bps,new_fee_bps,
   old_min_fee_cents,new_min_fee_cents
 ) values (v_actor,'US',p_destination_country,
   v_current.fee_bps,v_new.fee_bps,
   v_current.min_fee_cents,v_new.min_fee_cents);
 return pg_catalog.jsonb_build_object(
   'status','updated_simulation',
   'country',v_new.country_name,'destination',v_new.destination_country,
   'feeBps',v_new.fee_bps,'minFeeCents',v_new.min_fee_cents,
   'previousFeeBps',v_current.fee_bps,
   'previousMinFeeCents',v_current.min_fee_cents,
   'realPaymentsEnabled',false);
end $function$;

DO $guard$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_temp.owner_rpc_acl_before b LEFT JOIN pg_proc p ON p.oid=b.oid WHERE p.oid IS NULL OR p.proacl IS DISTINCT FROM b.proacl OR p.proowner IS DISTINCT FROM b.proowner)
 OR (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.oid IN (to_regprocedure('mwd_partners_private.assert_owner()'),to_regprocedure('mwd_remittance_demo_private.assert_owner()'),to_regprocedure('public.mwd_owner_demo_fee_catalog()'),to_regprocedure('public.mwd_owner_summary_demo()'),to_regprocedure('public.mwd_owner_update_demo_fee(text,integer,bigint)')) AND p.prosrc LIKE '%has_live_reservation_session_v1()%')<>5
 THEN RAISE EXCEPTION 'OWNER_SESSION_POSTCONDITION_FAILED'; END IF;
END $guard$;
COMMIT;
