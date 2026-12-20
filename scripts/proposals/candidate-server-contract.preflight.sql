\set ON_ERROR_STOP on
-- Manual catalog-only preflight. NOT a migration. No application rows read.
-- Run only on a disposable, authorized PostgreSQL database after restoring the
-- intended schema. This file cannot establish the safety of a hosted project.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '10s';
DO $$
BEGIN
  IF current_database() <> 'mwd_candidate_contract_fixture'
     OR current_setting('mwd.disposable_fixture', true)
        IS DISTINCT FROM 'candidate-contract-20261220' THEN
    RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    RAISE EXCEPTION 'FIXTURE_ROLES_REQUIRED';
  END IF;
END $$;

-- Named RPC argument contracts are extracted from App.js.
-- Do not infer that a catalog match proves functional behavior or idempotency.
WITH expected_rpc(name, args) AS (VALUES
  ('mwd_operation_status_demo', ARRAY['p_request_id']::text[]),
  ('mwd_transfer_demo', ARRAY['p_recipient_code','p_amount_cents','p_request_id']),
  ('mwd_contribute_demo', ARRAY['p_amount_cents','p_request_id']),
  ('mwd_conversion_wallet_demo', ARRAY[]::text[]),
  ('mwd_conversion_reconcile_demo', ARRAY['p_quote_id']),
  ('mwd_conversion_quote_demo', ARRAY['p_from_asset','p_amount_micro','p_client_request_id']),
  ('mwd_conversion_confirm_demo', ARRAY['p_quote_id']),
  ('mwd_pickup_create_demo', ARRAY['p_destination_country','p_amount_cents','p_request_id']),
  ('mwd_pickup_my_orders_demo', ARRAY[]::text[]),
  ('mwd_pickup_cancel_demo', ARRAY['p_order_id']),
  ('mwd_owner_partners_demo', ARRAY[]::text[]),
  ('mwd_owner_partner_locations_demo', ARRAY['p_partner_id']),
  ('mwd_owner_partner_audit_demo', ARRAY['p_partner_id']),
  ('mwd_owner_partner_save_demo', ARRAY['p_legal_name','p_partner_kind','p_country_code']),
  ('mwd_owner_partner_set_status_demo', ARRAY['p_partner_id','p_new_status']),
  ('mwd_owner_partner_location_save_demo', ARRAY['p_partner_id','p_display_name','p_city','p_currency_code','p_hours_note'])
), rpc_matches AS (
  SELECT e.name, p.oid, p.prosecdef, p.proconfig
    FROM expected_rpc e JOIN pg_namespace ns ON ns.nspname='public'
    JOIN pg_proc p ON p.pronamespace=ns.oid AND p.proname=e.name
   WHERE p.prokind='f' AND p.pronargs=cardinality(e.args)
     AND p.proargmodes IS NULL
     AND coalesce(p.proargnames, ARRAY[]::text[]) @> e.args
     AND coalesce(p.proargnames, ARRAY[]::text[]) <@ e.args
), rpc_checks AS (
  SELECT 'RPC '||e.name AS item,
         count(m.oid)=1
         AND coalesce(bool_and(has_function_privilege('authenticated',m.oid,'EXECUTE')
                           AND NOT has_function_privilege('anon',m.oid,'EXECUTE')
                           AND (NOT m.prosecdef OR EXISTS (
                             SELECT 1 FROM unnest(m.proconfig) AS cfg(value)
                              WHERE value IN ('search_path=""','search_path=')
                           ))),false) AS passed
    FROM expected_rpc e LEFT JOIN rpc_matches m ON m.name=e.name
   GROUP BY e.name
), expected_column(table_name,column_name,type_name) AS (VALUES
  ('mwd_wallets','user_id','uuid'),
  ('mwd_wallets','account_code','text'),
  ('mwd_wallets','balance_cents','bigint'),
  ('mwd_wallets','reserved_cents','bigint'),
  ('mwd_operations','id','uuid'),
  ('mwd_operations','kind','text'),
  ('mwd_operations','source_user_id','uuid'),
  ('mwd_operations','destination_user_id','uuid'),
  ('mwd_operations','amount_cents','bigint'),
  ('mwd_operations','created_at','timestamp with time zone'),
  ('mwd_admin_roles','user_id','uuid'),
  ('mwd_admin_roles','role','text')
), column_checks AS (
  SELECT 'COLUMN '||e.table_name||'.'||e.column_name AS item,
         coalesce(format_type(a.atttypid,a.atttypmod)=e.type_name
           AND has_column_privilege('authenticated',c.oid,a.attnum,'SELECT')
           AND NOT has_column_privilege('anon',c.oid,a.attnum,'SELECT'),false) AS passed
    FROM expected_column e LEFT JOIN pg_namespace ns ON ns.nspname='public'
    LEFT JOIN pg_class c ON c.relnamespace=ns.oid AND c.relname=e.table_name
    LEFT JOIN pg_attribute a ON a.attrelid=c.oid AND a.attname=e.column_name
         AND a.attnum>0 AND NOT a.attisdropped
), expected_table(name) AS (
  VALUES ('mwd_wallets'),('mwd_operations'),('mwd_admin_roles')
), table_checks AS (
  SELECT 'TABLE '||e.name AS item,
         coalesce(c.relkind IN ('r','p') AND c.relrowsecurity
           AND EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid=c.oid)
           AND NOT has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE')
           AND NOT has_any_column_privilege('authenticated',c.oid,'INSERT,UPDATE')
           AND NOT has_table_privilege('anon',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE')
           AND NOT has_any_column_privilege('anon',c.oid,'SELECT,INSERT,UPDATE'),false) AS passed
    FROM expected_table e LEFT JOIN pg_namespace ns ON ns.nspname='public'
    LEFT JOIN pg_class c ON c.relnamespace=ns.oid AND c.relname=e.name
), checks AS (
  SELECT * FROM rpc_checks UNION ALL SELECT * FROM column_checks UNION ALL SELECT * FROM table_checks
  UNION ALL SELECT 'ROLE anon/authenticated no superuser or BYPASSRLS',
    count(*)=2 AND bool_and(NOT rolsuper AND NOT rolbypassrls)
    FROM pg_roles WHERE rolname IN ('anon','authenticated')
)
SELECT bool_and(passed) AS contract_ok,
       count(*) FILTER (WHERE NOT passed) AS failed_count,
       coalesce(string_agg(item, '; ' ORDER BY item) FILTER (WHERE NOT passed),'none') AS failed_items
  FROM checks
\gset
\echo 'Catalog preflight failures:' :failed_count :failed_items
\if :contract_ok
  \echo 'Catalog prerequisites present. Functional and authorization verification still required.'
  ROLLBACK;
\else
  ROLLBACK;
  DO $$ BEGIN RAISE EXCEPTION 'CANDIDATE_CONTRACT_NOT_READY'; END $$;
\endif
