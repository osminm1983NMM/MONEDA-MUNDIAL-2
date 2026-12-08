-- REVIEW ONLY. Not a migration; no hosted execution authorized.
-- Derived from 5a42958d999b2708712941ad47cead1f6426b10a:docs/proposals/demo-receipt-hosted-review-only-20261208.sql.
-- Depends on review-only v2 helper, receipt schema, and independently hardened
-- transfer RPC. Do not use this in isolation as a deployed payment function.
-- The final fresh checks can roll back a nested transfer, not guarantee atomic
-- revocation after the last check. No locks on managed Auth relations.
BEGIN;
DO $review$ BEGIN RAISE EXCEPTION 'MWD_FRESH_PAYMENT_REVIEW_ONLY'; END $review$;
create or replace function public.mwd_pay_merchant_demo(p_payment_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := auth.uid(); v_request public.mwd_payment_requests%rowtype; v_code text; v_result jsonb;
begin
 if v_actor is null or mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then raise exception 'Debes iniciar sesion' using errcode='42501'; end if;
 if p_payment_id is null then raise exception 'Solicitud invalida'; end if;
 select * into v_request from public.mwd_payment_requests where id=p_payment_id for update;
 if not found then raise exception 'Solicitud no disponible'; end if;
 -- Recheck authorization after a possible wait on the payment row.
 if mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then raise exception 'Debes iniciar sesion' using errcode='42501'; end if;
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
     if mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then raise exception 'Debes iniciar sesion' using errcode='42501'; end if;
     return jsonb_build_object('status','already_processed','payment_id',p_payment_id);
   end if;
   raise exception 'Solicitud ya pagada';
 end if;
 if v_request.status IS DISTINCT FROM 'pending' then raise exception 'Solicitud no disponible'; end if;
 select account_code into v_code from public.mwd_wallets where user_id=v_request.merchant_user_id;
 if v_code is null then raise exception 'Comercio sin billetera de prueba'; end if;
 v_result := public.mwd_transfer_demo(v_code,v_request.amount_cents,p_payment_id);
 -- If the session disappeared during nested transfer, abort the entire payment.
 if mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then raise exception 'Debes iniciar sesion' using errcode='42501'; end if;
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
 if mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then raise exception 'Debes iniciar sesion' using errcode='42501'; end if;
 return jsonb_build_object('status','ok','payment_id',p_payment_id,'transfer',v_result);
end $$;

REVOKE ALL ON FUNCTION public.mwd_pay_merchant_demo(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mwd_pay_merchant_demo(uuid) TO authenticated;
ROLLBACK;
