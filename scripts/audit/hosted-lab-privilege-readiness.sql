-- Hosted financial LAB only. Read-only catalog checks; no customer data.
WITH objects AS (
 SELECT c.oid,c.relkind,c.relrowsecurity
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='mwd_financial_hosted' AND c.relkind IN ('r','p','v','m')
), privileged AS (
 SELECT p.oid,p.proconfig
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname IN ('public','mwd_financial_hosted') AND p.prosecdef
), checks AS (
 SELECT 'private_objects_no_client_grants' AS control,count(*) AS inspected,
 count(*) FILTER (WHERE has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')) AS issues FROM objects
 UNION ALL
 SELECT 'private_tables_rls',count(*),count(*) FILTER (WHERE NOT relrowsecurity) FROM objects WHERE relkind IN ('r','p')
 UNION ALL
 SELECT 'privileged_functions_no_anon_execute',count(*),count(*) FILTER (WHERE has_function_privilege('anon',oid,'EXECUTE')) FROM privileged
 UNION ALL
 SELECT 'privileged_functions_explicit_search_path',count(*),count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM unnest(coalesce(proconfig,array[]::text[])) x WHERE x LIKE 'search_path=%')) FROM privileged
)
SELECT control,inspected,issues,CASE WHEN inspected=0 THEN 'NO_EVIDENCE' WHEN issues>0 THEN 'REVIEW_REQUIRED' ELSE 'PASS' END AS result FROM checks ORDER BY control;
