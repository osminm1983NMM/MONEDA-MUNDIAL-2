-- Read-only inventory of administrative entry points.
-- A textual guard is not proof of control-flow correctness or session revocation.
WITH f AS (
 SELECT p.oid,p.proname,p.prosrc,p.prosecdef,p.proconfig,pg_get_function_identity_arguments(p.oid) AS args
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname LIKE 'mwd_owner_%'
)
SELECT proname,args,
 CASE WHEN NOT has_function_privilege('anon',oid,'EXECUTE') AND prosecdef AND proconfig @> ARRAY['search_path=""']
 AND (prosrc ~* 'mwd_(partners|remittance_demo)_private[.]assert_owner[(][)]' OR (prosrc ~* 'auth[.]uid[(][)]' AND prosrc ~* 'mwd_admin_roles' AND prosrc ~* 'role[[:space:]]*=[[:space:]]*''owner'''))
 THEN 'STATIC_GUARD_PRESENT' ELSE 'REVIEW_REQUIRED' END AS status
FROM f ORDER BY proname,args;
