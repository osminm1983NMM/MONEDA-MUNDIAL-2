-- READ ONLY. Run privately against source immediately before export and restored destination.
-- Compare identical consistent snapshots; counts alone do not prove recoverability.
-- Never publish actual row data, credentials or dumps.
WITH counts AS (
SELECT 'mwd_agents_private.demo_assignment_audit'::text AS relation, count(*)::bigint AS rows FROM mwd_agents_private.demo_assignment_audit
UNION ALL
SELECT 'mwd_agents_private.demo_assignments'::text AS relation, count(*)::bigint AS rows FROM mwd_agents_private.demo_assignments
UNION ALL
SELECT 'mwd_core.countries'::text AS relation, count(*)::bigint AS rows FROM mwd_core.countries
UNION ALL
SELECT 'mwd_core.country_currencies'::text AS relation, count(*)::bigint AS rows FROM mwd_core.country_currencies
UNION ALL
SELECT 'mwd_core.currencies'::text AS relation, count(*)::bigint AS rows FROM mwd_core.currencies
UNION ALL
SELECT 'mwd_core.payment_corridors'::text AS relation, count(*)::bigint AS rows FROM mwd_core.payment_corridors
UNION ALL
SELECT 'mwd_finance_private.demo_fee_change_audit'::text AS relation, count(*)::bigint AS rows FROM mwd_finance_private.demo_fee_change_audit
UNION ALL
SELECT 'mwd_finance_private.demo_fee_routes'::text AS relation, count(*)::bigint AS rows FROM mwd_finance_private.demo_fee_routes
UNION ALL
SELECT 'mwd_finance_private.ledger_accounts'::text AS relation, count(*)::bigint AS rows FROM mwd_finance_private.ledger_accounts
UNION ALL
SELECT 'mwd_finance_private.ledger_entries'::text AS relation, count(*)::bigint AS rows FROM mwd_finance_private.ledger_entries
UNION ALL
SELECT 'mwd_finance_private.ledger_transactions'::text AS relation, count(*)::bigint AS rows FROM mwd_finance_private.ledger_transactions
UNION ALL
SELECT 'mwd_finance_private.world_country_catalog'::text AS relation, count(*)::bigint AS rows FROM mwd_finance_private.world_country_catalog
UNION ALL
SELECT 'mwd_partners_private.change_audit'::text AS relation, count(*)::bigint AS rows FROM mwd_partners_private.change_audit
UNION ALL
SELECT 'mwd_partners_private.due_diligence_reviews'::text AS relation, count(*)::bigint AS rows FROM mwd_partners_private.due_diligence_reviews
UNION ALL
SELECT 'mwd_partners_private.engagements'::text AS relation, count(*)::bigint AS rows FROM mwd_partners_private.engagements
UNION ALL
SELECT 'mwd_partners_private.locations'::text AS relation, count(*)::bigint AS rows FROM mwd_partners_private.locations
UNION ALL
SELECT 'mwd_partners_private.partners'::text AS relation, count(*)::bigint AS rows FROM mwd_partners_private.partners
UNION ALL
SELECT 'mwd_pickup_private.demo_claim_attempts'::text AS relation, count(*)::bigint AS rows FROM mwd_pickup_private.demo_claim_attempts
UNION ALL
SELECT 'mwd_pickup_private.demo_mwd_reservations'::text AS relation, count(*)::bigint AS rows FROM mwd_pickup_private.demo_mwd_reservations
UNION ALL
SELECT 'mwd_pickup_private.demo_order_events'::text AS relation, count(*)::bigint AS rows FROM mwd_pickup_private.demo_order_events
UNION ALL
SELECT 'mwd_pickup_private.demo_orders'::text AS relation, count(*)::bigint AS rows FROM mwd_pickup_private.demo_orders
UNION ALL
SELECT 'mwd_planning.requirements'::text AS relation, count(*)::bigint AS rows FROM mwd_planning.requirements
UNION ALL
SELECT 'mwd_remittance_demo_private.events'::text AS relation, count(*)::bigint AS rows FROM mwd_remittance_demo_private.events
UNION ALL
SELECT 'mwd_remittance_demo_private.orders'::text AS relation, count(*)::bigint AS rows FROM mwd_remittance_demo_private.orders
UNION ALL
SELECT 'mwd_remittance_demo_private.payout_assignments'::text AS relation, count(*)::bigint AS rows FROM mwd_remittance_demo_private.payout_assignments
UNION ALL
SELECT 'mwd_remittance_demo_private.payout_events'::text AS relation, count(*)::bigint AS rows FROM mwd_remittance_demo_private.payout_events
UNION ALL
SELECT 'mwd_remittance_demo_private.pickup_code_attempts'::text AS relation, count(*)::bigint AS rows FROM mwd_remittance_demo_private.pickup_code_attempts
UNION ALL
SELECT 'mwd_remittance_demo_private.pickup_code_events'::text AS relation, count(*)::bigint AS rows FROM mwd_remittance_demo_private.pickup_code_events
UNION ALL
SELECT 'mwd_remittance_demo_private.pickup_code_samples'::text AS relation, count(*)::bigint AS rows FROM mwd_remittance_demo_private.pickup_code_samples
UNION ALL
SELECT 'mwd_swap_private.demo_balances'::text AS relation, count(*)::bigint AS rows FROM mwd_swap_private.demo_balances
UNION ALL
SELECT 'mwd_swap_private.demo_conversions'::text AS relation, count(*)::bigint AS rows FROM mwd_swap_private.demo_conversions
UNION ALL
SELECT 'mwd_swap_private.demo_journal'::text AS relation, count(*)::bigint AS rows FROM mwd_swap_private.demo_journal
UNION ALL
SELECT 'mwd_swap_private.demo_policy_audit'::text AS relation, count(*)::bigint AS rows FROM mwd_swap_private.demo_policy_audit
UNION ALL
SELECT 'mwd_swap_private.demo_pool'::text AS relation, count(*)::bigint AS rows FROM mwd_swap_private.demo_pool
UNION ALL
SELECT 'mwd_swap_private.demo_quotes'::text AS relation, count(*)::bigint AS rows FROM mwd_swap_private.demo_quotes
UNION ALL
SELECT 'mwd_swap_private.demo_rates'::text AS relation, count(*)::bigint AS rows FROM mwd_swap_private.demo_rates
UNION ALL
SELECT 'public.mwd_admin_roles'::text AS relation, count(*)::bigint AS rows FROM public.mwd_admin_roles
UNION ALL
SELECT 'public.mwd_merchants'::text AS relation, count(*)::bigint AS rows FROM public.mwd_merchants
UNION ALL
SELECT 'public.mwd_operations'::text AS relation, count(*)::bigint AS rows FROM public.mwd_operations
UNION ALL
SELECT 'public.mwd_payment_requests'::text AS relation, count(*)::bigint AS rows FROM public.mwd_payment_requests
UNION ALL
SELECT 'public.mwd_profiles'::text AS relation, count(*)::bigint AS rows FROM public.mwd_profiles
UNION ALL
SELECT 'public.mwd_wallets'::text AS relation, count(*)::bigint AS rows FROM public.mwd_wallets
UNION ALL
SELECT 'auth.users'::text AS relation, count(*)::bigint AS rows FROM auth.users
UNION ALL
SELECT 'auth.identities'::text AS relation, count(*)::bigint AS rows FROM auth.identities
UNION ALL
SELECT 'storage.buckets'::text AS relation, count(*)::bigint AS rows FROM storage.buckets
UNION ALL
SELECT 'storage.objects'::text AS relation, count(*)::bigint AS rows FROM storage.objects
), inventory AS (
SELECT n.nspname||'.'||c.relname AS relation FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE (n.nspname='public' OR left(n.nspname,4)='mwd_') AND c.relkind IN ('r','p')
), expected AS (SELECT relation FROM counts WHERE relation NOT LIKE 'auth.%' AND relation NOT LIKE 'storage.%')
SELECT jsonb_build_object('counts',(SELECT jsonb_object_agg(relation,rows ORDER BY relation) FROM counts),
 'unexpected_application_tables',(SELECT coalesce(jsonb_agg(i.relation ORDER BY i.relation),'[]'::jsonb) FROM inventory i LEFT JOIN expected e USING(relation) WHERE e.relation IS NULL),
 'missing_application_tables',(SELECT coalesce(jsonb_agg(e.relation ORDER BY e.relation),'[]'::jsonb) FROM expected e LEFT JOIN inventory i USING(relation) WHERE i.relation IS NULL)) AS manifest;
