BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path = pg_catalog;
-- DEMO source/restore comparison; keep output private. No user records or secrets returned.
-- This does not certify successful authentication or restoration.
WITH checks AS (
 SELECT 'auth_users' AS control,count(*) AS inspected,0::bigint AS issues FROM auth.users
 UNION ALL SELECT 'auth_identities',count(*),count(*) FILTER (WHERE u.id IS NULL)
 FROM auth.identities i LEFT JOIN auth.users u ON u.id=i.user_id
 UNION ALL SELECT 'wallet_owner_links',count(*),count(*) FILTER (WHERE u.id IS NULL)
 FROM public.mwd_wallets w LEFT JOIN auth.users u ON u.id=w.user_id
 UNION ALL SELECT 'profile_owner_links',count(*),count(*) FILTER (WHERE u.id IS NULL)
 FROM public.mwd_profiles p LEFT JOIN auth.users u ON u.id=p.user_id
 UNION ALL SELECT 'storage_objects',count(*),0::bigint FROM storage.objects
), integrity_rows AS (
 -- Private equality fingerprints: never include passwords, tokens or identity_data.
 SELECT 'auth_users' AS control,jsonb_build_array(id)::text AS payload FROM auth.users
 UNION ALL SELECT 'auth_identities',jsonb_build_array(id,user_id,provider)::text FROM auth.identities
 UNION ALL SELECT 'wallet_owner_links',jsonb_build_array(user_id)::text FROM public.mwd_wallets
 UNION ALL SELECT 'profile_owner_links',jsonb_build_array(user_id)::text FROM public.mwd_profiles
 UNION ALL SELECT 'storage_objects',jsonb_build_array(id,bucket_id,name)::text FROM storage.objects
), integrity_digests AS (
 SELECT control,encode(sha256(convert_to(string_agg(encode(sha256(convert_to(payload,'UTF8')),'hex'),'' ORDER BY encode(sha256(convert_to(payload,'UTF8')),'hex') COLLATE "C"),'UTF8')),'hex') AS digest
 FROM integrity_rows GROUP BY control
), ns AS (
 SELECT oid,nspname FROM pg_namespace WHERE nspname='public' OR left(nspname,4)='mwd_'
), records AS (
 SELECT 'view' AS kind,n.nspname||'.'||c.relname AS identity,pg_get_viewdef(c.oid,false) AS definition
 FROM ns n JOIN pg_class c ON c.relnamespace=n.oid WHERE c.relkind IN ('v','m')
 UNION ALL SELECT 'trigger',n.nspname||'.'||c.relname||'.'||t.tgname,concat_ws('|',t.tgenabled,pg_get_triggerdef(t.oid,false))
 FROM ns n JOIN pg_class c ON c.relnamespace=n.oid JOIN pg_trigger t ON t.tgrelid=c.oid WHERE NOT t.tgisinternal
 UNION ALL SELECT 'sequence',n.nspname||'.'||c.relname,concat_ws('|',format_type(s.seqtypid,NULL),s.seqstart,s.seqincrement,s.seqmax,s.seqmin,s.seqcache,s.seqcycle)
 FROM ns n JOIN pg_class c ON c.relnamespace=n.oid JOIN pg_sequence s ON s.seqrelid=c.oid
 UNION ALL SELECT 'relation_acl',n.nspname||'.'||c.relname,concat_ws('|',pg_get_userbyid(c.relowner),(SELECT string_agg(x::text,',' ORDER BY x::text) FROM unnest(coalesce(c.relacl,acldefault(CASE WHEN c.relkind='S' THEN 's'::"char" ELSE 'r'::"char" END,c.relowner))) x))
 FROM ns n JOIN pg_class c ON c.relnamespace=n.oid WHERE c.relkind IN ('r','p','v','m','S')
 UNION ALL SELECT 'routine_acl',n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',concat_ws('|',pg_get_userbyid(p.proowner),(SELECT string_agg(x::text,',' ORDER BY x::text) FROM unnest(coalesce(p.proacl,acldefault('f',p.proowner))) x))
 FROM ns n JOIN pg_proc p ON p.pronamespace=n.oid
 UNION ALL SELECT 'schema_acl',n.nspname,concat_ws('|',pg_get_userbyid(p.nspowner),(SELECT string_agg(x::text,',' ORDER BY x::text) FROM unnest(coalesce(p.nspacl,acldefault('n',p.nspowner))) x))
 FROM ns n JOIN pg_namespace p ON p.oid=n.oid
 UNION ALL SELECT 'extension',e.extname,concat_ws('|',e.extversion,n.nspname) FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace
)
SELECT 'integrity' AS category,c.control AS item,c.inspected AS object_count,c.issues,coalesce(d.digest,encode(sha256(convert_to('','UTF8')),'hex')) AS comparison_digest FROM checks c LEFT JOIN integrity_digests d USING (control)
UNION ALL SELECT 'metadata',kind,count(*),NULL::bigint,encode(sha256(convert_to(string_agg(encode(sha256(convert_to(jsonb_build_array(identity,definition)::text,'UTF8')),'hex'),'' ORDER BY identity COLLATE "C",definition COLLATE "C"),'UTF8')),'hex') FROM records GROUP BY kind
ORDER BY category,item;
COMMIT;
