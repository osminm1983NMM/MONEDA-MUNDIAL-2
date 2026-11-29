\set ON_ERROR_STOP on
-- Disposable PostgreSQL fixture only, after reservation and debit tests.
DO $$ BEGIN
 IF current_database()<>'mwd_fixture' OR (SELECT count(*) FROM public.mwd_wallets)<>4 THEN RAISE EXCEPTION 'Unexpected fixture'; END IF;
END $$;
\ir ../proposals/demo-mwd-reservation-expiry.sql
DO $$
DECLARE u uuid:='00000000-0000-4000-8000-000000000002';
 a uuid; b uuid; c uuid; total bigint;
BEGIN
 SELECT balance_cents INTO total FROM public.mwd_wallets WHERE user_id=u;
 a:=mwd_pickup_private.reserve_mwd_demo_v1(u,gen_random_uuid(),1000);
 b:=mwd_pickup_private.reserve_mwd_demo_v1(u,gen_random_uuid(),2000);
 c:=mwd_pickup_private.reserve_mwd_demo_v1(u,gen_random_uuid(),3000);
 UPDATE mwd_pickup_private.demo_mwd_reservations SET created_at=clock_timestamp()-interval '26 hours',expires_at=clock_timestamp()-interval '2 hours' WHERE id=a;
 UPDATE mwd_pickup_private.demo_mwd_reservations SET created_at=clock_timestamp()-interval '25 hours',expires_at=clock_timestamp()-interval '1 hour' WHERE id=b;
 IF (SELECT overdue_count FROM mwd_pickup_private.demo_mwd_reservation_reconciliation_v1 WHERE user_id=u)<>2 THEN RAISE EXCEPTION 'Overdue count'; END IF;
 IF mwd_pickup_private.expire_mwd_wallet_holds_v1(u,1)<>1 THEN RAISE EXCEPTION 'Batch bound'; END IF;
 IF (SELECT status FROM mwd_pickup_private.demo_mwd_reservations WHERE id=a)<>'expired' OR (SELECT status FROM mwd_pickup_private.demo_mwd_reservations WHERE id=b)<>'held' THEN RAISE EXCEPTION 'Expiry order'; END IF;
 IF mwd_pickup_private.expire_mwd_wallet_holds_v1(u,50)<>1 OR mwd_pickup_private.expire_mwd_wallet_holds_v1(u,50)<>0 THEN RAISE EXCEPTION 'Expiry repeat'; END IF;
 IF (SELECT reserved_cents FROM public.mwd_wallets WHERE user_id=u)<>3000 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=u)<>total OR (SELECT status FROM mwd_pickup_private.demo_mwd_reservations WHERE id=c)<>'held' THEN RAISE EXCEPTION 'Incorrect final state'; END IF;
 IF EXISTS(SELECT 1 FROM mwd_pickup_private.demo_mwd_reservation_reconciliation_v1 WHERE reconciliation_status<>'OK') THEN RAISE EXCEPTION 'Unexpected mismatch'; END IF;
 BEGIN
  PERFORM mwd_pickup_private.expire_mwd_wallet_holds_v1(u,101);
  RAISE EXCEPTION 'Invalid batch accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 -- Deliberate fixture-only inconsistency; expiry must reject, not repair silently.
 UPDATE public.mwd_wallets SET reserved_cents=reserved_cents+1 WHERE user_id=u;
 IF (SELECT reconciliation_status FROM mwd_pickup_private.demo_mwd_reservation_reconciliation_v1 WHERE user_id=u)<>'MISMATCH' THEN RAISE EXCEPTION 'Mismatch undetected'; END IF;
 BEGIN
  PERFORM mwd_pickup_private.expire_mwd_wallet_holds_v1(u,50);
  RAISE EXCEPTION 'Mismatch accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 UPDATE public.mwd_wallets SET reserved_cents=reserved_cents-1 WHERE user_id=u;
 IF has_function_privilege('anon','mwd_pickup_private.expire_mwd_wallet_holds_v1(uuid,integer)','EXECUTE')
 OR has_function_privilege('authenticated','mwd_pickup_private.expire_mwd_wallet_holds_v1(uuid,integer)','EXECUTE')
 OR has_table_privilege('authenticated','mwd_pickup_private.demo_mwd_reservation_reconciliation_v1','SELECT') THEN RAISE EXCEPTION 'Unexpected permissions'; END IF;
 RAISE NOTICE 'PASS: bounded expiry, oldest first, idempotency, active holds, unchanged totals, mismatch rejection and permissions';
END $$;
