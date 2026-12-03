-- DEMO recovery supplemental role metadata inventory. Do not publish digests.
-- Source executed successfully 2026-12-03. Not a complete role backup or proof of equivalent effective access.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path=pg_catalog;
-- Supplemental metadata only; no passwords, role settings, tokens or user data.
-- PostgreSQL 16+; compare privately between compatible environments.
WITH RECURSIVE ns AS (
 SELECT oid,nspowner FROM pg_namespace WHERE nspname='public' OR left(nspname,4)='mwd_'
), roots AS (
 SELECT oid FROM pg_roles WHERE rolname IN ('anon','authenticated','authenticator','service_role')
 UNION SELECT nspowner FROM ns
 UNION SELECT c.relowner FROM pg_class c JOIN ns n ON n.oid=c.relnamespace
 UNION SELECT p.proowner FROM pg_proc p JOIN ns n ON n.oid=p.pronamespace
), relevant AS (
 SELECT oid FROM roots
 UNION SELECT m.roleid FROM relevant r JOIN pg_auth_members m ON m.member=r.oid
), records AS (
 SELECT 'role_attributes' AS category,r.rolname::text AS identity,
 jsonb_build_array(r.rolsuper,r.rolinherit,r.rolcreaterole,r.rolcreatedb,r.rolcanlogin,r.rolreplication,r.rolbypassrls,r.rolconnlimit)::text AS definition
 FROM pg_roles r JOIN relevant x ON x.oid=r.oid
 UNION ALL
 SELECT 'role_memberships',pg_get_userbyid(m.member)||':'||pg_get_userbyid(m.roleid)||':'||pg_get_userbyid(m.grantor),
 jsonb_build_array(m.admin_option,m.inherit_option,m.set_option)::text
 FROM pg_auth_members m JOIN relevant x ON x.oid=m.member
 UNION ALL
 SELECT 'default_acl',pg_get_userbyid(a.defaclrole)||':'||coalesce(n.nspname::text,'GLOBAL')||':'||a.defaclobjtype::text,
 jsonb_build_array(ARRAY(SELECT z::text FROM unnest(a.defaclacl) z ORDER BY z::text COLLATE "C"))::text
 FROM pg_default_acl a LEFT JOIN pg_namespace n ON n.oid=a.defaclnamespace
 WHERE a.defaclnamespace IN (SELECT oid FROM ns) OR (a.defaclnamespace=0 AND a.defaclrole IN (SELECT oid FROM relevant))
), categories AS (
 SELECT unnest(ARRAY['role_attributes','role_memberships','default_acl']) AS category
)
SELECT c.category,count(r.category) AS object_count,
 encode(sha256(convert_to(coalesce(string_agg(encode(sha256(convert_to(jsonb_build_array(r.identity,r.definition)::text,'UTF8')),'hex'),'' ORDER BY r.identity COLLATE "C",r.definition COLLATE "C"),''),'UTF8')),'hex') AS comparison_digest
FROM categories c LEFT JOIN records r ON r.category=c.category GROUP BY c.category ORDER BY c.category;
COMMIT;
