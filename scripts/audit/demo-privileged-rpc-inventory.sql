-- Read-only metadata inventory. No business RPC execution or account records.
SELECT p.proname AS name,
       pg_get_function_identity_arguments(p.oid) AS arguments,
       pg_get_userbyid(p.proowner) AS owner,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anonymous_execute,
       coalesce(array_to_string(p.proconfig,','),'') AS settings,
       md5(pg_get_functiondef(p.oid)) AS definition_fingerprint,
       CASE
         WHEN position('has_live_reservation_session_v1' in p.prosrc)>0 THEN 'direct_session_reference'
         WHEN p.prosrc ~ 'mwd_(partners_private|remittance_demo_private)\.assert_owner\s*\(' THEN 'owner_helper_reference'
         ELSE 'review_session_guard'
       END AS static_classification
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.prokind='f' AND p.prosecdef
  AND has_function_privilege('authenticated',p.oid,'EXECUTE')
ORDER BY 1,2;
