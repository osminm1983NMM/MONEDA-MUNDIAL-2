-- DRAFT, NOT A MIGRATION. Authorized disposable synthetic rehearsal only.
-- Never run against the hosted DEMO or financial LAB database.
-- Source: read-only catalog inspection, 2026-12-07.
-- Do not promote merely because this rehearsal succeeds.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '20s';
DO $guard$
DECLARE target oid; helper oid; original text; candidate text; before_acl aclitem[]; before_owner oid;
BEGIN
 IF current_database() <> 'mwd_demo_isolated'
 OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database())
      IS DISTINCT FROM 'MWD_DISPOSABLE_CONCURRENCY_TEST_ONLY'
 THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
 IF (SELECT count(*) FROM auth.users) <> 2 OR
 (SELECT count(*) FROM auth.users WHERE
 ((id='f1a00000-0000-4000-8000-000000000001' AND email='fixture-a@example.invalid')
 OR (id='f1a00000-0000-4000-8000-000000000002' AND email='fixture-b@example.invalid'))
 AND coalesce(encrypted_password,'')='') <> 2
 THEN RAISE EXCEPTION 'SYNTHETIC_FIXTURES_REQUIRED'; END IF;
 IF EXISTS (SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM false)
 THEN RAISE EXCEPTION 'REAL_PAYMENTS_MUST_BE_DISABLED'; END IF;

 target := to_regprocedure('public.mwd_conversion_reconcile_demo(uuid)');
 helper := to_regprocedure('mwd_pickup_private.has_live_reservation_session_v1()');
 IF target IS NULL OR helper IS NULL THEN RAISE EXCEPTION 'REVIEWED_FUNCTIONS_REQUIRED'; END IF;
 original := pg_get_functiondef(target);
 IF md5(original) <> '90cb64980034953349412a913968460d'
 OR md5(pg_get_functiondef(helper)) <> '444c0074c04712edb97ae03cefafeb02'
 THEN RAISE EXCEPTION 'DEFINITION_DRIFT_REQUIRES_REVIEW'; END IF;
 SELECT proacl,proowner INTO before_acl,before_owner FROM pg_proc WHERE oid=target;
 IF has_function_privilege('anon',target,'EXECUTE')
 OR NOT has_function_privilege('authenticated',target,'EXECUTE')
 THEN RAISE EXCEPTION 'UNEXPECTED_BASELINE_ACL'; END IF;
 candidate := replace(original, 'if v_user is null then',
   'if v_user is null or not mwd_pickup_private.has_live_reservation_session_v1() then');
 IF candidate=original OR
 (length(original)-length(replace(original,'if v_user is null then','')))/length('if v_user is null then')<>1
 THEN RAISE EXCEPTION 'UNEXPECTED_GUARD_SOURCE'; END IF;
 EXECUTE candidate;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=target AND proacl IS NOT DISTINCT FROM before_acl AND proowner=before_owner)
 OR pg_get_functiondef(target) IS DISTINCT FROM candidate
 THEN RAISE EXCEPTION 'UNEXPECTED_FUNCTION_CHANGE'; END IF;
END $guard$;
-- Structural rehearsal only; no customer RPC is invoked by this file.
-- A separate authorized fixture suite must test a valid live session,
-- missing/malformed/revoked/expired/foreign session, banned/deleted/anonymous
-- users, foreign/unknown quotes, and exact quoted/executed/expired projections.
-- Include races with confirmation and confirm no accounting mutations.
-- Older SQL fixtures lacking session_id/is_anonymous must be revised to
-- provision real synthetic auth.sessions rather than bypass the new guard.
ROLLBACK;
