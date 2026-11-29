-- PROPOSAL ONLY: create a synthetic MWD hold, NOT a cash withdrawal or payout.
-- Requires reservation core, debit guards, reconciliation and owner API.
-- Do not deploy until session security and hosted integration are validated.
BEGIN;
CREATE FUNCTION public.mwd_demo_reservation_create_v1(p_request uuid,p_amount_cents bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); w public.mwd_wallets%ROWTYPE;
 r mwd_pickup_private.demo_mwd_reservations%ROWTYPE; v_id uuid; v_now timestamptz;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Debes iniciar sesion' USING ERRCODE='42501'; END IF;
 IF p_request IS NULL OR p_amount_cents IS NULL OR p_amount_cents NOT BETWEEN 100 AND 100000 THEN
  RAISE EXCEPTION 'Invalid DEMO reservation' USING ERRCODE='22023';
 END IF;
 SELECT * INTO w FROM public.mwd_wallets WHERE user_id=u FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cuenta de prueba no disponible'; END IF;
 SELECT * INTO r FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=u AND request_id=p_request;
 IF FOUND THEN
  IF r.amount_cents<>p_amount_cents THEN RAISE EXCEPTION 'Request ID reused with different amount' USING ERRCODE='22023'; END IF;
 ELSE
  IF w.reserved_cents IS DISTINCT FROM (SELECT coalesce(sum(amount_cents),0) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=u AND status='held') THEN
   RAISE EXCEPTION 'Reservation reconciliation required' USING ERRCODE='23514';
  END IF;
  v_now:=clock_timestamp();
  IF (SELECT count(*) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=u AND created_at>v_now-interval '1 hour')>=5
  OR (SELECT count(*) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=u AND status='held')>=5 THEN
   RAISE EXCEPTION 'DEMO reservation limit reached' USING ERRCODE='22023';
  END IF;
  v_id:=mwd_pickup_private.reserve_mwd_demo_v1(u,p_request,p_amount_cents);
  SELECT * INTO STRICT r FROM mwd_pickup_private.demo_mwd_reservations WHERE id=v_id AND user_id=u;
 END IF;
 RETURN jsonb_build_object('id',r.id,'status',r.status,'amount_cents',r.amount_cents,
 'currency','MWD','expires_at',r.expires_at,'demoOnly',true,'canPayOut',false,'realPaymentsEnabled',false);
END $fn$;
REVOKE ALL ON FUNCTION public.mwd_demo_reservation_create_v1(uuid,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_demo_reservation_create_v1(uuid,bigint) TO authenticated;
COMMIT;
-- A separate, explicitly synthetic funded-order flow must bind the hold to a route/order.
-- No dispatch, redemption, exchange, settlement, or payout is implemented by this endpoint.
-- Proposed limits: five new holds/hour and five outstanding holds per wallet.
-- No automatic reissue of a cancelled or expired request ID.
