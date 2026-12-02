BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog;
-- Read-only structural comparison, not a backup. Run on source and isolated restored database.
-- No data rows, user identities, credentials or function bodies returned.
-- Relation options (including view security_invoker) and explicit column ACLs are fingerprinted.
-- Recapture both snapshots with this revision; older digests are not comparable.
WITH ns AS (
 SELECT oid,nspname FROM pg_catalog.pg_namespace
 WHERE nspname='public' OR left(nspname,4)='mwd_'
), records AS (
 SELECT n.nspname, 'relation' AS kind, c.relname AS identity,
        jsonb_build_array(c.relkind,c.relrowsecurity,c.relforcerowsecurity,
          ARRAY(SELECT opt FROM unnest(c.reloptions) AS opt ORDER BY opt COLLATE "C"))::text AS definition
 FROM ns n JOIN pg_catalog.pg_class c ON c.relnamespace=n.oid
 WHERE c.relkind IN ('r','p','v','m','S')
 UNION ALL
 SELECT n.nspname,'column',c.relname||'.'||a.attname,
        jsonb_build_array(a.attnum,pg_catalog.format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attidentity,a.attgenerated,pg_catalog.pg_get_expr(d.adbin,d.adrelid),
          ARRAY(SELECT acl::text FROM unnest(a.attacl) AS acl ORDER BY acl::text COLLATE "C"))::text
 FROM ns n JOIN pg_catalog.pg_class c ON c.relnamespace=n.oid
 JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
 LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
 WHERE c.relkind IN ('r','p','v','m')
 UNION ALL
 SELECT n.nspname,'constraint',c.relname||'.'||k.conname,pg_catalog.pg_get_constraintdef(k.oid)
 FROM ns n JOIN pg_catalog.pg_class c ON c.relnamespace=n.oid JOIN pg_catalog.pg_constraint k ON k.conrelid=c.oid
 UNION ALL
 SELECT n.nspname,'index',i.relname,pg_catalog.pg_get_indexdef(i.oid)
 FROM ns n JOIN pg_catalog.pg_class i ON i.relnamespace=n.oid WHERE i.relkind IN ('i','I')
 UNION ALL
 SELECT n.nspname,'routine',p.proname||'('||pg_catalog.pg_get_function_identity_arguments(p.oid)||')',
        pg_catalog.pg_get_functiondef(p.oid)
 FROM ns n JOIN pg_catalog.pg_proc p ON p.pronamespace=n.oid WHERE p.prokind IN ('f','p','w')
 UNION ALL
 SELECT n.nspname,'policy',c.relname||'.'||p.polname,
        concat_ws('|',p.polcmd,p.polpermissive,
          (SELECT string_agg(CASE WHEN role_oid=0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(role_oid) END,',' ORDER BY CASE WHEN role_oid=0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(role_oid) END) FROM unnest(p.polroles) AS role_oid),
          coalesce(pg_catalog.pg_get_expr(p.polqual,p.polrelid),''),
          coalesce(pg_catalog.pg_get_expr(p.polwithcheck,p.polrelid),''))
 FROM ns n JOIN pg_catalog.pg_class c ON c.relnamespace=n.oid JOIN pg_catalog.pg_policy p ON p.polrelid=c.oid
)
SELECT nspname AS schema_name,kind,count(*) AS object_count,
 md5(string_agg(md5(jsonb_build_array(identity,definition)::text),'' ORDER BY identity,definition)) AS comparison_digest
FROM records GROUP BY nspname,kind ORDER BY nspname,kind;
COMMIT;
