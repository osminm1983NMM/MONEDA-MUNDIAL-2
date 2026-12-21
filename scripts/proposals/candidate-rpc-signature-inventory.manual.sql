\set ON_ERROR_STOP on
-- Manual catalog inventory only; no RPC calls or application rows.
-- Run only in an authorized disposable PostgreSQL 17 cluster with no network.
-- This inventory does not establish that signatures are compatible.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '10s';
DO $$
BEGIN
 IF current_database() <> 'mwd_candidate_contract_fixture'
 OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'candidate-contract-20261220'
 OR current_setting('server_version_num')::int/10000 <> 17
 OR inet_server_addr() IS NOT NULL
 THEN RAISE EXCEPTION 'DISPOSABLE_LOCAL_FIXTURE_REQUIRED'; END IF;
END $$;
WITH expected(name) AS (VALUES
 ('mwd_operation_status_demo'),('mwd_transfer_demo'),('mwd_contribute_demo'),
 ('mwd_conversion_wallet_demo'),('mwd_conversion_reconcile_demo'),
 ('mwd_conversion_quote_demo'),('mwd_conversion_confirm_demo'),
 ('mwd_pickup_create_demo'),('mwd_pickup_my_orders_demo'),('mwd_pickup_cancel_demo'),
 ('mwd_owner_partners_demo'),('mwd_owner_partner_locations_demo'),
 ('mwd_owner_partner_audit_demo'),('mwd_owner_partner_save_demo'),
 ('mwd_owner_partner_set_status_demo'),('mwd_owner_partner_location_save_demo')
)
SELECT e.name,
 CASE WHEN p.oid IS NULL THEN 'MISSING' ELSE 'REVIEW_REQUIRED' END AS status,
 pg_get_function_identity_arguments(p.oid) AS identity_arguments,
 pg_get_function_arguments(p.oid) AS arguments_with_defaults,
 pg_get_function_result(p.oid) AS result_type,
 p.proretset AS returns_set
FROM expected e
LEFT JOIN pg_namespace ns ON ns.nspname='public'
LEFT JOIN pg_proc p ON p.pronamespace=ns.oid AND p.proname=e.name AND p.prokind='f'
ORDER BY e.name, identity_arguments;
ROLLBACK;
-- Compare every row against the exact restored, reviewed server definition.
-- Missing functions, unexpected overloads, defaults, types or return contracts block release.
-- Local socket is defense in depth, not proof of an isolated cluster.
