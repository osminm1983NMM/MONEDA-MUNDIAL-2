-- READ ONLY: DEMO pre-install baseline; no writes or deployment.
-- Exact table/policy/column permission fingerprint, six public relations.
WITH observed AS (
SELECT c.relname, md5(jsonb_build_object('rls',c.relrowsecurity,'forced',c.relforcerowsecurity,'owner',pg_get_userbyid(c.relowner),'policies',COALESCE((SELECT jsonb_agg(jsonb_build_object('name',p.polname,'cmd',p.polcmd,'permissive',p.polpermissive,'roles',ARRAY(SELECT CASE WHEN x=0 THEN 'PUBLIC' ELSE pg_get_userbyid(x)::text END FROM unnest(p.polroles) x ORDER BY 1),'using',pg_get_expr(p.polqual,p.polrelid),'check',pg_get_expr(p.polwithcheck,p.polrelid)) ORDER BY p.polname) FROM pg_policy p WHERE p.polrelid=c.oid),'[]'::jsonb),'table_acl',COALESCE((SELECT jsonb_agg(jsonb_build_array(r.role, v.priv,has_table_privilege(r.role,c.oid,v.priv)) ORDER BY r.role,v.priv) FROM (VALUES ('anon'),('authenticated')) r(role) CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) v(priv)),'[]'::jsonb),'columns',COALESCE((SELECT jsonb_agg(jsonb_build_array(a.attname,r.role,v.priv,has_column_privilege(r.role,c.oid,a.attnum,v.priv)) ORDER BY a.attname,r.role,v.priv) FROM pg_attribute a CROSS JOIN (VALUES ('anon'),('authenticated')) r(role) CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('REFERENCES')) v(priv) WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped),'[]'::jsonb))::text) AS fingerprint, (SELECT count(*) FROM pg_policy p WHERE p.polrelid=c.oid) AS policies FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m') ORDER BY c.relname
), expected(relname,fingerprint,policies) AS (VALUES
('mwd_admin_roles','6982369cb5185f9d2a484329c0bdf7e8',1),
('mwd_merchants','edd66af7ec7f5f383dd19b7c58bc76c0',3),
('mwd_operations','44584d0afe10284abe6950a7434588e9',1),
('mwd_payment_requests','eff1251ecf2a8af6bb982927afa211e3',2),
('mwd_profiles','105455316e34c29ede7f82ab1c792ad9',2),
('mwd_wallets','88b91c50ce9e849f8ee9a73da7090d84',1)
)
SELECT coalesce(e.relname,o.relname) AS relation,
coalesce(e.fingerprint=o.fingerprint AND e.policies=o.policies,false) AS matches
FROM expected e FULL JOIN observed o ON e.relname=o.relname ORDER BY 1;
