-- Aggregate-only review of DEMO access controls; no row contents or mutations.
-- Review each exception in context. This is not a full RLS or session test.
WITH relations AS (
 SELECT c.oid,n.nspname,c.relname,c.relrowsecurity
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname IN ('public','mwd_finance_private') AND c.relkind IN ('r','p')
), access_review AS (
 SELECT *,has_any_column_privilege('anon',oid,'SELECT') AS anonymous_read,
 has_any_column_privilege('anon',oid,'INSERT,UPDATE') OR has_table_privilege('anon',oid,'DELETE,TRUNCATE') AS anonymous_write,
 has_any_column_privilege('authenticated',oid,'INSERT,UPDATE') OR has_table_privilege('authenticated',oid,'DELETE,TRUNCATE') AS client_write
 FROM relations
), routines AS (
 SELECT p.oid,n.nspname,p.proconfig
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname IN ('public','mwd_finance_private') AND p.prosecdef
)
SELECT
 (SELECT count(*) FROM relations) AS tables_reviewed,
 (SELECT count(*) FROM relations WHERE NOT relrowsecurity) AS tables_without_rls,
 (SELECT count(*) FROM access_review WHERE anonymous_read OR anonymous_write) AS anonymous_access,
 (SELECT count(*) FROM access_review WHERE client_write AND (nspname='mwd_finance_private' OR relname IN ('mwd_wallets','mwd_operations','mwd_admin_roles'))) AS protected_client_writes,
 (SELECT count(*) FROM routines WHERE has_function_privilege('anon',oid,'EXECUTE')) AS anonymous_definer_execute,
 (SELECT count(*) FROM routines WHERE nspname='mwd_finance_private' AND has_function_privilege('authenticated',oid,'EXECUTE')) AS private_definer_client_execute,
 (SELECT count(*) FROM routines WHERE NOT EXISTS (SELECT 1 FROM unnest(coalesce(proconfig,ARRAY[]::text[])) cfg WHERE cfg LIKE 'search_path=%')) AS definer_missing_search_path,
 (SELECT count(*) FROM routines WHERE nspname='public' AND has_function_privilege('authenticated',oid,'EXECUTE')) AS public_definer_functions_to_review;
-- The final count is an inventory, not an assertion of vulnerability.
-- Ownership policies, column allowlists and session validity require separate review.
