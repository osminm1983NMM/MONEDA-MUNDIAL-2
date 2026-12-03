-- DEMO only. Baseline observed 2026-12-03; review expectations if legitimate use changes.
-- Aggregate metadata only. No passwords, hashes, tokens, identity details, or secret values.
-- Eight controls approved in read-only hosted query on 2026-12-03.
-- This is not a complete permission comparison or functional Auth/Storage recovery test.
-- Membership graph is conservative: all edges, regardless of inherit/set options.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
WITH RECURSIVE inherited AS (
 SELECT oid AS member,oid AS roleid FROM pg_roles WHERE rolname IN ('anon','authenticated')
 UNION
 SELECT i.member,m.roleid FROM inherited i JOIN pg_auth_members m ON m.member=i.roleid
), checks AS (
 SELECT 'api_roles_present' AS control,count(*) AS observed,4::bigint AS expected FROM pg_roles WHERE rolname IN ('anon','authenticated','authenticator','service_role')
 UNION ALL SELECT 'orphan_identities',count(*),0 FROM auth.identities i LEFT JOIN auth.users u ON u.id=i.user_id WHERE u.id IS NULL
 UNION ALL SELECT 'orphan_sessions',count(*),0 FROM auth.sessions s LEFT JOIN auth.users u ON u.id=s.user_id WHERE u.id IS NULL
 UNION ALL SELECT 'users_without_password_hash',count(*),0 FROM auth.users WHERE encrypted_password IS NULL OR encrypted_password=''
 UNION ALL SELECT 'storage_objects',count(*),0 FROM storage.objects
 UNION ALL SELECT 'storage_buckets',count(*),0 FROM storage.buckets
 UNION ALL SELECT 'api_superuser_roles',count(*),0 FROM pg_roles WHERE rolname IN ('anon','authenticated','authenticator','service_role') AND rolsuper
 UNION ALL SELECT 'client_privileged_role_paths',count(*),0 FROM inherited i JOIN pg_roles p ON p.oid=i.roleid WHERE p.rolsuper OR p.rolbypassrls OR p.rolcreaterole OR p.rolcreatedb OR p.rolreplication
)
SELECT control,observed,expected,observed=expected AS matches FROM checks ORDER BY control;
COMMIT;
