-- PROPOSAL ONLY. Never run against hosted DEMO or production.
-- Preserve all existing ownership policies; add a restrictive session gate.
-- The fixture must be populated independently with the reviewed baseline.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
DO $guard$
DECLARE policy_fingerprint text; policy_count integer;
BEGIN
 IF current_database() <> 'mwd_rls_fixture'
 OR inet_server_addr() IS NOT NULL
 OR shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()),'pg_database')
 IS DISTINCT FROM 'MWD_DISPOSABLE_RLS_FIXTURE_ONLY'
 THEN RAISE EXCEPTION 'Local disposable fixture required'; END IF;
 SELECT count(*),md5(string_agg(row(tablename,policyname,permissive,cmd,roles,qual,with_check)::text,E'\n' ORDER BY tablename,policyname))
 INTO policy_count,policy_fingerprint FROM pg_policies
 WHERE schemaname='public' AND tablename IN ('mwd_wallets','mwd_operations','mwd_admin_roles','mwd_profiles','mwd_merchants','mwd_payment_requests');
 IF policy_count<>10 OR policy_fingerprint IS DISTINCT FROM 'a991f903728535dcc2749fc1abcaf7d8'
 THEN RAISE EXCEPTION 'Unexpected ownership policy baseline'; END IF;
 IF md5(pg_get_functiondef('mwd_pickup_private.has_live_reservation_session_v1()'::regprocedure))
 IS DISTINCT FROM '444c0074c04712edb97ae03cefafeb02'
 THEN RAISE EXCEPTION 'Unexpected session helper baseline'; END IF;
 IF has_schema_privilege('authenticated','mwd_pickup_private','USAGE')
 OR has_schema_privilege('anon','mwd_pickup_private','USAGE')
 OR has_function_privilege('anon','mwd_pickup_private.has_live_reservation_session_v1()','EXECUTE')
 OR has_function_privilege('authenticated','mwd_pickup_private.has_live_reservation_session_v1()','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected private helper grants'; END IF;
END
$guard$;
-- Stored policy references need EXECUTE permission. Do not grant schema USAGE.
-- The sole additional grant is to authenticated for the existing boolean helper.
-- Confirm in a future authorized behavioral test that stored policy evaluation
-- works without schema USAGE and direct function invocation remains denied.
GRANT EXECUTE ON FUNCTION mwd_pickup_private.has_live_reservation_session_v1() TO authenticated;
DO $policies$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['mwd_wallets','mwd_operations','mwd_admin_roles','mwd_profiles','mwd_merchants','mwd_payment_requests'] LOOP
  IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='public' AND c.relname=t AND c.relrowsecurity)
  THEN RAISE EXCEPTION 'RLS baseline missing'; END IF;
  EXECUTE format('CREATE POLICY mwd_live_session_required ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT mwd_pickup_private.has_live_reservation_session_v1()) IS TRUE) WITH CHECK ((SELECT mwd_pickup_private.has_live_reservation_session_v1()) IS TRUE)',t);
 END LOOP;
 IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND policyname='mwd_live_session_required' AND permissive='RESTRICTIVE' AND tablename IN ('mwd_wallets','mwd_operations','mwd_admin_roles','mwd_profiles','mwd_merchants','mwd_payment_requests'))<>6
 THEN RAISE EXCEPTION 'Incomplete gate installation'; END IF;
END
$policies$;
-- Future differential acceptance: live A and B own reads, revoked/expired/
-- banned/anonymous sessions, cross-user reads/writes, profile and merchant
-- allowed edits, payment request pending-only inserts; no live funds.
-- Privileged definer routines and service roles are separate authorization paths.
-- The existing private-function audit must explicitly account for this narrow
-- grant if adopted. This is NOT an approved deployment.
ROLLBACK;
