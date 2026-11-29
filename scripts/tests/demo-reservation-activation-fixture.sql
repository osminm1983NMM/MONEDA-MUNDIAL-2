\set ON_ERROR_STOP on
-- Rehearsal only. Never run on hosted DEMO or LAB.
DO $$ BEGIN
 IF current_database()<>'mwd_install_fixture' OR to_regclass('mwd_pickup_private.demo_mwd_reservations') IS NULL
 THEN RAISE EXCEPTION 'REHEARSAL_DATABASE_REQUIRED'; END IF;
END $$;
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('fixture.jwt',true),''),'{}')::jsonb
$$;
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000001');
INSERT INTO auth.sessions VALUES ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001',NULL);
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);

-- Phase 1: read-only activation; no creation or cancellation.
BEGIN;
GRANT EXECUTE ON FUNCTION public.mwd_demo_reservation_wallet_v1() TO authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_demo_reservation_list_v1(integer,timestamptz,uuid) TO authenticated;
COMMIT;
SET ROLE authenticated;
DO $$ BEGIN
 IF public.mwd_demo_reservation_wallet_v1()->>'available_cents' IS DISTINCT FROM '10000'
 OR jsonb_array_length(public.mwd_demo_reservation_list_v1()->'items')<>0 THEN RAISE EXCEPTION 'Unexpected read-only response'; END IF;
 IF has_function_privilege(current_user,'public.mwd_demo_reservation_create_v1(uuid,bigint)','EXECUTE')
 OR has_function_privilege(current_user,'public.mwd_demo_reservation_cancel_v1(uuid)','EXECUTE') THEN RAISE EXCEPTION 'Premature mutation grants'; END IF;
END $$;
RESET ROLE;

-- Phase 2: simulated write activation, only in the disposable database.
BEGIN;
GRANT EXECUTE ON FUNCTION public.mwd_demo_reservation_create_v1(uuid,bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mwd_demo_reservation_cancel_v1(uuid) TO authenticated;
COMMIT;
SET ROLE authenticated;
SELECT set_config('fixture.hold_id',public.mwd_demo_reservation_create_v1('20000000-0000-4000-8000-000000000001',3000)->>'id',false);
DO $$ BEGIN
 IF public.mwd_demo_reservation_wallet_v1()->>'available_cents' IS DISTINCT FROM '7000' THEN RAISE EXCEPTION 'Hold not reflected'; END IF;
END $$;
RESET ROLE;

-- Phase 3: emergency pause; stop new holds while keeping release available.
REVOKE EXECUTE ON FUNCTION public.mwd_demo_reservation_create_v1(uuid,bigint) FROM authenticated;
SET ROLE authenticated;
DO $$ BEGIN
 IF has_function_privilege(current_user,'public.mwd_demo_reservation_create_v1(uuid,bigint)','EXECUTE') THEN RAISE EXCEPTION 'Emergency pause failed'; END IF;
 IF public.mwd_demo_reservation_cancel_v1(current_setting('fixture.hold_id')::uuid)->>'status' IS DISTINCT FROM 'cancelled' THEN RAISE EXCEPTION 'Cancellation while paused failed'; END IF;
END $$;
-- Read in a separate statement: STABLE readers use the calling statement snapshot.
DO $$ BEGIN
 IF public.mwd_demo_reservation_wallet_v1()->>'available_cents' IS DISTINCT FROM '10000' THEN RAISE EXCEPTION 'Balance after release while paused failed'; END IF;
END $$;
RESET ROLE;

-- Phase 4: full closure after confirming there are no remaining holds.
BEGIN;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM mwd_pickup_private.demo_mwd_reservations WHERE status='held')
 OR EXISTS(SELECT 1 FROM public.mwd_wallets WHERE reserved_cents<>0) THEN RAISE EXCEPTION 'Outstanding holds'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.mwd_demo_reservation_wallet_v1() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mwd_demo_reservation_list_v1(integer,timestamptz,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mwd_demo_reservation_create_v1(uuid,bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mwd_demo_reservation_cancel_v1(uuid) FROM PUBLIC, anon, authenticated;
COMMIT;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'mwd_demo_reservation_%_v1' AND (has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE'))) THEN RAISE EXCEPTION 'Closure failed'; END IF;
 IF (SELECT balance_cents FROM public.mwd_wallets)<>10000 OR (SELECT reserved_cents FROM public.mwd_wallets)<>0 THEN RAISE EXCEPTION 'Wallet changed'; END IF;
 RAISE NOTICE 'PASS: staged read-only activation, synthetic write, emergency pause, release, full closure';
END $$;
