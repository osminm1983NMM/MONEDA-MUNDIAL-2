-- REVIEW PROPOSAL ONLY: not a migration, not approved for hosted execution.
-- Derived from disposable candidate on dev/receipt-history-contract-20261129.
-- Keep original disposable fixture unchanged. Requires explicit later release review,
-- verified backup/restore, isolated regression evidence and maintenance authorization.
-- Intentionally non-executable as a standalone script; no override supplied.
BEGIN;
DO $review_only$
BEGIN
  RAISE EXCEPTION 'MWD_RECEIPT_HOSTED_PROPOSAL_NOT_APPROVED';
END $review_only$;
-- The following intended transaction body must be reviewed and packaged separately.
LOCK TABLE public.mwd_payment_requests IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE mwd_finance_private.demo_fee_routes IN SHARE MODE;
DO $preflight$
BEGIN
 IF EXISTS (SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM false)
 THEN RAISE EXCEPTION 'REAL_PAYMENTS_MUST_BE_DISABLED'; END IF;
 IF to_regclass('mwd_finance_private.demo_merchant_settlements') IS NOT NULL OR
    to_regclass('mwd_finance_private.demo_merchant_legacy_unverified') IS NOT NULL OR
    to_regprocedure('public.mwd_history_receipts_v2_demo()') IS NOT NULL
 THEN RAISE EXCEPTION 'RECEIPT_SCHEMA_ALREADY_PRESENT_REVIEW_REQUIRED'; END IF;
 IF EXISTS (SELECT 1 FROM public.mwd_payment_requests WHERE status='pending')
 THEN RAISE EXCEPTION 'PENDING_PAYMENT_REVIEW_REQUIRED'; END IF;
END $preflight$;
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
 if v_actor is null or mwd_pickup_private.has_live_reservation_session_v1() IS NOT TRUE then raise exception 'Debes iniciar sesion' using errcode='42501'; end if;
 if p_payment_id is null then raise exception 'Solicitud invalida'; end if;
 select * into v_request from public.mwd_payment_requests where id=p_payment_id for update;
 if not found then raise exception 'Solicitud no disponible'; end if;
 -- Recheck authorization after a possible wait on the payment row.
 if mwd_pickup_private.has_live_reservation_session_v1() IS NOT TRUE then raise exception 'Debes iniciar sesion' using errcode='42501'; end if;
 if v_request.merchant_user_id IS NULL OR v_request.amount_cents IS NULL OR v_request.amount_cents NOT BETWEEN 1 AND 100000000 then
   raise exception 'Solicitud invalida';
 end if;
 if v_request.merchant_user_id=v_actor then raise exception 'No puedes pagarte a ti mismo'; end if;
 if v_request.currency_code IS DISTINCT FROM 'MWD' then raise exception 'Solo pagos de prueba'; end if;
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
 if v_request.status IS DISTINCT FROM 'pending' then raise exception 'Solicitud no disponible'; end if;
 select account_code into v_code from public.mwd_wallets where user_id=v_request.merchant_user_id;
 if v_code is null then raise exception 'Comercio sin billetera de prueba'; end if;
 v_result := public.mwd_transfer_demo(v_code,v_request.amount_cents,p_payment_id);
 if v_result->>'status' IS DISTINCT FROM 'ok' then
   raise exception 'Identificador ya usado para una transferencia distinta';
 end if;
 -- Verify the authoritative operation row, not merely the RPC success flag.
 insert into mwd_finance_private.demo_merchant_settlements(payment_id,operation_id)
 select p_payment_id,o.id from public.mwd_operations o
 where o.id=(v_result->>'operation_id')::uuid
   and o.actor_id=v_actor and o.source_user_id=v_actor
   and o.kind='transfer' and o.request_id=p_payment_id
   and o.destination_user_id=v_request.merchant_user_id
   and o.amount_cents=v_request.amount_cents;
 if not found then
   raise exception 'Asiento de pago no verificable' using errcode='55000';
 end if;
 update public.mwd_payment_requests set status='paid' where id=p_payment_id;
 return jsonb_build_object('status','ok','payment_id',p_payment_id,'transfer',v_result);
end $$;
create or replace function public.mwd_history_demo()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $receipt_history$
begin
  if auth.uid() is null or mwd_pickup_private.has_live_reservation_session_v1() IS NOT TRUE then raise exception 'Sesion de prueba no vigente' using errcode='42501'; end if;
  return (select case when auth.uid() is null then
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
          and o.actor_id=o.source_user_id and p.currency_code='MWD'
          and p.merchant_user_id = o.destination_user_id
          and p.amount_cents = o.amount_cents
          and p.status = 'paid'
      ) then true
      when exists (
        select 1 from mwd_finance_private.demo_merchant_legacy_unverified l
        join public.mwd_payment_requests p on p.id=l.payment_id
        where p.id=o.request_id and o.kind='transfer'
          and p.merchant_user_id=o.destination_user_id
          and p.amount_cents=o.amount_cents and p.status='paid'
      ) then null::boolean else false end as is_merchant_payment
    from public.mwd_operations o
    where auth.uid() is not null
      and (o.source_user_id = auth.uid() or o.destination_user_id = auth.uid())
    order by o.created_at desc,o.id desc
    limit 50
  ) h);
end $receipt_history$;


-- Preserve least privilege on both existing RPCs, not only the new endpoint.
REVOKE ALL ON FUNCTION public.mwd_pay_merchant_demo(uuid), public.mwd_history_demo() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mwd_pay_merchant_demo(uuid), public.mwd_history_demo() TO authenticated;

-- Explicitly versioned read contract for a future Android revision.
-- Never make a client infer historical classification from a boolean.
CREATE FUNCTION public.mwd_history_receipts_v2_demo()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $receipt_v2$
 SELECT coalesce(jsonb_agg(
  (e.item-'is_merchant_payment') || jsonb_build_object('receipt_status',
   CASE e.item->'is_merchant_payment'
    WHEN 'true'::jsonb THEN 'merchant_verified'
    WHEN 'false'::jsonb THEN 'ordinary'
    ELSE 'legacy_unverified' END)
  ORDER BY e.ordinality),'[]'::jsonb)
 FROM jsonb_array_elements(public.mwd_history_demo()) WITH ORDINALITY AS e(item,ordinality)
 WHERE auth.uid() IS NOT NULL
$receipt_v2$;
REVOKE ALL ON FUNCTION public.mwd_history_receipts_v2_demo() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mwd_history_receipts_v2_demo() TO authenticated;

-- No legacy payment is upgraded to verified without authoritative evidence.
DO $postcondition$
BEGIN
 IF EXISTS (SELECT 1 FROM public.mwd_payment_requests p WHERE p.status='paid'
 AND NOT EXISTS (SELECT 1 FROM mwd_finance_private.demo_merchant_legacy_unverified l WHERE l.payment_id=p.id))
 THEN RAISE EXCEPTION 'LEGACY_SNAPSHOT_INCOMPLETE'; END IF;
 IF EXISTS (SELECT 1 FROM mwd_finance_private.demo_merchant_settlements)
 THEN RAISE EXCEPTION 'UNEXPECTED_HISTORICAL_SETTLEMENT_LINK'; END IF;
END $postcondition$;
-- Deliberately roll back even if the review blocker is removed in a rehearsal.
ROLLBACK;
