-- Read-only; source executed successfully 2026-12-03.
-- Compare all twenty role/category groups in a compatible isolated restore.
-- These fingerprints cover catalog privilege predicates, not RLS row decisions, grant options, role passwords, or end-to-end Auth.
-- Never publish comparison digests. No raw records or secrets returned.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path=pg_catalog;
-- DEMO supplemental permission comparison. Compare output privately, not in public Git.
WITH ns AS (
 SELECT oid,nspname FROM pg_namespace WHERE nspname='public' OR left(nspname,4)='mwd_'
), roles AS (
 SELECT oid,rolname FROM pg_roles WHERE rolname IN ('anon','authenticated','authenticator','service_role')
), rel AS (
 SELECT c.oid,n.nspname,c.relname,c.relkind FROM pg_class c JOIN ns n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p','v','m','f','S')
), records AS (
 SELECT 'schema' AS category,r.rolname::text AS role_name,n.nspname::text AS identity,
 jsonb_build_array(has_schema_privilege(r.oid,n.oid,'USAGE'),has_schema_privilege(r.oid,n.oid,'CREATE'))::text AS definition
 FROM roles r CROSS JOIN ns n
 UNION ALL
 SELECT 'relation',r.rolname::text,c.nspname||'.'||c.relname,
 jsonb_build_array(has_table_privilege(r.oid,c.oid,'SELECT'),has_table_privilege(r.oid,c.oid,'INSERT'),has_table_privilege(r.oid,c.oid,'UPDATE'),has_table_privilege(r.oid,c.oid,'DELETE'),has_table_privilege(r.oid,c.oid,'TRUNCATE'),has_table_privilege(r.oid,c.oid,'REFERENCES'),has_table_privilege(r.oid,c.oid,'TRIGGER'))::text
 FROM roles r CROSS JOIN rel c WHERE c.relkind<>'S'
 UNION ALL
 SELECT 'column',r.rolname::text,c.nspname||'.'||c.relname||'.'||a.attname,
 jsonb_build_array(has_column_privilege(r.oid,c.oid,a.attnum,'SELECT'),has_column_privilege(r.oid,c.oid,a.attnum,'INSERT'),has_column_privilege(r.oid,c.oid,a.attnum,'UPDATE'),has_column_privilege(r.oid,c.oid,a.attnum,'REFERENCES'))::text
 FROM roles r CROSS JOIN rel c JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped WHERE c.relkind<>'S'
 UNION ALL
 SELECT 'sequence',r.rolname::text,c.nspname||'.'||c.relname,
 jsonb_build_array(has_sequence_privilege(r.oid,c.oid,'USAGE'),has_sequence_privilege(r.oid,c.oid,'SELECT'),has_sequence_privilege(r.oid,c.oid,'UPDATE'))::text
 FROM roles r CROSS JOIN rel c WHERE c.relkind='S'
 UNION ALL
 SELECT 'routine',r.rolname::text,n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',
 jsonb_build_array(has_function_privilege(r.oid,p.oid,'EXECUTE'))::text
 FROM roles r CROSS JOIN ns n JOIN pg_proc p ON p.pronamespace=n.oid
)
SELECT category,role_name,count(*) AS object_count,
 encode(sha256(convert_to(string_agg(encode(sha256(convert_to(jsonb_build_array(identity,definition)::text,'UTF8')),'hex'),'' ORDER BY identity COLLATE "C",definition COLLATE "C"),'UTF8')),'hex') AS comparison_digest
FROM records GROUP BY category,role_name ORDER BY category,role_name;
COMMIT;
