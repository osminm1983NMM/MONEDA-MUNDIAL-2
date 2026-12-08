-- Private DEMO supplemental managed-schema data comparison, review candidate.
-- Run only after explicit authorization, on source and isolated restored cluster.
-- No raw rows, credentials or token values returned; digests remain PRIVATE.
-- Excludes Vault, external Storage files, Auth service config and sequences.
-- Intended for small DEMO only, not a substitute for an archive or functional test.
\set ON_ERROR_STOP on
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path=pg_catalog;
SET LOCAL row_security=off;
SET LOCAL statement_timeout='60s';
SET LOCAL lock_timeout='3s';
SET LOCAL timezone='UTC';
SET LOCAL datestyle='ISO, YMD';
SET LOCAL intervalstyle='iso_8601';
SET LOCAL extra_float_digits=3;
SET LOCAL bytea_output='hex';
DO $guard$
BEGIN
 IF current_setting('server_version_num')::int/10000<>17
 OR to_regclass('auth.users') IS NULL
 OR to_regclass('auth.identities') IS NULL
 OR to_regclass('auth.sessions') IS NULL
 OR to_regclass('storage.buckets') IS NULL
 OR to_regclass('storage.objects') IS NULL
 THEN RAISE EXCEPTION 'MANAGED_SCHEMA_BASELINE_MISSING'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname IN ('auth','storage') AND c.relkind='f')
 THEN RAISE EXCEPTION 'MANAGED_FOREIGN_TABLE_REVIEW_REQUIRED'; END IF;
END $guard$;
-- Generate only SELECT statements from catalog-quoted identifiers.
-- ONLY prevents double counting inherited/partition rows. Include empty parents.
-- A per-table bounded scan fails rather than truncating a larger data set.
SELECT 'SELECT * FROM (' || string_agg(format(
 $query$SELECT %L AS table_name,count(*) AS row_count,
 CASE WHEN count(*)>10000 THEN NULL
 ELSE encode(sha256(convert_to(coalesce(string_agg(row_hash,'' ORDER BY row_hash COLLATE "C"),''),'UTF8')),'hex') END AS comparison_digest
 FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') AS row_hash FROM ONLY %I.%I t LIMIT 10001) fingerprints$query$,
 n.nspname||'.'||c.relname,n.nspname,c.relname),
 E'\nUNION ALL\n' ORDER BY n.nspname COLLATE "C",c.relname COLLATE "C") || ') AS managed_inventory ORDER BY table_name COLLATE "C";' AS generated_query
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname IN ('auth','storage') AND c.relkind IN ('r','p')
\gexec
ROLLBACK;
-- Reject any missing, duplicate, unexpected or NULL-digest row.
-- Compare full inventory and digests from the same independently verified
-- recovery point. Never share outputs. This does not compare external files,
-- managed service functionality, roles, structural equivalence or Vault.
