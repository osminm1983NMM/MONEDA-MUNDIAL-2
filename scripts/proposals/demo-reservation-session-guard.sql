-- PROPOSAL ONLY: session guard for new DEMO reservation RPCs.
-- Supabase Auth validates JWT signature before PostgREST invocation.
-- This additional check rejects a missing, expired or deleted session row.
BEGIN;
CREATE FUNCTION mwd_pickup_private.has_live_reservation_session_v1()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE u uuid:=auth.uid(); j jsonb:=auth.jwt(); sid text;
BEGIN
 IF u IS NULL OR j->>'role' IS DISTINCT FROM 'authenticated'
 OR j->>'is_anonymous' IS DISTINCT FROM 'false' THEN RETURN false; END IF;
 sid:=j->>'session_id';
 IF sid IS NULL OR sid !~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM auth.sessions s JOIN auth.users a ON a.id=s.user_id
 WHERE s.id=sid::uuid AND s.user_id=u AND (s.not_after IS NULL OR s.not_after>statement_timestamp())
 AND a.is_anonymous IS FALSE AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=statement_timestamp()));
END $fn$;
REVOKE ALL ON FUNCTION mwd_pickup_private.has_live_reservation_session_v1() FROM PUBLIC, anon, authenticated;
COMMIT;
-- Must be called inside each privileged reservation RPC before any reads or writes.
-- This guard alone does not change any existing endpoint.
-- Real logout/revocation, JWT verification, configured timeout and concurrent
-- revocation during an already-running transaction require hosted integration tests.
