-- PROPOSAL ONLY: existing historical payments remain unverified; no guessed payer.
-- Dedicated disposable fixture only. Caller owns transaction; never use in hosted DEMO.
-- Alternative for explicit owner approval only; not a deployment or scope decision.
-- Supersedes nullable session guards in historical rehearsal. v2 client integrated behind a disabled release gate.
-- CANDIDATE ONLY. Requires outer transaction in disposable PostgreSQL; never deploy.
DO $guard$
BEGIN
 IF current_database()<>'mwd_merchant_session_fixture' OR
 (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM 'MWD_DISPOSABLE_MERCHANT_SESSION_20261130'
 THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
 IF EXISTS(SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM false)
 THEN RAISE EXCEPTION 'REAL_PAYMENTS_MUST_BE_DISABLED'; END IF;
 -- Never infer the historical payer from a coincident reference, amount or destination.
 -- Freeze existing request writes before checking for legacy paid rows.
 LOCK TABLE public.mwd_payment_requests IN SHARE ROW EXCLUSIVE MODE;
 -- Alternative: freeze paid request identities, never infer a historical payer.
END $guard$;
CREATE TEMP TABLE merchant_acl_before ON COMMIT DROP AS
 SELECT oid,proacl,proowner,provolatile,prosecdef,proconfig,prorettype
 FROM pg_proc WHERE oid IN (to_regprocedure('public.mwd_pay_merchant_demo(uuid)'),
                           to_regprocedure('public.mwd_history_demo()'));
DO $contract$
BEGIN
 IF to_regprocedure('mwd_pickup_private.has_live_reservation_session_v1()') IS NULL OR
    (SELECT count(*) FROM merchant_acl_before WHERE prosecdef AND proconfig=ARRAY['search_path=""']::text[]
     AND NOT has_function_privilege('anon',oid,'EXECUTE')
     AND has_function_privilege('authenticated',oid,'EXECUTE')) <> 2
 THEN RAISE EXCEPTION 'MERCHANT_SESSION_CONTRACT_MISMATCH'; END IF;
END $contract$;
CREATE TABLE mwd_finance_private.demo_merchant_legacy_unverified(
 payment_id uuid PRIMARY KEY REFERENCES public.mwd_payment_requests(id)
);
ALTER TABLE mwd_finance_private.demo_merchant_legacy_unverified ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mwd_finance_private.demo_merchant_legacy_unverified FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO mwd_finance_private.demo_merchant_legacy_unverified(payment_id)
 SELECT id FROM public.mwd_payment_requests WHERE status='paid';
CREATE TABLE mwd_finance_private.demo_merchant_settlements(
 payment_id uuid PRIMARY KEY REFERENCES public.mwd_payment_requests(id),
 operation_id uuid NOT NULL UNIQUE REFERENCES public.mwd_operations(id)
);
ALTER TABLE mwd_finance_private.demo_merchant_settlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mwd_finance_private.demo_merchant_settlements FROM PUBLIC,anon,authenticated,service_role;
create or replace function public.mwd_pay_merchant_demo(p_payment_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := auth.uid(); v_request public.mwd_payment_requests%rowtype; v_code text; v_result jsonb;
begin
 if v_actor is null or mwd_pickup_private.has_live_reservation_session_v1() IS DISTINCT FROM true then raise exception 'Debes iniciar sesion' using errcode='42501'; end if;
 if p_payment_id is null then raise exception 'Solicitud invalida'; end if;
 select * into v_request from public.mwd_payment_requests where id=p_payment_id for update;
 if not found then raise exception 'Solicitud no disponible'; end if;
 if v_request.merchant_user_id=v_actor then raise exception 'No puedes pagarte a ti mismo'; end if;
 if v_request.currency_code <> 'MWD' then raise exception 'Solo pagos de prueba'; end if;
 if v_request.status = 'paid' then
   if exists(select 1 from mwd_finance_private.demo_merchant_settlements s
     join public.mwd_operations o on o.id=s.operation_id
     where s.payment_id=p_payment_id and o.actor_id=v_actor and o.source_user_id=v_actor
       and o.kind='transfer' and o.request_id=p_payment_id
       and o.destination_user_id=v_request.merchant_user_id and o.amount_cents=v_request.amount_cents) then
     return jsonb_build_object('status','already_processed','payment_id',p_payment_id);
   end if;
   raise exception 'Solicitud ya pagada';
 end if;
 if v_request.status <> 'pending' then raise exception 'Solicitud no disponible'; end if;
 select account_code into v_code from public.mwd_wallets where user_id=v_request.merchant_user_id;
 if v_code is null then raise exception 'Comercio sin billetera de prueba'; end if;
 v_result := public.mwd_transfer_demo(v_code,v_request.amount_cents,p_payment_id);
 if v_result->>'status' IS DISTINCT FROM 'ok' then
   raise exception 'Identificador ya usado para una transferencia distinta';
 end if;
 -- Verify the returned operation before asserting a commercial receipt.
 INSERT INTO mwd_finance_private.demo_merchant_settlements(payment_id,operation_id)
 SELECT p_payment_id,o.id FROM public.mwd_operations o
 WHERE o.id=(v_result->>'operation_id')::uuid AND o.actor_id=v_actor AND o.source_user_id=v_actor
 AND o.kind='transfer' AND o.request_id=p_payment_id
 AND o.destination_user_id=v_request.merchant_user_id AND o.amount_cents=v_request.amount_cents
 AND o.created_at>=v_request.created_at;
 IF NOT FOUND THEN RAISE EXCEPTION 'MERCHANT_SETTLEMENT_OPERATION_MISMATCH'; END IF;
 update public.mwd_payment_requests set status='paid' where id=p_payment_id;
 return jsonb_build_object('status','ok','payment_id',p_payment_id,'transfer',v_result);
end $$;
create or replace function public.mwd_history_demo()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
BEGIN
 IF auth.uid() IS NULL OR mwd_pickup_private.has_live_reservation_session_v1() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Inicia sesión' USING ERRCODE='42501'; END IF;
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
  ) order by h.created_at desc,h.id desc), '[]'::jsonb)
  end
  from (
    select o.id, o.kind, o.source_user_id, o.destination_user_id, o.amount_cents, o.created_at,
      case when exists (
        select 1 from mwd_finance_private.demo_merchant_settlements s
        join public.mwd_payment_requests p on p.id=s.payment_id
        where s.operation_id=o.id and o.kind='transfer' and p.id = o.request_id
          and o.actor_id=o.source_user_id and o.source_user_id<>p.merchant_user_id
          and p.currency_code='MWD' and o.created_at>=p.created_at
          and p.merchant_user_id = o.destination_user_id
          and p.amount_cents = o.amount_cents
          and p.status = 'paid'
      ) then true
      when exists (
        select 1 from mwd_finance_private.demo_merchant_legacy_unverified l
        join public.mwd_payment_requests p on p.id=l.payment_id
        where p.id=o.request_id and o.kind='transfer'
          and o.actor_id=o.source_user_id and o.source_user_id<>p.merchant_user_id
          and p.currency_code='MWD' and o.created_at>=p.created_at
          and p.merchant_user_id=o.destination_user_id
          and p.amount_cents=o.amount_cents and p.status='paid'
      ) then null::boolean else false end as is_merchant_payment
    from public.mwd_operations o
    where auth.uid() is not null
      and (o.source_user_id = auth.uid() or o.destination_user_id = auth.uid())
    order by o.created_at desc,o.id desc
    limit 50
  ) h
 );
END;
$$;



-- Explicitly versioned read contract for a future Android revision.
-- Never make a client infer historical classification from a boolean.
CREATE FUNCTION public.mwd_history_receipts_v2_demo()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $receipt_v2$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Inicia sesión' USING ERRCODE='42501'; END IF;
 RETURN (
 SELECT coalesce(jsonb_agg(
  (e.item-'is_merchant_payment') || jsonb_build_object('receipt_status',
   CASE e.item->'is_merchant_payment'
    WHEN 'true'::jsonb THEN 'merchant_verified'
    WHEN 'false'::jsonb THEN 'ordinary'
    ELSE 'legacy_unverified' END)
  ORDER BY e.ordinality),'[]'::jsonb)
 FROM jsonb_array_elements(public.mwd_history_demo()) WITH ORDINALITY AS e(item,ordinality)
 WHERE auth.uid() IS NOT NULL
 );
END;
$receipt_v2$;
REVOKE ALL ON FUNCTION public.mwd_history_receipts_v2_demo() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mwd_history_receipts_v2_demo() TO authenticated;

DO $contract$
BEGIN
 IF (SELECT count(*) FROM merchant_acl_before b JOIN pg_proc p USING(oid)
     WHERE b.proacl IS NOT DISTINCT FROM p.proacl AND b.proowner=p.proowner
       AND b.provolatile=p.provolatile AND b.prosecdef=p.prosecdef
       AND b.proconfig IS NOT DISTINCT FROM p.proconfig AND b.prorettype=p.prorettype
       AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
       AND has_function_privilege('authenticated',p.oid,'EXECUTE')) <> 2
 THEN RAISE EXCEPTION 'MERCHANT_RPC_METADATA_CHANGED'; END IF;
END $contract$;

