-- Moneda Mundial DEMO: release gate for live-session hardening.
-- Read-only catalogue inspection. Does not execute business RPCs or alter balances.
-- Run with a trusted database maintenance connection against the DEMO only.
-- This is a verification script, not the deployed migration or a functional test.
WITH expected(signature) AS (
  VALUES
    ('public.mwd_agent_my_scope_demo()'),
    ('public.mwd_cancel_payment_request_demo(uuid)'),
    ('public.mwd_conversion_reconcile_demo(uuid)'),
    ('public.mwd_conversion_wallet_demo()'),
    ('public.mwd_get_payment_request_demo(uuid)'),
    ('public.mwd_operation_status_demo(uuid)'),
    ('public.mwd_pending_recipient_check_demo(uuid,text)'),
    ('public.mwd_pickup_cancel_demo(uuid)'),
    ('public.mwd_pickup_create_demo(text,bigint,uuid)'),
    ('public.mwd_pickup_my_orders_demo()')
), details AS (
  SELECT e.signature, p.oid IS NOT NULL AS exists_in_db,
         COALESCE(p.prosecdef, false) AS security_definer,
         COALESCE(p.prosrc LIKE '%mwd_pickup_private.has_live_reservation_session_v1()%', false) AS guard_reference_present,
         COALESCE(EXISTS (
           SELECT 1 FROM unnest(p.proconfig) AS c(setting)
           WHERE c.setting LIKE 'search_path=%'
         ), false) AS fixed_search_path,
         COALESCE(has_function_privilege('authenticated', p.oid, 'EXECUTE'), false) AS authenticated_execute,
         COALESCE(has_function_privilege('anon', p.oid, 'EXECUTE'), false) AS anon_execute
  FROM expected e
  LEFT JOIN pg_proc p ON p.oid = to_regprocedure(e.signature)
)
SELECT signature, exists_in_db, security_definer, guard_reference_present,
       fixed_search_path, authenticated_execute, anon_execute,
       CASE WHEN exists_in_db AND security_definer AND guard_reference_present
            AND fixed_search_path AND authenticated_execute AND NOT anon_execute
            THEN 'CATALOGUE_PASS' ELSE 'BLOCK_RELEASE' END AS result
FROM details ORDER BY signature;
-- Require 10 catalogue passes; this alone never establishes runtime authorization.
-- Separately verify revoked sessions, cross-account access, retries, and Android.
