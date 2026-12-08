-- REVIEW ONLY. Not a migration. Compare current hosted definition before integration.
-- Derived from 837a9e79ff732aaa43551ec7263f7f6a1e2a3525:scripts/proposals/demo-financial-live-session-guard.sql. Requires fresh-session helper v2.
-- Final check cannot guarantee atomic revocation after that check.
BEGIN;
DO $review$ BEGIN RAISE EXCEPTION 'MWD_FRESH_CONTRIBUTION_REVIEW_ONLY'; END $review$;
CREATE OR REPLACE FUNCTION public.mwd_contribute_demo(p_amount_cents bigint, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_balance bigint;
  v_reserved bigint;
  v_existing public.mwd_operations%rowtype;
  v_operation_id uuid;
begin
  if v_actor is null or mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then
    raise exception 'Debes iniciar sesion' using errcode='42501';
  end if;
  if p_request_id is null or p_amount_cents is null
    or p_amount_cents < 1 or p_amount_cents > 100000000 then
    raise exception 'Solicitud o cantidad invalida';
  end if;

  select w.balance_cents, w.reserved_cents into v_balance, v_reserved from public.mwd_wallets w
    where w.user_id = v_actor for update;
  if not found then
    raise exception 'Cuenta de prueba no disponible';
  end if;

  if mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then
    raise exception 'Debes iniciar sesion' using errcode='42501';
  end if;

  if v_balance IS NULL OR v_reserved IS NULL OR v_reserved < 0 OR v_reserved > v_balance then
    raise exception 'Estado de saldo no verificable' using errcode='55000';
  end if;

  select * into v_existing from public.mwd_operations o
    where o.actor_id = v_actor and o.request_id = p_request_id;
  if found then
    if v_existing.kind IS DISTINCT FROM 'contribution'
      or v_existing.source_user_id IS DISTINCT FROM v_actor
      or v_existing.destination_user_id IS NOT NULL
      or v_existing.amount_cents IS DISTINCT FROM p_amount_cents then
      raise exception 'Identificador ya usado para otra operacion';
    end if;
  if mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then
    raise exception 'Debes iniciar sesion' using errcode='42501';
  end if;
    return jsonb_build_object('status', 'already_processed',
      'operation_id', v_existing.id, 'balance_cents', v_balance);
  end if;

  if v_balance - v_reserved < p_amount_cents then
    raise exception 'Saldo ficticio disponible insuficiente';
  end if;

  update public.mwd_wallets
    set balance_cents = balance_cents - p_amount_cents
    where user_id = v_actor;

  insert into public.mwd_operations
    (actor_id, request_id, kind, source_user_id, amount_cents)
    values (v_actor, p_request_id, 'contribution', v_actor, p_amount_cents)
    returning id into v_operation_id;

  if mwd_pickup_private.has_fresh_reservation_session_v2() IS NOT TRUE then
    raise exception 'Debes iniciar sesion' using errcode='42501';
  end if;
  return jsonb_build_object('status', 'ok',
    'operation_id', v_operation_id, 'balance_cents', v_balance - p_amount_cents);
end
$function$;


REVOKE ALL ON FUNCTION public.mwd_contribute_demo(bigint,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mwd_contribute_demo(bigint,uuid) TO authenticated;
ROLLBACK;
