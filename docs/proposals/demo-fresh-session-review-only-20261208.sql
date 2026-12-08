-- DESIGN REVIEW ONLY. Never execute on hosted DEMO or production.
-- PostgreSQL 17: https://www.postgresql.org/docs/17/xfunc-volatility.html
-- This is a separate helper candidate; no existing function is replaced.
BEGIN;
DO $review$ BEGIN RAISE EXCEPTION 'MWD_FRESH_SESSION_REVIEW_ONLY'; END $review$;
CREATE FUNCTION mwd_pickup_private.has_fresh_reservation_session_v2()
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE u uuid:=auth.uid(); j jsonb:=auth.jwt(); sid text; checked_at timestamptz;
BEGIN
 IF current_setting('transaction_isolation') IS DISTINCT FROM 'read committed' THEN RETURN false; END IF;
 IF u IS NULL OR j->>'role' IS DISTINCT FROM 'authenticated'
 OR j->>'is_anonymous' IS DISTINCT FROM 'false' THEN RETURN false; END IF;
 sid:=j->>'session_id';
 IF sid IS NULL OR sid !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' THEN RETURN false; END IF;
 checked_at:=pg_catalog.clock_timestamp();
 RETURN EXISTS(SELECT 1 FROM auth.sessions s JOIN auth.users a ON a.id=s.user_id
 WHERE s.id=sid::uuid AND s.user_id=u AND (s.not_after IS NULL OR s.not_after>checked_at)
 AND a.is_anonymous IS FALSE AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=checked_at));
END $fn$;
REVOKE ALL ON FUNCTION mwd_pickup_private.has_fresh_reservation_session_v2() FROM PUBLIC,anon,authenticated,service_role;
-- No grants to API roles, no changes to managed Auth tables, no wiring to RPCs.
ROLLBACK;
