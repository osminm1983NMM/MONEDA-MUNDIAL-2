-- READ ONLY catalog preflight. No application RPC, user rows or writes.
-- Observed 2026-12-07 on the original DEMO project, not the financial LAB.
-- A PASS_BASELINE row means exact expected old definition, NOT deployed security.
-- This is a review artifact, never a migration or deployment authorization.
WITH expected(signature,baseline_md5,requires_live_guard,expected_owner,expected_anon,expected_authenticated) AS (
 VALUES
 ('public.mwd_conversion_quote_demo(text,bigint,uuid)','d0461f34333daa4760db17b57b9ecf8e',true,'postgres',false,true),
 ('public.mwd_conversion_confirm_demo(uuid)','e366f92dbf9487037fb40dba122f44ec',true,'postgres',false,true),
 ('public.mwd_conversion_reconcile_demo(uuid)','90cb64980034953349412a913968460d',false,'postgres',false,true),
 ('public.mwd_conversion_wallet_demo()','d22313be7853de36e74d6efa749847db',false,'postgres',false,true),
 ('public.mwd_operation_status_demo(uuid)','49fedde2e382a083535e9d01e6b5ca48',false,'postgres',false,true),
 ('public.mwd_pending_recipient_check_demo(uuid,text)','1b383c86178a689f0c8b11f912540d91',false,'postgres',false,true),
 ('mwd_pickup_private.has_live_reservation_session_v1()','444c0074c04712edb97ae03cefafeb02',false,'postgres',false,false)
), observed AS (
 SELECT e.*,p.oid,md5(pg_get_functiondef(p.oid)) AS actual_md5,
 p.prosecdef AS security_definer,p.proconfig AS configuration,pg_get_userbyid(p.proowner) AS actual_owner,
 has_function_privilege('anon',p.oid,'EXECUTE') AS actual_anon,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS actual_authenticated,
 position('has_live_reservation_session_v1()' in p.prosrc)>0 AS guard_present
 FROM expected e LEFT JOIN pg_catalog.pg_proc p ON p.oid=to_regprocedure(e.signature)
)
SELECT signature,baseline_md5,actual_md5,guard_present,security_definer,actual_owner,actual_anon,actual_authenticated,
 CASE WHEN oid IS NOT NULL AND actual_md5=baseline_md5 AND security_definer
 AND configuration=ARRAY['search_path=""']::text[] AND actual_owner=expected_owner
 AND actual_anon=expected_anon AND actual_authenticated=expected_authenticated
 AND guard_present=requires_live_guard THEN 'PASS_BASELINE' ELSE 'STOP_REVIEW_DRIFT' END AS result
FROM observed ORDER BY signature;
-- Do not treat presence of a string as proof of authorization. The exact
-- function hash is a baseline drift guard; behavioral tests remain required.
-- Existing server proposals:
-- scripts/proposals/demo-recovery-session-rehearsal.sql (four RPCs)
-- scripts/proposals/demo-conversion-final-expiry-rehearsal.sql (confirm)
-- scripts/proposals/demo-conversion-final-expiry-rollback-rehearsal.sql
-- These scripts are fixture-only. Do not remove their safeguards to deploy.
-- Hosted release gates: independently review candidate definitions, preserve
-- owners/ACL/attributes, obtain an encrypted recoverable backup, separately
-- authorize a guarded change and its rollback, test exact live auth and
-- synthetic transactions under controlled conditions, then recheck hashes.
-- No real payment activation; no deployment of a new APK solely on fixture PASS.
