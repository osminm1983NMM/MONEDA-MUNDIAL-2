-- READ ONLY. Never deploys, changes roles, invokes RPCs or reads user records.
-- Exact baseline and candidate fingerprint classification; not a backup or
-- permission to deploy. All seven definitions and ACLs must match.
WITH expected(signature,baseline_md5,candidate_md5,acl,volatility) AS (
 VALUES
 ('public.mwd_conversion_reconcile_demo(uuid)','90cb64980034953349412a913968460d','556e937d46fa296a6829b888298c6664','{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}','v'),
 ('public.mwd_conversion_wallet_demo()','d22313be7853de36e74d6efa749847db','5226c710fb31fd3719fc0973c5fc2be5','{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}','v'),
 ('public.mwd_operation_status_demo(uuid)','49fedde2e382a083535e9d01e6b5ca48','3fb0aa3d5d720a05debf3e9a4cb065ca','{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}','v'),
 ('public.mwd_pending_recipient_check_demo(uuid,text)','1b383c86178a689f0c8b11f912540d91','4e3a396fc38c87650414cd532a7c7190','{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}','v'),
 ('public.mwd_conversion_confirm_demo(uuid)','e366f92dbf9487037fb40dba122f44ec','e16b76a8d6ca8e6dcaa118f57f4c2c3d','{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}','v'),
 ('public.mwd_conversion_quote_demo(text,bigint,uuid)','d0461f34333daa4760db17b57b9ecf8e','d0461f34333daa4760db17b57b9ecf8e','{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}','v'),
 ('mwd_pickup_private.has_live_reservation_session_v1()','444c0074c04712edb97ae03cefafeb02','444c0074c04712edb97ae03cefafeb02','{postgres=X/postgres}','s')
), observed AS (
 SELECT e.*,p.oid,md5(pg_get_functiondef(p.oid)) AS digest,
 p.proacl::text AS actual_acl,p.provolatile::text AS actual_volatility,
 p.prosecdef AS security_definer,p.proconfig,
 pg_get_userbyid(p.proowner) AS owner
 FROM expected e LEFT JOIN pg_catalog.pg_proc p ON p.oid=to_regprocedure(e.signature)
), classified AS (
 SELECT signature,CASE
 WHEN oid IS NULL OR NOT coalesce(security_definer,false)
 OR owner IS DISTINCT FROM 'postgres'
 OR actual_acl IS DISTINCT FROM acl
 OR actual_volatility IS DISTINCT FROM volatility
 OR proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[]
 THEN 'DRIFT'
 WHEN digest=baseline_md5 AND baseline_md5=candidate_md5 THEN 'DEPENDENCY_OK'
 WHEN digest=baseline_md5 THEN 'BASELINE'
 WHEN digest=candidate_md5 THEN 'CANDIDATE'
 ELSE 'DRIFT' END AS state
 FROM observed
)
SELECT CASE
 WHEN count(*) FILTER(WHERE state='DRIFT')>0 THEN 'STOP_DRIFT'
 WHEN count(*) FILTER(WHERE state='BASELINE')=5 AND count(*) FILTER(WHERE state='DEPENDENCY_OK')=2 THEN 'BASELINE_ONLY'
 WHEN count(*) FILTER(WHERE state='CANDIDATE')=5 AND count(*) FILTER(WHERE state='DEPENDENCY_OK')=2 THEN 'CANDIDATE_ONLY'
 ELSE 'STOP_MIXED_STATE' END AS release_state,
 jsonb_object_agg(signature,state ORDER BY signature) AS functions
FROM classified;
-- BASELINE_ONLY = not installed. CANDIDATE_ONLY = definitions match, not
-- end-to-end acceptance. Any other result blocks installation and rollback.
-- Exact ACL text deliberately fails closed on any difference, including order.
