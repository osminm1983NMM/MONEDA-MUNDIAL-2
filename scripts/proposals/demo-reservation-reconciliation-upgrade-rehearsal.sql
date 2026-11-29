-- REHEARSAL ONLY. Not an applied migration. Disposable clone only.
-- Exact source: approved reservation core in 39bf131774755321129820eb5eeb9bbe72b99715.
-- Expected pre-change definition fingerprints observed in DEMO 2026-11-29.
-- This script deliberately rolls back. Do not remove the guard or change ROLLBACK.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='20s';
DO $guard$
BEGIN
 IF current_database() <> 'mwd_reservation_reconciliation_rehearsal'
 OR shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()),'pg_database') IS DISTINCT FROM 'MWD_DISPOSABLE_RECONCILIATION_REHEARSAL_ONLY'
 THEN RAISE EXCEPTION 'DISPOSABLE_REHEARSAL_REQUIRED'; END IF;
END $guard$;
LOCK TABLE public.mwd_wallets, mwd_pickup_private.demo_mwd_reservations IN ACCESS EXCLUSIVE MODE;
DO $pre$
DECLARE f record; n int:=0;
BEGIN
 FOR f IN SELECT p.*,v.digest FROM pg_proc p JOIN (VALUES
 ('mwd_pickup_private.reserve_mwd_demo_v1(uuid,uuid,bigint)','f7bae1b71b4d72fd96dc6130399879e6'),
 ('mwd_pickup_private.release_mwd_demo_v1(uuid,uuid,text)','e1ac169dddac9374cff6fa85bdddd426')
 ) v(signature,digest) ON p.oid=to_regprocedure(v.signature)
 LOOP
 n:=n+1;
 IF md5(pg_get_functiondef(f.oid)) IS DISTINCT FROM f.digest OR pg_get_userbyid(f.proowner)<>'postgres'
 OR f.prosecdef OR f.proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[]
 OR f.proacl::text IS DISTINCT FROM '{postgres=X/postgres}'
 THEN RAISE EXCEPTION 'HELPER_DEFINITION_OR_ACL_DRIFT'; END IF;
 END LOOP;
 IF n<>2 THEN RAISE EXCEPTION 'HELPER_MISSING'; END IF;
 IF EXISTS (SELECT 1 FROM mwd_pickup_private.demo_mwd_reservations WHERE status='held')
 OR EXISTS (SELECT 1 FROM public.mwd_wallets WHERE reserved_cents<>0)
 THEN RAISE EXCEPTION 'ACTIVE_RESERVATIONS_OR_DISCREPANCY'; END IF;
 IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.oid IN (
 to_regprocedure('public.mwd_demo_reservation_wallet_v1()'),
 to_regprocedure('public.mwd_demo_reservation_list_v1(integer,timestamptz,uuid)'),
 to_regprocedure('public.mwd_demo_reservation_create_v1(uuid,bigint)'),
 to_regprocedure('public.mwd_demo_reservation_cancel_v1(uuid)'))
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 AND has_function_privilege('authenticated',p.oid,'EXECUTE') = (p.proname IN ('mwd_demo_reservation_wallet_v1','mwd_demo_reservation_list_v1'))
 AND p.prosrc LIKE '%has_live_reservation_session_v1%')<>4
 THEN RAISE EXCEPTION 'RESERVATION_API_STATE_DRIFT'; END IF;
END $pre$;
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
 -- A new hold must never perpetuate an existing accounting discrepancy.
 IF w.reserved_cents IS DISTINCT FROM (SELECT coalesce(sum(amount_cents),0) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=p_user AND status='held') THEN
  RAISE EXCEPTION 'Reservation reconciliation required' USING ERRCODE='23514';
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
DECLARE r mwd_pickup_private.demo_mwd_reservations%ROWTYPE; v_reserved bigint;
BEGIN
 IF p_user IS NULL OR p_id IS NULL OR p_reason IS NULL OR p_reason NOT IN ('cancelled','expired') THEN
  RAISE EXCEPTION 'Invalid release request' USING ERRCODE='22023';
 END IF;
 SELECT reserved_cents INTO v_reserved FROM public.mwd_wallets WHERE user_id=p_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Reservation not available' USING ERRCODE='22023'; END IF;
 SELECT * INTO r FROM mwd_pickup_private.demo_mwd_reservations WHERE id=p_id AND user_id=p_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Reservation not available' USING ERRCODE='22023'; END IF;
 IF r.status<>'held' THEN RETURN r.status; END IF;
 -- Preserve the original mismatch for reconciliation; do not release against it.
 IF v_reserved IS DISTINCT FROM (SELECT coalesce(sum(amount_cents),0) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=p_user AND status='held') THEN
  RAISE EXCEPTION 'Reservation reconciliation required' USING ERRCODE='23514';
 END IF;
 IF p_reason='expired' AND r.expires_at>clock_timestamp() THEN
  RAISE EXCEPTION 'Reservation not expired' USING ERRCODE='22023';
 END IF;
 UPDATE public.mwd_wallets SET reserved_cents=reserved_cents-r.amount_cents WHERE user_id=p_user;
 UPDATE mwd_pickup_private.demo_mwd_reservations SET status=p_reason,released_at=clock_timestamp() WHERE id=r.id;
 RETURN p_reason;
END $fn$;

DO $post$
DECLARE f record; n int:=0;
BEGIN
 FOR f IN SELECT p.* FROM pg_proc p WHERE p.oid IN
 (to_regprocedure('mwd_pickup_private.reserve_mwd_demo_v1(uuid,uuid,bigint)'),to_regprocedure('mwd_pickup_private.release_mwd_demo_v1(uuid,uuid,text)'))
 LOOP
 n:=n+1;
 IF f.prosrc NOT LIKE '%Reservation reconciliation required%' OR f.prosecdef OR pg_get_userbyid(f.proowner)<>'postgres'
 OR f.proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[] OR f.proacl::text IS DISTINCT FROM '{postgres=X/postgres}'
 THEN RAISE EXCEPTION 'HELPER_POSTCONDITION_FAILED'; END IF;
 END LOOP;
 IF n<>2 THEN RAISE EXCEPTION 'HELPER_MISSING'; END IF;
END $post$;
ROLLBACK;
