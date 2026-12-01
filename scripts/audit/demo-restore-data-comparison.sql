-- DEMO only. Keep comparison output private; never commit digests or export row contents.
-- Compare source and isolated restore at the same recovery point.
-- Scope: 42 application tables observed 2026-12-01; excludes auth and storage.
-- Small DEMO only: string_agg can be unsuitable for large tables. Not a backup.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path = pg_catalog;
SET LOCAL timezone = 'UTC';
SET LOCAL datestyle = 'ISO, YMD';
SET LOCAL intervalstyle = 'iso_8601';
SET LOCAL extra_float_digits = 3;
SET LOCAL bytea_output = 'hex';
SELECT 'mwd_agents_private.demo_assignment_audit' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_agents_private"."demo_assignment_audit" t) fingerprints
UNION ALL
SELECT 'mwd_agents_private.demo_assignments' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_agents_private"."demo_assignments" t) fingerprints
UNION ALL
SELECT 'mwd_core.countries' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_core"."countries" t) fingerprints
UNION ALL
SELECT 'mwd_core.country_currencies' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_core"."country_currencies" t) fingerprints
UNION ALL
SELECT 'mwd_core.currencies' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_core"."currencies" t) fingerprints
UNION ALL
SELECT 'mwd_core.payment_corridors' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_core"."payment_corridors" t) fingerprints
UNION ALL
SELECT 'mwd_finance_private.demo_fee_change_audit' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_finance_private"."demo_fee_change_audit" t) fingerprints
UNION ALL
SELECT 'mwd_finance_private.demo_fee_routes' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_finance_private"."demo_fee_routes" t) fingerprints
UNION ALL
SELECT 'mwd_finance_private.ledger_accounts' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_finance_private"."ledger_accounts" t) fingerprints
UNION ALL
SELECT 'mwd_finance_private.ledger_entries' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_finance_private"."ledger_entries" t) fingerprints
UNION ALL
SELECT 'mwd_finance_private.ledger_transactions' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_finance_private"."ledger_transactions" t) fingerprints
UNION ALL
SELECT 'mwd_finance_private.world_country_catalog' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_finance_private"."world_country_catalog" t) fingerprints
UNION ALL
SELECT 'mwd_partners_private.change_audit' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_partners_private"."change_audit" t) fingerprints
UNION ALL
SELECT 'mwd_partners_private.due_diligence_reviews' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_partners_private"."due_diligence_reviews" t) fingerprints
UNION ALL
SELECT 'mwd_partners_private.engagements' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_partners_private"."engagements" t) fingerprints
UNION ALL
SELECT 'mwd_partners_private.locations' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_partners_private"."locations" t) fingerprints
UNION ALL
SELECT 'mwd_partners_private.partners' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_partners_private"."partners" t) fingerprints
UNION ALL
SELECT 'mwd_pickup_private.demo_claim_attempts' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_pickup_private"."demo_claim_attempts" t) fingerprints
UNION ALL
SELECT 'mwd_pickup_private.demo_mwd_reservations' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_pickup_private"."demo_mwd_reservations" t) fingerprints
UNION ALL
SELECT 'mwd_pickup_private.demo_order_events' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_pickup_private"."demo_order_events" t) fingerprints
UNION ALL
SELECT 'mwd_pickup_private.demo_orders' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_pickup_private"."demo_orders" t) fingerprints
UNION ALL
SELECT 'mwd_planning.requirements' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_planning"."requirements" t) fingerprints
UNION ALL
SELECT 'mwd_remittance_demo_private.events' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_remittance_demo_private"."events" t) fingerprints
UNION ALL
SELECT 'mwd_remittance_demo_private.orders' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_remittance_demo_private"."orders" t) fingerprints
UNION ALL
SELECT 'mwd_remittance_demo_private.payout_assignments' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_remittance_demo_private"."payout_assignments" t) fingerprints
UNION ALL
SELECT 'mwd_remittance_demo_private.payout_events' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_remittance_demo_private"."payout_events" t) fingerprints
UNION ALL
SELECT 'mwd_remittance_demo_private.pickup_code_attempts' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_remittance_demo_private"."pickup_code_attempts" t) fingerprints
UNION ALL
SELECT 'mwd_remittance_demo_private.pickup_code_events' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_remittance_demo_private"."pickup_code_events" t) fingerprints
UNION ALL
SELECT 'mwd_remittance_demo_private.pickup_code_samples' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_remittance_demo_private"."pickup_code_samples" t) fingerprints
UNION ALL
SELECT 'mwd_swap_private.demo_balances' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_swap_private"."demo_balances" t) fingerprints
UNION ALL
SELECT 'mwd_swap_private.demo_conversions' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_swap_private"."demo_conversions" t) fingerprints
UNION ALL
SELECT 'mwd_swap_private.demo_journal' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_swap_private"."demo_journal" t) fingerprints
UNION ALL
SELECT 'mwd_swap_private.demo_policy_audit' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_swap_private"."demo_policy_audit" t) fingerprints
UNION ALL
SELECT 'mwd_swap_private.demo_pool' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_swap_private"."demo_pool" t) fingerprints
UNION ALL
SELECT 'mwd_swap_private.demo_quotes' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_swap_private"."demo_quotes" t) fingerprints
UNION ALL
SELECT 'mwd_swap_private.demo_rates' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "mwd_swap_private"."demo_rates" t) fingerprints
UNION ALL
SELECT 'public.mwd_admin_roles' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "public"."mwd_admin_roles" t) fingerprints
UNION ALL
SELECT 'public.mwd_merchants' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "public"."mwd_merchants" t) fingerprints
UNION ALL
SELECT 'public.mwd_operations' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "public"."mwd_operations" t) fingerprints
UNION ALL
SELECT 'public.mwd_payment_requests' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "public"."mwd_payment_requests" t) fingerprints
UNION ALL
SELECT 'public.mwd_profiles' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "public"."mwd_profiles" t) fingerprints
UNION ALL
SELECT 'public.mwd_wallets' AS table_name, count(*) AS row_count, encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM "public"."mwd_wallets" t) fingerprints
ORDER BY table_name;
COMMIT;
