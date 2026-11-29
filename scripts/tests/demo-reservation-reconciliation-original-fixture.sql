-- Synthetic fixture; no hosted data.
DO $$ BEGIN
 IF current_database()<>'mwd_reservation_reconciliation_rehearsal'
 OR shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()),'pg_database') IS DISTINCT FROM 'MWD_DISPOSABLE_RECONCILIATION_REHEARSAL_ONLY'
 THEN RAISE EXCEPTION 'DISPOSABLE_REHEARSAL_REQUIRED'; END IF;
END $$;
CREATE OR REPLACE FUNCTION mwd_pickup_private.reserve_mwd_demo_v1(p_user uuid,p_request uuid,p_amount bigint)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $fn$
DECLARE w public.mwd_wallets%ROWTYPE; r mwd_pickup_private.demo_mwd_reservations%ROWTYPE; v_id uuid; v_now timestamptz;
BEGIN
 IF p_user IS NULL OR p_request IS NULL OR p_amount IS NULL OR p_amount NOT BETWEEN 100 AND 100000 THEN
  RAISE EXCEPTION 'Invalid DEMO reservation' USING ERRCODE='22023';
 END IF;
 SELECT * INTO STRICT w FROM public.mwd_wallets WHERE user_id=p_user FOR UPDATE;
 SELECT * INTO r FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=p_user AND request_id=p_request;
 IF FOUND THEN
  IF r.amount_cents<>p_amount THEN RAISE EXCEPTION 'Request ID reused with different amount' USING ERRCODE='22023'; END IF;
  RETURN r.id;
 END IF;
 IF w.balance_cents-w.reserved_cents<p_amount THEN
  RAISE EXCEPTION 'Insufficient available DEMO balance' USING ERRCODE='22023';
 END IF;
 v_now:=clock_timestamp();
 INSERT INTO mwd_pickup_private.demo_mwd_reservations(user_id,request_id,amount_cents,created_at,expires_at)
 VALUES(p_user,p_request,p_amount,v_now,v_now+interval '24 hours') RETURNING id INTO v_id;
 UPDATE public.mwd_wallets SET reserved_cents=reserved_cents+p_amount WHERE user_id=p_user;
 RETURN v_id;
END $fn$;
CREATE OR REPLACE FUNCTION mwd_pickup_private.release_mwd_demo_v1(p_user uuid,p_id uuid,p_reason text)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $fn$
DECLARE r mwd_pickup_private.demo_mwd_reservations%ROWTYPE;
BEGIN
 IF p_user IS NULL OR p_id IS NULL OR p_reason IS NULL OR p_reason NOT IN ('cancelled','expired') THEN
  RAISE EXCEPTION 'Invalid release request' USING ERRCODE='22023';
 END IF;
 PERFORM 1 FROM public.mwd_wallets WHERE user_id=p_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Reservation not available' USING ERRCODE='22023'; END IF;
 SELECT * INTO r FROM mwd_pickup_private.demo_mwd_reservations WHERE id=p_id AND user_id=p_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Reservation not available' USING ERRCODE='22023'; END IF;
 IF r.status<>'held' THEN RETURN r.status; END IF;
 IF p_reason='expired' AND r.expires_at>clock_timestamp() THEN
  RAISE EXCEPTION 'Reservation not expired' USING ERRCODE='22023';
 END IF;
 UPDATE public.mwd_wallets SET reserved_cents=reserved_cents-r.amount_cents WHERE user_id=p_user;
 UPDATE mwd_pickup_private.demo_mwd_reservations SET status=p_reason,released_at=clock_timestamp() WHERE id=r.id;
 RETURN p_reason;
END $fn$;
