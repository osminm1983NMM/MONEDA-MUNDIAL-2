-- Read-only hosted receipt release gate. No customer records are returned.
-- Run before any approved hosted deployment. Structural checks are not a backup
-- or functional acceptance. Requires separate private restore evidence.
BEGIN READ ONLY;
WITH checks AS (
 SELECT 'no_real_payment_routes' AS gate,
   NOT EXISTS(SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM false) AS passed
 UNION ALL SELECT 'no_pending_requests',
   NOT EXISTS(SELECT 1 FROM public.mwd_payment_requests WHERE status='pending')
 UNION ALL SELECT 'supported_payment_request_shapes',
   NOT EXISTS(SELECT 1 FROM public.mwd_payment_requests WHERE merchant_user_id IS NULL OR amount_cents IS NULL
     OR amount_cents NOT BETWEEN 1 AND 100000000 OR currency_code IS DISTINCT FROM 'MWD' OR status IS NULL)
 UNION ALL SELECT 'supported_receipt_row_shapes',
   NOT EXISTS(SELECT 1 FROM public.mwd_operations WHERE kind NOT IN ('transfer','contribution') OR kind IS NULL OR source_user_id IS NULL
     OR amount_cents IS NULL OR amount_cents NOT BETWEEN 1 AND 100000000 OR created_at IS NULL
     OR (kind='transfer' AND (destination_user_id IS NULL OR destination_user_id=source_user_id))
     OR (kind='contribution' AND destination_user_id IS NOT NULL))
 UNION ALL SELECT 'reserved_balance_bounds',
   NOT EXISTS(SELECT 1 FROM public.mwd_wallets WHERE reserved_cents IS NULL OR balance_cents IS NULL OR reserved_cents<0 OR reserved_cents>balance_cents)
 UNION ALL SELECT 'receipt_schema_not_installed',
   to_regclass('mwd_finance_private.demo_merchant_settlements') IS NULL AND
   to_regclass('mwd_finance_private.demo_merchant_legacy_unverified') IS NULL AND
   to_regprocedure('public.mwd_history_receipts_v2_demo()') IS NULL
 UNION ALL SELECT 'session_helper_internal',
   COALESCE((SELECT p.prosecdef AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE')
      AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
      AND NOT has_function_privilege('service_role',p.oid,'EXECUTE')
      FROM pg_proc p WHERE p.oid=to_regprocedure('mwd_pickup_private.has_live_reservation_session_v1()')),false)
 UNION ALL SELECT 'transfer_guard_and_reserve_check',
   COALESCE((SELECT p.prosecdef AND p.prosrc LIKE '%has_live_reservation_session_v1()%'
      AND p.prosrc LIKE '%v_balance - v_reserved%'
      AND has_function_privilege('authenticated',p.oid,'EXECUTE')
      AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
      FROM pg_proc p WHERE p.oid=to_regprocedure('public.mwd_transfer_demo(text,bigint,uuid)')),false)
 UNION ALL SELECT 'existing_receipt_dependencies',
   to_regprocedure('public.mwd_history_demo()') IS NOT NULL AND
   to_regprocedure('public.mwd_pay_merchant_demo(uuid)') IS NOT NULL
)
SELECT gate, CASE WHEN passed IS TRUE THEN 'CATALOGUE_PASS' ELSE 'BLOCK_RELEASE' END AS result
FROM checks ORDER BY gate;
COMMIT;
-- Require all nine catalogue checks plus separately verified recovery and
-- maintenance authorization. Source-text inspection alone does not establish
-- runtime authorization; keep the isolated regression requirement.
-- Recheck within the final deployment transaction.
