\set ON_ERROR_STOP on
-- Manual catalog-only preflight. NOT a migration. No application rows read.
-- Run only on a disposable, authorized PostgreSQL database after restoring the
-- intended schema. This file cannot establish the safety of a hosted project.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '10s';
DO $$
BEGIN
  IF current_setting('server_version_num')::int/10000 <> 17
     OR current_database() <> 'mwd_candidate_contract_fixture'
     OR current_setting('mwd.disposable_fixture', true)
        IS DISTINCT FROM 'candidate-contract-20261220'
     OR inet_server_addr() IS NOT NULL THEN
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
         AND (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
              WHERE n.nspname='public' AND p.proname=e.name AND p.prokind='f')=1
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
), accounting_column(schema_name,table_name,column_name,type_name,required_not_null) AS (VALUES
  ('public','mwd_operations','actor_id','uuid',true),
  ('public','mwd_operations','request_id','uuid',true),
  ('mwd_pickup_private','demo_mwd_reservations','user_id','uuid',true),
  ('mwd_pickup_private','demo_mwd_reservations','request_id','uuid',true),
  ('mwd_pickup_private','demo_mwd_reservations','amount_cents','bigint',true),
  ('mwd_pickup_private','demo_mwd_reservations','currency_code','text',true),
  ('mwd_pickup_private','demo_mwd_reservations','status','text',true),
  ('mwd_pickup_private','demo_mwd_reservations','created_at','timestamp with time zone',true),
  ('mwd_pickup_private','demo_mwd_reservations','expires_at','timestamp with time zone',true),
  ('mwd_pickup_private','demo_mwd_reservations','released_at','timestamp with time zone',false)
), accounting_column_checks AS (
  SELECT 'ACCOUNTING COLUMN '||e.schema_name||'.'||e.table_name||'.'||e.column_name AS item,
         coalesce(c.relkind IN ('r','p') AND format_type(a.atttypid,a.atttypmod)=e.type_name
           AND (NOT e.required_not_null OR a.attnotnull),false) AS passed
    FROM accounting_column e LEFT JOIN pg_namespace ns ON ns.nspname=e.schema_name
    LEFT JOIN pg_class c ON c.relnamespace=ns.oid AND c.relname=e.table_name
    LEFT JOIN pg_attribute a ON a.attrelid=c.oid AND a.attname=e.column_name
         AND a.attnum>0 AND NOT a.attisdropped
), private_reservation_check AS (
  SELECT 'PRIVATE reservation journal' AS item,
    coalesce(c.relkind IN ('r','p') AND c.relrowsecurity
      AND NOT has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      AND NOT has_any_column_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
      AND NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      AND NOT has_any_column_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,REFERENCES'),false) AS passed
  FROM (VALUES (1)) AS anchor(n)
  LEFT JOIN pg_namespace ns ON ns.nspname='mwd_pickup_private'
  LEFT JOIN pg_class c ON c.relnamespace=ns.oid AND c.relname='demo_mwd_reservations'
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
), expected_unique(schema_name,table_name,key_columns) AS (VALUES
  ('public','mwd_wallets',ARRAY['user_id']::text[]),
  ('public','mwd_wallets',ARRAY['account_code']::text[]),
  ('public','mwd_operations',ARRAY['actor_id','request_id']::text[]),
  ('mwd_pickup_private','demo_mwd_reservations',ARRAY['user_id','request_id']::text[])
), unique_checks AS (
  SELECT 'UNIQUE '||e.schema_name||'.'||e.table_name||' ('||array_to_string(e.key_columns,',')||')' AS item,
    EXISTS (
      SELECT 1 FROM pg_index i
      WHERE i.indrelid=c.oid AND i.indisunique AND i.indisvalid AND i.indisready
        AND i.indislive AND i.indimmediate AND i.indpred IS NULL AND i.indexprs IS NULL
        AND i.indnkeyatts=cardinality(e.key_columns)
        AND (
          SELECT count(*)=cardinality(e.key_columns)
             AND coalesce(bool_and(a.attnotnull AND a.attname::text=ANY(e.key_columns)),false)
             AND count(DISTINCT a.attname)=cardinality(e.key_columns)
          FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum,position)
          JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=k.attnum AND NOT a.attisdropped
          WHERE k.position<=i.indnkeyatts
        )
    ) AS passed
  FROM expected_unique e
  LEFT JOIN pg_namespace n ON n.nspname=e.schema_name
  LEFT JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.table_name AND c.relkind IN ('r','p')
), checks AS (
  SELECT * FROM rpc_checks UNION ALL SELECT * FROM column_checks UNION ALL SELECT * FROM table_checks
  UNION ALL SELECT * FROM accounting_column_checks UNION ALL SELECT * FROM private_reservation_check
  UNION ALL SELECT * FROM unique_checks
  UNION ALL SELECT 'ROLE anon/authenticated no superuser or BYPASSRLS',
    count(*)=2 AND bool_and(NOT rolsuper AND NOT rolbypassrls)
    FROM pg_roles WHERE rolname IN ('anon','authenticated')
)
SELECT coalesce(bool_and(passed IS TRUE),false) AS contract_ok,
       count(*) FILTER (WHERE passed IS NOT TRUE) AS failed_count,
       coalesce(string_agg(item, '; ' ORDER BY item) FILTER (WHERE passed IS NOT TRUE),'none') AS failed_items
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
