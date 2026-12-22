-- PROPOSAL ONLY; manual read-only catalogue review on an explicitly approved
-- isolated PostgreSQL/Supabase lab. Never run on production without separate approval.
-- No RPC invocation, customer rows, auth claims, balances or credentials returned.
-- Input names are derived from V6 client source, not assumed SQL data types.
-- PASS means this limited catalogue condition only; not functional acceptance.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '5s';
SET LOCAL lock_timeout = '1s';
WITH expected(name, input_names, enabled) AS (
 VALUES
 ('mwd_operation_status_demo',ARRAY['p_request_id']::text[],true),
 ('mwd_conversion_wallet_demo',ARRAY[]::text[],true),
 ('mwd_pickup_my_orders_demo',ARRAY[]::text[],true),
 ('mwd_conversion_reconcile_demo',ARRAY['p_quote_id']::text[],true),
 ('mwd_transfer_demo',ARRAY['p_recipient_code','p_amount_cents','p_request_id']::text[],true),
 ('mwd_contribute_demo',ARRAY['p_amount_cents','p_request_id']::text[],true),
 ('mwd_conversion_quote_demo',ARRAY['p_from_asset','p_amount_micro','p_client_request_id']::text[],true),
 ('mwd_conversion_confirm_demo',ARRAY['p_quote_id']::text[],true),
 ('mwd_pickup_create_demo',ARRAY['p_destination_country','p_amount_cents','p_request_id']::text[],true),
 ('mwd_pickup_cancel_demo',ARRAY['p_order_id']::text[],true),
 ('mwd_history_receipts_v2_demo',ARRAY[]::text[],false),
 ('mwd_owner_partners_demo',ARRAY[]::text[],true),
 ('mwd_owner_partner_locations_demo',ARRAY['p_partner_id']::text[],true),
 ('mwd_owner_partner_audit_demo',ARRAY['p_partner_id']::text[],true),
 ('mwd_owner_partner_save_demo',ARRAY['p_legal_name','p_partner_kind','p_country_code']::text[],true),
 ('mwd_owner_partner_set_status_demo',ARRAY['p_partner_id','p_new_status']::text[],true),
 ('mwd_owner_partner_location_save_demo',ARRAY['p_partner_id','p_display_name','p_city','p_currency_code','p_hours_note']::text[],true)
), known_types(name, input_types) AS (
 VALUES ('mwd_transfer_demo','text, bigint, uuid'),
 ('mwd_contribute_demo','bigint, uuid'),
 ('mwd_conversion_quote_demo','text, bigint, uuid'),
 ('mwd_conversion_confirm_demo','uuid')
), roles AS (
 SELECT to_regrole('anon') AS anon_id, to_regrole('authenticated') AS auth_id
), found AS (
 SELECT e.name,e.input_names,e.enabled,p.oid,p.pronargs,p.prokind,
   k.input_types AS reviewed_types, oidvectortypes(p.proargtypes) AS actual_types,
   COALESCE(p.proargnames[1:p.pronargs],ARRAY[]::text[]) AS actual_names,
   p.proargmodes,
   p.prosecdef,
   COALESCE(p.proconfig && ARRAY['search_path=""','search_path=']::text[],false) AS empty_path,
   CASE WHEN p.oid IS NOT NULL AND r.anon_id IS NOT NULL THEN has_function_privilege(r.anon_id::oid,p.oid,'EXECUTE') END AS anon_execute,
   CASE WHEN p.oid IS NOT NULL AND r.auth_id IS NOT NULL THEN has_function_privilege(r.auth_id::oid,p.oid,'EXECUTE') END AS auth_execute,
   CASE WHEN p.oid IS NOT NULL THEN EXISTS (
     SELECT 1 FROM aclexplode(COALESCE(p.proacl,acldefault('f',p.proowner))) a
     WHERE a.grantee=0 AND a.privilege_type='EXECUTE'
   ) END AS public_execute,
   r.anon_id IS NOT NULL AND r.auth_id IS NOT NULL AS roles_present
 FROM expected e CROSS JOIN roles r
 LEFT JOIN known_types k ON k.name=e.name
 LEFT JOIN pg_namespace n ON n.nspname='public'
 LEFT JOIN pg_proc p ON p.pronamespace=n.oid AND p.proname=e.name
), assessed AS (
 SELECT *,count(oid) OVER(PARTITION BY name) AS definitions
 FROM found
)
SELECT name, enabled AS expected_for_future_connected_lab,
 CASE
 WHEN NOT roles_present THEN 'BLOCK_ROLE_MISSING'
 WHEN oid IS NULL AND NOT enabled THEN 'OPTIONAL_ABSENT'
 WHEN oid IS NULL THEN 'BLOCK_MISSING'
 WHEN definitions<>1 THEN 'BLOCK_OVERLOAD_REVIEW'
 WHEN prokind<>'f' OR proargmodes IS NOT NULL OR actual_names<>input_names
   THEN 'BLOCK_SIGNATURE_REVIEW'
 WHEN reviewed_types IS NOT NULL AND actual_types IS DISTINCT FROM reviewed_types
   THEN 'BLOCK_INPUT_TYPES'
 WHEN anon_execute IS DISTINCT FROM false OR public_execute IS DISTINCT FROM false
   THEN 'BLOCK_PUBLIC_OR_ANON_EXECUTE'
 WHEN enabled AND auth_execute IS DISTINCT FROM true THEN 'BLOCK_AUTH_EXECUTE_MISSING'
 WHEN NOT enabled AND auth_execute IS DISTINCT FROM false THEN 'BLOCK_OPTIONAL_ENDPOINT_EXPOSED'
 WHEN prosecdef AND NOT empty_path THEN 'BLOCK_DEFINER_PATH_REVIEW'
 WHEN reviewed_types IS NULL THEN 'REVIEW_INPUT_TYPES'
 ELSE 'CATALOGUE_PASS_ONLY' END AS result,
 CASE WHEN oid IS NOT NULL THEN pg_get_function_identity_arguments(oid) END AS signature
FROM assessed ORDER BY name,signature;

WITH expected(name) AS (VALUES ('mwd_wallets'),('mwd_operations'),('mwd_admin_roles')),
roles AS (SELECT to_regrole('anon') AS anon_id,to_regrole('authenticated') AS auth_id)
SELECT e.name,
 CASE WHEN c.oid IS NULL OR c.relkind NOT IN ('r','p') THEN 'BLOCK_TABLE_MISSING'
 WHEN r.anon_id IS NULL OR r.auth_id IS NULL THEN 'BLOCK_ROLE_MISSING'
 WHEN EXISTS (SELECT 1 FROM pg_roles pr
    WHERE pr.oid IN (r.anon_id::oid,r.auth_id::oid) AND (pr.rolsuper OR pr.rolbypassrls))
   THEN 'BLOCK_CLIENT_ROLE_RLS_BYPASS'
 WHEN pg_has_role(r.anon_id::oid,c.relowner,'MEMBER')
   OR pg_has_role(r.auth_id::oid,c.relowner,'MEMBER')
   THEN 'BLOCK_CLIENT_TABLE_OWNER_MEMBERSHIP'
 WHEN NOT c.relrowsecurity THEN 'BLOCK_RLS_DISABLED'
 WHEN NOT EXISTS (SELECT 1 FROM pg_policy pol WHERE pol.polrelid=c.oid
   AND pol.polcmd IN ('r','*') AND pol.polpermissive
   AND EXISTS (SELECT 1 FROM unnest(pol.polroles) AS pr(role_oid)
      WHERE CASE WHEN pr.role_oid=0 THEN true
        ELSE pg_has_role(r.auth_id::oid,pr.role_oid,'MEMBER') END))
   THEN 'BLOCK_NO_APPLICABLE_READ_POLICY'
 WHEN has_table_privilege(r.anon_id::oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
   OR has_any_column_privilege(r.anon_id::oid,c.oid,'SELECT,INSERT,UPDATE')
   THEN 'BLOCK_ANON_ACCESS'
 WHEN NOT has_table_privilege(r.auth_id::oid,c.oid,'SELECT') THEN 'BLOCK_AUTH_READ_MISSING'
 WHEN has_table_privilege(r.auth_id::oid,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE')
   OR has_any_column_privilege(r.auth_id::oid,c.oid,'INSERT,UPDATE')
   THEN 'BLOCK_DIRECT_FINANCIAL_WRITE'
 ELSE 'CATALOGUE_PASS_ONLY' END AS result,
 (SELECT count(*) FROM pg_policy pol WHERE pol.polrelid=c.oid) AS policy_count
FROM expected e CROSS JOIN roles r
LEFT JOIN pg_namespace n ON n.nspname='public'
LEFT JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.name
ORDER BY e.name;
ROLLBACK;
-- LIMITATIONS: checks do not prove ownership, JWT validation, effective API exposure,
-- safe role inheritance, function body behavior or correct row policy predicates.
-- Only four input type lists have independent proposal evidence; other signatures require review.
-- Role membership checks are conservative, not a complete privilege escalation analysis.
-- Future lab requires negative authorization and concurrency tests; no automatic enablement.
