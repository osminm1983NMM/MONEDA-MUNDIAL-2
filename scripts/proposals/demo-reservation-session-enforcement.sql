-- PROPOSAL ONLY: install after reservation API, creation and live-session guard.
-- Existing grants and ownership are retained by CREATE OR REPLACE.
BEGIN;
CREATE OR REPLACE FUNCTION public.mwd_demo_reservation_wallet_v1()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); w public.mwd_wallets%ROWTYPE;
BEGIN
 IF u IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Sesion de prueba no vigente' USING ERRCODE='42501'; END IF;
 SELECT * INTO w FROM public.mwd_wallets WHERE user_id=u;
 IF NOT FOUND THEN RAISE EXCEPTION 'Cuenta de prueba no disponible'; END IF;
 RETURN jsonb_build_object('currency','MWD','demoOnly',true,'realPaymentsEnabled',false,
 'total_cents',w.balance_cents,'reserved_cents',w.reserved_cents,'available_cents',w.balance_cents-w.reserved_cents);
END $fn$;

CREATE OR REPLACE FUNCTION public.mwd_demo_reservation_list_v1(p_limit integer DEFAULT 50,p_before_at timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); result jsonb;
BEGIN
 IF u IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Sesion de prueba no vigente' USING ERRCODE='42501'; END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR ((p_before_at IS NULL)<>(p_before_id IS NULL)) THEN
  RAISE EXCEPTION 'Invalid reservation page' USING ERRCODE='22023';
 END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC,x.id DESC),'[]'::jsonb) INTO result
 FROM (SELECT id,amount_cents,currency_code,status,created_at,expires_at,released_at
 FROM mwd_pickup_private.demo_mwd_reservations
 WHERE user_id=u AND (p_before_at IS NULL OR (created_at,id)<(p_before_at,p_before_id))
 ORDER BY created_at DESC,id DESC LIMIT p_limit) x;
 RETURN jsonb_build_object('demoOnly',true,'realPaymentsEnabled',false,'items',result);
END $fn$;

CREATE OR REPLACE FUNCTION public.mwd_demo_reservation_cancel_v1(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); s text;
BEGIN
 IF u IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Sesion de prueba no vigente' USING ERRCODE='42501'; END IF;
 IF p_id IS NULL THEN RAISE EXCEPTION 'Invalid reservation' USING ERRCODE='22023'; END IF;
 s:=mwd_pickup_private.release_mwd_demo_v1(u,p_id,'cancelled');
 RETURN jsonb_build_object('id',p_id,'status',s,'demoOnly',true,'realPaymentsEnabled',false);
END $fn$;

CREATE OR REPLACE FUNCTION public.mwd_demo_reservation_create_v1(p_request uuid,p_amount_cents bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); w public.mwd_wallets%ROWTYPE;
 r mwd_pickup_private.demo_mwd_reservations%ROWTYPE; v_id uuid; v_now timestamptz;
BEGIN
 IF u IS NULL OR NOT mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Sesion de prueba no vigente' USING ERRCODE='42501'; END IF;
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
COMMIT;
