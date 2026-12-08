-- Review-only catalogue inventory. No business RPC calls or customer rows.
-- Execute only through an authorized maintenance connection when requested.
-- Save privately; compare source and disposable fixture before any integration.
BEGIN READ ONLY;
WITH targets(signature, expected_presence) AS (
 VALUES
 ('mwd_pickup_private.has_live_reservation_session_v1()',true),
 ('mwd_pickup_private.has_fresh_reservation_session_v2()',false),
 ('public.mwd_transfer_demo(text,bigint,uuid)',true),
 ('public.mwd_contribute_demo(bigint,uuid)',true),
 ('public.mwd_conversion_quote_demo(text,bigint,uuid)',true),
 ('public.mwd_conversion_confirm_demo(uuid)',true),
 ('public.mwd_pay_merchant_demo(uuid)',true),
 ('public.mwd_history_demo()',true),
 ('public.mwd_history_receipts_v2_demo()',false),
 ('mwd_swap_private.reject_paused_conversion_demo()',true)
)
SELECT t.signature, t.expected_presence, p.oid IS NOT NULL AS present,
 CASE WHEN (p.oid IS NOT NULL)=t.expected_presence THEN 'REVIEW' ELSE 'BLOCK' END AS presence_gate,
 CASE WHEN p.oid IS NOT NULL THEN md5(pg_get_functiondef(p.oid)) END AS definition_fingerprint,
 pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS security_definer,
 p.provolatile AS volatility, p.proconfig AS settings, p.proacl::text AS acl,
 CASE WHEN p.oid IS NOT NULL THEN has_function_privilege('anon',p.oid,'EXECUTE') END AS anon_execute,
 CASE WHEN p.oid IS NOT NULL THEN has_function_privilege('authenticated',p.oid,'EXECUTE') END AS authenticated_execute,
 CASE WHEN p.oid IS NOT NULL THEN has_function_privilege('service_role',p.oid,'EXECUTE') END AS service_role_execute
FROM targets t LEFT JOIN pg_proc p ON p.oid=to_regprocedure(t.signature)
ORDER BY t.signature;

WITH targets(relation_name) AS (
 VALUES ('public.mwd_wallets'),('public.mwd_operations'),('public.mwd_payment_requests'),
 ('mwd_swap_private.demo_quotes'),('mwd_swap_private.demo_conversions'),
 ('mwd_swap_private.demo_journal'),('mwd_swap_private.demo_pool'),
 ('mwd_swap_private.demo_balances'),('mwd_swap_private.demo_rates')
)
SELECT t.relation_name,c.oid IS NOT NULL AS present,c.relrowsecurity AS rls_enabled,
 c.relforcerowsecurity AS force_rls,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('name',k.conname,'type',k.contype,'validated',k.convalidated,'definition',pg_get_constraintdef(k.oid)) ORDER BY k.conname)
 FROM pg_constraint k WHERE k.conrelid=c.oid),'[]'::jsonb) AS constraints,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('name',g.tgname,'enabled',g.tgenabled,'definition',pg_get_triggerdef(g.oid)) ORDER BY g.tgname)
 FROM pg_trigger g WHERE g.tgrelid=c.oid AND NOT g.tgisinternal),'[]'::jsonb) AS triggers
FROM targets t LEFT JOIN pg_class c ON c.oid=to_regclass(t.relation_name)
ORDER BY t.relation_name;
ROLLBACK;
-- Presence is not compatibility. Fingerprints detect drift, not authenticity.
-- Missing relations or changed definitions, grants or constraints require review.
-- No automatic approval, no deployment, no proof of functional authorization.
