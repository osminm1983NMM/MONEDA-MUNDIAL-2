-- Catalog-only preflight for direct-table live-session candidate; no user rows.
-- Must return true before an authorized promotion; not itself deployment permission.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='10s';
SET LOCAL lock_timeout='2s';
WITH expected(table_name,policy_name,cmd,qual,with_check) AS (VALUES
 ('mwd_wallets','mwd_wallets_read_own','SELECT','(( SELECT auth.uid() AS uid) = user_id)',NULL),
 ('mwd_operations','mwd_operations_read_participant','SELECT','((( SELECT auth.uid() AS uid) = source_user_id) OR (( SELECT auth.uid() AS uid) = destination_user_id))',NULL),
 ('mwd_admin_roles','mwd_admin_roles_read_own','SELECT','(( SELECT auth.uid() AS uid) = user_id)',NULL),
 ('mwd_merchants','mwd_merchants_select_own','SELECT','(( SELECT auth.uid() AS uid) = owner_user_id)',NULL),
 ('mwd_merchants','mwd_merchants_insert_own','INSERT',NULL,'(( SELECT auth.uid() AS uid) = owner_user_id)'),
 ('mwd_merchants','mwd_merchants_update_own','UPDATE','(( SELECT auth.uid() AS uid) = owner_user_id)','(( SELECT auth.uid() AS uid) = owner_user_id)'),
 ('mwd_payment_requests','mwd_payment_requests_select_merchant','SELECT','(( SELECT auth.uid() AS uid) = merchant_user_id)',NULL),
 ('mwd_payment_requests','mwd_payment_requests_insert_merchant','INSERT',NULL,'((( SELECT auth.uid() AS uid) = merchant_user_id) AND (status = ''pending''::text))')
), names(name,can_insert) AS (VALUES
 ('mwd_wallets',false),('mwd_operations',false),('mwd_admin_roles',false),('mwd_merchants',true),('mwd_payment_requests',true)
), policies AS (
 SELECT p.* FROM pg_policies p JOIN names n ON p.tablename=n.name WHERE p.schemaname='public'
), checks AS (
 SELECT e.table_name,e.policy_name,coalesce(p.policyname IS NOT NULL AND p.cmd=e.cmd
 AND p.roles=ARRAY['authenticated']::name[] AND p.permissive='PERMISSIVE'
 AND p.qual IS NOT DISTINCT FROM e.qual AND p.with_check IS NOT DISTINCT FROM e.with_check,false) AS matches
 FROM expected e LEFT JOIN policies p ON p.tablename=e.table_name AND p.policyname=e.policy_name
), tables AS (
 SELECT n.name,coalesce(c.relkind='r' AND c.relrowsecurity
 AND NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 AND NOT has_any_column_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
 AND has_table_privilege('authenticated',c.oid,'SELECT')
 AND has_table_privilege('authenticated',c.oid,'INSERT')=n.can_insert
 AND has_any_column_privilege('authenticated',c.oid,'INSERT')=n.can_insert
 AND NOT has_table_privilege('authenticated',c.oid,'UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 AND NOT has_any_column_privilege('authenticated',c.oid,'REFERENCES')
 AND (CASE WHEN n.name='mwd_merchants' THEN
   (SELECT array_agg(a.attname::text ORDER BY a.attname::text) FROM pg_attribute a
    WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
    AND has_column_privilege('authenticated',c.oid,a.attnum,'UPDATE'))=ARRAY['business_name','country_code']::text[]
 ELSE NOT has_any_column_privilege('authenticated',c.oid,'UPDATE') END),false) AS matches
 FROM names n LEFT JOIN pg_class c ON c.oid=to_regclass(format('public.%I',n.name))
), helper AS (
 SELECT coalesce(CASE WHEN p.prokind='f' THEN md5(pg_get_functiondef(p.oid)) END='444c0074c04712edb97ae03cefafeb02'
 AND p.prosecdef AND p.provolatile='s' AND p.prorettype='boolean'::regtype
 AND p.proconfig=ARRAY['search_path=""']::text[] AND pg_get_userbyid(p.proowner)='postgres'
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE')
 AND NOT has_schema_privilege('anon',p.pronamespace,'USAGE')
 AND NOT has_schema_privilege('authenticated',p.pronamespace,'USAGE'),false) AS matches
 FROM (SELECT to_regprocedure('mwd_pickup_private.has_live_reservation_session_v1()') AS oid) e LEFT JOIN pg_proc p ON p.oid=e.oid
)
SELECT jsonb_build_object(
 'policy_count',(SELECT count(*) FROM policies),
 'policies_matched',(SELECT count(*) FROM checks WHERE matches),
 'tables_matched',(SELECT count(*) FROM tables WHERE matches),
 'original_helper_matched',(SELECT matches FROM helper),
 'new_helper_absent',to_regprocedure('mwd_pickup_private.direct_live_session_v1()') IS NULL,
 'policy_mismatches',(SELECT coalesce(jsonb_agg(table_name||'.'||policy_name),'[]'::jsonb) FROM checks WHERE NOT matches),
 'table_mismatches',(SELECT coalesce(jsonb_agg(name),'[]'::jsonb) FROM tables WHERE NOT matches),
 'catalog_gate_pass',(SELECT count(*)=8 FROM policies)
 AND (SELECT count(*)=8 AND bool_and(matches) FROM checks)
 AND (SELECT count(*)=5 AND bool_and(matches) FROM tables)
 AND (SELECT matches FROM helper)
 AND to_regprocedure('mwd_pickup_private.direct_live_session_v1()') IS NULL);
COMMIT;
