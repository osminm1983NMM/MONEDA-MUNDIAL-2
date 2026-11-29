\set ON_ERROR_STOP on
DO $$ BEGIN
 IF current_database()<>'mwd_install_fixture' OR EXISTS(SELECT 1 FROM mwd_pickup_private.demo_mwd_reservations WHERE status='held') THEN RAISE EXCEPTION 'Unexpected fixture'; END IF;
END $$;
-- Compatibility for independent fixture runs; the consolidated installer includes this function.
SELECT to_regprocedure('mwd_pickup_private.find_overdue_mwd_wallets_v1(integer)') IS NOT NULL AS discovery_installed \gset
\if :discovery_installed
\else
\ir ../proposals/demo-reservation-expiry-discovery.sql
\endif
INSERT INTO public.mwd_wallets(user_id,balance_cents,account_code) VALUES ('00000000-0000-4000-8000-000000000002',10000,'TEST-2');
DO $$
DECLARE a uuid:='00000000-0000-4000-8000-000000000001'; b uuid:='00000000-0000-4000-8000-000000000002'; x uuid;y uuid;z uuid;active_id uuid;
BEGIN
 x:=mwd_pickup_private.reserve_mwd_demo_v1(a,gen_random_uuid(),1000);
 y:=mwd_pickup_private.reserve_mwd_demo_v1(a,gen_random_uuid(),2000);
 z:=mwd_pickup_private.reserve_mwd_demo_v1(b,gen_random_uuid(),3000);
 active_id:=mwd_pickup_private.reserve_mwd_demo_v1(b,gen_random_uuid(),4000);
 UPDATE mwd_pickup_private.demo_mwd_reservations SET created_at=now()-interval '26 hours',expires_at=now()-interval '2 hours' WHERE id=x;
 UPDATE mwd_pickup_private.demo_mwd_reservations SET created_at=now()-interval '25 hours',expires_at=now()-interval '1 hour' WHERE id IN(y,z);
 IF (SELECT count(*) FROM mwd_pickup_private.find_overdue_mwd_wallets_v1(100))<>2 THEN RAISE EXCEPTION 'Duplicate or missing candidates'; END IF;
 IF (SELECT wallet_user_id FROM mwd_pickup_private.find_overdue_mwd_wallets_v1(1)) IS DISTINCT FROM a THEN RAISE EXCEPTION 'Oldest candidate not first'; END IF;
 IF mwd_pickup_private.expire_mwd_wallet_holds_v1(a,50)<>2 THEN RAISE EXCEPTION 'Wallet A expiry failed'; END IF;
 IF (SELECT wallet_user_id FROM mwd_pickup_private.find_overdue_mwd_wallets_v1(1)) IS DISTINCT FROM b THEN RAISE EXCEPTION 'Wallet B not next'; END IF;
 IF mwd_pickup_private.expire_mwd_wallet_holds_v1(b,50)<>1 THEN RAISE EXCEPTION 'Wallet B expiry failed'; END IF;
 IF EXISTS(SELECT 1 FROM mwd_pickup_private.find_overdue_mwd_wallets_v1(50)) THEN RAISE EXCEPTION 'Overdue candidates remain'; END IF;
 IF (SELECT reserved_cents FROM public.mwd_wallets WHERE user_id=b)<>4000 OR (SELECT status FROM mwd_pickup_private.demo_mwd_reservations WHERE id=active_id)<>'held' THEN RAISE EXCEPTION 'Active hold altered'; END IF;
 BEGIN PERFORM mwd_pickup_private.find_overdue_mwd_wallets_v1(101); RAISE EXCEPTION 'Invalid limit accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF has_function_privilege('anon','mwd_pickup_private.find_overdue_mwd_wallets_v1(integer)','EXECUTE') OR has_function_privilege('authenticated','mwd_pickup_private.find_overdue_mwd_wallets_v1(integer)','EXECUTE') THEN RAISE EXCEPTION 'Discovery exposed'; END IF;
 RAISE NOTICE 'PASS: bounded unique overdue candidates, oldest-first, expiry and active hold protection';
END $$;
