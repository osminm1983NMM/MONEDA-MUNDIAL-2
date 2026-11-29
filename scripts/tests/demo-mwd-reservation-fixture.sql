\set ON_ERROR_STOP on
-- Disposable PostgreSQL fixture only; never execute on an existing project.
DO $$
BEGIN
 IF to_regclass('public.mwd_wallets') IS NOT NULL OR to_regnamespace('mwd_pickup_private') IS NOT NULL THEN
 RAISE EXCEPTION 'Existing database: refusing fixture';
 END IF;
END $$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA mwd_pickup_private;
CREATE TABLE public.mwd_wallets(user_id uuid PRIMARY KEY,balance_cents bigint NOT NULL CHECK(balance_cents BETWEEN 0 AND 100000000000));
ALTER TABLE public.mwd_wallets ENABLE ROW LEVEL SECURITY;
INSERT INTO public.mwd_wallets VALUES
 ('00000000-0000-4000-8000-000000000001',10000),
 ('00000000-0000-4000-8000-000000000002',10000),
 ('00000000-0000-4000-8000-000000000003',10000),
 ('00000000-0000-4000-8000-000000000004',10000);
\ir ../proposals/demo-mwd-reservation-core.sql
DO $$
DECLARE u uuid:='00000000-0000-4000-8000-000000000001'; other_user uuid:='00000000-0000-4000-8000-000000000002';
 req uuid:='10000000-0000-4000-8000-000000000001'; r uuid; r2 uuid;
BEGIN
 r:=mwd_pickup_private.reserve_mwd_demo_v1(u,req,6000);
 IF (SELECT reserved_cents FROM public.mwd_wallets WHERE user_id=u)<>6000 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=u)<>10000 THEN RAISE EXCEPTION 'Incorrect hold'; END IF;
 IF mwd_pickup_private.reserve_mwd_demo_v1(u,req,6000) IS DISTINCT FROM r THEN RAISE EXCEPTION 'Not idempotent'; END IF;
 BEGIN
  PERFORM mwd_pickup_private.reserve_mwd_demo_v1(u,req,5000);
  RAISE EXCEPTION 'Changed request accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM mwd_pickup_private.reserve_mwd_demo_v1(u,gen_random_uuid(),5000);
  RAISE EXCEPTION 'Overspend accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM mwd_pickup_private.reserve_mwd_demo_v1(u,gen_random_uuid(),99);
  RAISE EXCEPTION 'Invalid amount accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM mwd_pickup_private.release_mwd_demo_v1(other_user,r,'cancelled');
  RAISE EXCEPTION 'Wrong owner accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM mwd_pickup_private.release_mwd_demo_v1(u,r,'expired');
  RAISE EXCEPTION 'Premature expiry accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  UPDATE public.mwd_wallets SET balance_cents=balance_cents-5000 WHERE user_id=u;
  RAISE EXCEPTION 'Debit against reserved balance accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 IF (SELECT reserved_cents FROM public.mwd_wallets WHERE user_id=u)<>6000 OR (SELECT count(*) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=u)<>1 THEN RAISE EXCEPTION 'Failed operation changed state'; END IF;
 -- Inject both directions of mismatch only in this disposable fixture.
 FOR delta IN -1..1 LOOP
  IF delta=0 THEN CONTINUE; END IF;
  UPDATE public.mwd_wallets SET reserved_cents=6000+delta WHERE user_id=u;
  BEGIN
   PERFORM mwd_pickup_private.reserve_mwd_demo_v1(u,gen_random_uuid(),100);
   RAISE EXCEPTION 'New hold accepted inconsistent accounting';
  EXCEPTION WHEN check_violation THEN
   IF SQLERRM<>'Reservation reconciliation required' THEN RAISE; END IF;
  END;
  BEGIN
   PERFORM mwd_pickup_private.release_mwd_demo_v1(u,r,'cancelled');
   RAISE EXCEPTION 'Cancellation accepted inconsistent accounting';
  EXCEPTION WHEN check_violation THEN
   IF SQLERRM<>'Reservation reconciliation required' THEN RAISE; END IF;
  END;
  IF (SELECT reserved_cents FROM public.mwd_wallets WHERE user_id=u)<>6000+delta
   OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=u)<>10000
   OR (SELECT status FROM mwd_pickup_private.demo_mwd_reservations WHERE id=r)<>'held'
   OR (SELECT count(*) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id=u)<>1
   THEN RAISE EXCEPTION 'Mismatch rejection changed state'; END IF;
 END LOOP;
 UPDATE public.mwd_wallets SET reserved_cents=6000 WHERE user_id=u;
 IF mwd_pickup_private.release_mwd_demo_v1(u,r,'cancelled') IS DISTINCT FROM 'cancelled' THEN RAISE EXCEPTION 'Cancel failed'; END IF;
 IF mwd_pickup_private.release_mwd_demo_v1(u,r,'cancelled') IS DISTINCT FROM 'cancelled' THEN RAISE EXCEPTION 'Repeat cancel failed'; END IF;
 IF mwd_pickup_private.reserve_mwd_demo_v1(u,req,6000) IS DISTINCT FROM r THEN RAISE EXCEPTION 'Cancelled request reused'; END IF;
 IF (SELECT reserved_cents FROM public.mwd_wallets WHERE user_id=u)<>0 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=u)<>10000 THEN RAISE EXCEPTION 'Incorrect release'; END IF;
 r2:=mwd_pickup_private.reserve_mwd_demo_v1(u,gen_random_uuid(),1000);
 -- Advance synthetic fixture timestamps only, not a production operation.
 UPDATE mwd_pickup_private.demo_mwd_reservations SET created_at=clock_timestamp()-interval '25 hours',expires_at=clock_timestamp()-interval '1 hour' WHERE id=r2;
 IF mwd_pickup_private.release_mwd_demo_v1(u,r2,'expired') IS DISTINCT FROM 'expired' OR mwd_pickup_private.release_mwd_demo_v1(u,r2,'expired') IS DISTINCT FROM 'expired' THEN RAISE EXCEPTION 'Expiry failed'; END IF;
 IF (SELECT reserved_cents FROM public.mwd_wallets WHERE user_id=u)<>0 THEN RAISE EXCEPTION 'Expired hold not released'; END IF;
 IF has_function_privilege('anon','mwd_pickup_private.reserve_mwd_demo_v1(uuid,uuid,bigint)','EXECUTE') OR has_function_privilege('authenticated','mwd_pickup_private.reserve_mwd_demo_v1(uuid,uuid,bigint)','EXECUTE') OR has_function_privilege('anon','mwd_pickup_private.release_mwd_demo_v1(uuid,uuid,text)','EXECUTE') OR has_function_privilege('authenticated','mwd_pickup_private.release_mwd_demo_v1(uuid,uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected privileges'; END IF;
 RAISE NOTICE 'PASS: sequential holds, duplicates, amount, owner, expiry, debit constraint, cancellation and privileges';
END $$;
