-- DEMO ONLY. Read-only release checkpoint; no installation or authorization.
-- Candidate bodies: scripts/proposals/demo-joint-session-ddl.sql (blob 2496305a2b1ac6d66c214b586da9d43e446d0f58).
-- Compare exact function bodies after installation, and known original definitions before it.
-- Fingerprints detect drift; they are not a cryptographic security certification.
-- Any unknown definition, metadata mismatch, or guard change blocks acceptance.
WITH expected(signature,baseline_md5,candidate_body_md5,volatility) AS (VALUES
('public.mwd_agent_my_scope_demo()','3c2488f396cca25816e8b76d9dc63836','37e1e4edb1b5f8de37dcc8acee4d4e76','s'),
('public.mwd_cancel_payment_request_demo(uuid)','d942758c55108554aab2cfcdad16c126','b550772ee5fb936c3cd3f9fa4ecfe454','v'),
('public.mwd_conversion_reconcile_demo(uuid)','90cb64980034953349412a913968460d','876aee5c9533ee55c0b68ba74c4d4307','v'),
('public.mwd_conversion_wallet_demo()','d22313be7853de36e74d6efa749847db','6f05d1e07da4b024d9b2086adf313d39','v'),
('public.mwd_get_payment_request_demo(uuid)','9f8eaf35cd25a27a48e0b52eb13dff19','a0a9b054d26c6c46cf2687e2a200f2ce','v'),
('public.mwd_history_demo()','ffebc25f4a31ce7153b84a8bbbf14796','1494349e8b2c3e6722a37e3d436e8834','s'),
('public.mwd_operation_status_demo(uuid)','49fedde2e382a083535e9d01e6b5ca48','e55b7cf2ec2bf563994da0571d83c681','v'),
('public.mwd_pending_recipient_check_demo(uuid,text)','1b383c86178a689f0c8b11f912540d91','3a8737ad4983bccd35d2ab8e2596eca3','v'),
('public.mwd_pickup_cancel_demo(uuid)','9c0a386c60cd44a59e9c0a9efc12319d','12d69dfb35da548287c46714aa90bd39','v'),
('public.mwd_pickup_create_demo(text,bigint,uuid)','694e2eddb5692a2efe36a3f48f55d731','5f5ed181bbfdd1f17e5023a827d2b0d7','v'),
('public.mwd_pickup_my_orders_demo()','b08a4c6c9053b20e20fe944f70d55170','931b0977443074df4daea9b0ed8c4a10','s'),
('public.mwd_quote_international_demo(text,bigint,text)','10ca7a495ebbb3fe54c44f1c9b7f0b88','d616c3d34b0a933fe5558d9b73436629','s'),
('public.mwd_world_countries_demo()','9bd1d9b0b5ff5a3ba094346dc1d26049','66176bb0ca1eb0cc2363a5cc31c04c65','s')
), inventory AS (
 SELECT e.signature,CASE
 WHEN p.oid IS NULL THEN 'MISSING'
 WHEN NOT COALESCE(p.prokind='f' AND p.prosecdef AND p.provolatile::text=e.volatility
 AND pg_get_userbyid(p.proowner)='postgres' AND p.proconfig=ARRAY['search_path=""']
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 AND has_function_privilege('authenticated',p.oid,'EXECUTE')
 AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE')
 AND p.prorettype='jsonb'::regtype,false) THEN 'METADATA_MISMATCH'
 WHEN md5(p.prosrc)=e.candidate_body_md5 AND l.lanname='plpgsql' THEN 'CANDIDATE_MATCH'
 WHEN md5(pg_get_functiondef(p.oid))=e.baseline_md5 THEN 'BASELINE_MATCH'
 ELSE 'UNKNOWN_DEFINITION' END AS state
 FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
 LEFT JOIN pg_language l ON l.oid=p.prolang
), guard AS (
 SELECT COALESCE(p.prokind='f' AND md5(pg_get_functiondef(p.oid))='444c0074c04712edb97ae03cefafeb02'
 AND p.prosecdef AND p.provolatile='s' AND pg_get_userbyid(p.proowner)='postgres'
 AND p.proconfig=ARRAY['search_path=""']
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE'),false) AS matches
 FROM (SELECT 1) x LEFT JOIN pg_proc p ON p.oid=to_regprocedure('mwd_pickup_private.has_live_reservation_session_v1()')
)
SELECT signature,state,(SELECT matches FROM guard) AS shared_guard_matches FROM inventory ORDER BY signature;
-- Accept before installation only with 13 BASELINE_MATCH and all guard checks true.
-- Accept after installation only with 13 CANDIDATE_MATCH and all guard checks true.
-- Functional session tests, backup, and authorization remain separate requirements.
