\set ON_ERROR_STOP on
-- Run only in the disposable integration database after all reservation tests.
DO $$ BEGIN
 IF current_database()<>'mwd_fixture' OR to_regclass('auth.sessions') IS NOT NULL THEN RAISE EXCEPTION 'Unexpected fixture'; END IF;
END $$;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean NOT NULL DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),not_after timestamptz);
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('fixture.jwt',true),''),'{}')::jsonb $$;
INSERT INTO auth.users(id) VALUES ('00000000-0000-4000-8000-000000000005'),('00000000-0000-4000-8000-000000000002');
INSERT INTO auth.sessions VALUES ('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005',NULL),
 ('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002',NULL);
\ir ../proposals/demo-reservation-session-guard.sql
\ir ../proposals/demo-reservation-session-enforcement.sql
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000005',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000005"}',false);
SET ROLE authenticated;
DO $$ BEGIN
 IF public.mwd_demo_reservation_wallet_v1()->>'currency' IS DISTINCT FROM 'MWD' THEN RAISE EXCEPTION 'Valid session rejected'; END IF;
 IF jsonb_array_length(public.mwd_demo_reservation_list_v1()->'items')<>6 THEN RAISE EXCEPTION 'Unexpected history'; END IF;
END $$;
RESET ROLE;
-- A synthetic session deletion models revocation, not an actual Auth logout.
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000005';
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mwd_demo_reservation_wallet_v1(); RAISE EXCEPTION 'Revoked wallet read'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_demo_reservation_list_v1(); RAISE EXCEPTION 'Revoked list read'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_demo_reservation_create_v1(gen_random_uuid(),100); RAISE EXCEPTION 'Revoked create'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_demo_reservation_cancel_v1(gen_random_uuid()); RAISE EXCEPTION 'Revoked cancel'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT reserved_cents FROM public.mwd_wallets WHERE account_code='TEST-5')<>5000 THEN RAISE EXCEPTION 'Revocation changed funds'; END IF;
 IF has_function_privilege('authenticated','mwd_pickup_private.has_live_reservation_session_v1()','EXECUTE') OR has_function_privilege('anon','mwd_pickup_private.has_live_reservation_session_v1()','EXECUTE') THEN RAISE EXCEPTION 'Guard exposed'; END IF;
END $$;
-- Test wrong owner, malformed, missing, anonymous and non-authenticated claims.
DO $$
DECLARE j jsonb;
BEGIN
 FOR j IN SELECT value FROM jsonb_array_elements('[{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"},{"role":"authenticated","is_anonymous":false,"session_id":"bad"},{"role":"authenticated","is_anonymous":false},{"role":"authenticated","is_anonymous":true,"session_id":"10000000-0000-4000-8000-000000000002"},{"role":"anon","is_anonymous":false}]'::jsonb)
 LOOP
 PERFORM set_config('fixture.jwt',j::text,false);
 IF mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Invalid claims accepted'; END IF;
 END LOOP;
END $$;
INSERT INTO auth.sessions VALUES ('10000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005',now()-interval '1 second');
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000005"}',false);
DO $$ BEGIN
 IF mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Expired session accepted'; END IF;
 UPDATE auth.sessions SET not_after=NULL WHERE id='10000000-0000-4000-8000-000000000005';
 UPDATE auth.users SET banned_until=now()+interval '1 hour' WHERE id='00000000-0000-4000-8000-000000000005';
 IF mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Banned user accepted'; END IF;
 UPDATE auth.users SET banned_until=NULL,deleted_at=now() WHERE id='00000000-0000-4000-8000-000000000005';
 IF mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Deleted user accepted'; END IF;
 UPDATE auth.users SET deleted_at=NULL,is_anonymous=true WHERE id='00000000-0000-4000-8000-000000000005';
 IF mwd_pickup_private.has_live_reservation_session_v1() THEN RAISE EXCEPTION 'Anonymous user accepted'; END IF;
 RAISE NOTICE 'PASS: session guard and reservation endpoint revocation fixture';
END $$;
