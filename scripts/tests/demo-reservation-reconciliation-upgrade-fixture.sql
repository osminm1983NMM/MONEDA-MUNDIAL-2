-- Included inside the isolated proposal transaction before ROLLBACK.
DO $test$
DECLARE u uuid:='00000000-0000-4000-8000-000000000001';
 req uuid:='10000000-0000-4000-8000-000000000001'; rid uuid; delta integer;
BEGIN
 rid:=mwd_pickup_private.reserve_mwd_demo_v1(u,req,1000);
 IF mwd_pickup_private.reserve_mwd_demo_v1(u,req,1000) IS DISTINCT FROM rid THEN RAISE EXCEPTION 'IDEMPOTENCY_FAILED'; END IF;
 FOR delta IN -1..1 LOOP
  IF delta=0 THEN CONTINUE; END IF;
  UPDATE public.mwd_wallets SET reserved_cents=1000+delta WHERE user_id=u;
  BEGIN
   PERFORM mwd_pickup_private.reserve_mwd_demo_v1(u,'20000000-0000-4000-8000-000000000001',1000);
   RAISE EXCEPTION 'NEW_HOLD_ACCEPTED_MISMATCH';
  EXCEPTION WHEN check_violation THEN
   IF SQLERRM <> 'Reservation reconciliation required' THEN RAISE; END IF;
  END;
  BEGIN
   PERFORM mwd_pickup_private.release_mwd_demo_v1(u,rid,'cancelled');
   RAISE EXCEPTION 'RELEASE_ACCEPTED_MISMATCH';
  EXCEPTION WHEN check_violation THEN
   IF SQLERRM <> 'Reservation reconciliation required' THEN RAISE; END IF;
  END;
  IF (SELECT reserved_cents FROM public.mwd_wallets WHERE user_id=u)<>1000+delta
  OR (SELECT status FROM mwd_pickup_private.demo_mwd_reservations WHERE id=rid)<>'held'
  OR (SELECT count(*) FROM mwd_pickup_private.demo_mwd_reservations)<>1
  THEN RAISE EXCEPTION 'MISMATCH_CHANGED'; END IF;
 END LOOP;
 UPDATE public.mwd_wallets SET reserved_cents=1000 WHERE user_id=u;
 IF mwd_pickup_private.release_mwd_demo_v1(u,rid,'cancelled')<>'cancelled' THEN RAISE EXCEPTION 'RELEASE_FAILED'; END IF;
 IF mwd_pickup_private.release_mwd_demo_v1(u,rid,'cancelled')<>'cancelled' THEN RAISE EXCEPTION 'RELEASE_RETRY_FAILED'; END IF;
 IF (SELECT reserved_cents FROM public.mwd_wallets WHERE user_id=u)<>0 THEN RAISE EXCEPTION 'RELEASE_BALANCE_FAILED'; END IF;
END $test$;
