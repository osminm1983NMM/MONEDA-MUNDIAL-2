-- Differential catalog audit only; no deployment or recovery certification.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='10s';
SET LOCAL lock_timeout='2s';
WITH expected(module,signature,fingerprint,volatility,definer,auth_exec) AS (VALUES
 ('session','public.mwd_cancel_payment_request_demo(uuid)','d942758c55108554aab2cfcdad16c126','v',true,true),
 ('session','public.mwd_conversion_reconcile_demo(uuid)','90cb64980034953349412a913968460d','v',true,true),
 ('session','public.mwd_conversion_wallet_demo()','d22313be7853de36e74d6efa749847db','v',true,true),
 ('session','public.mwd_operation_status_demo(uuid)','49fedde2e382a083535e9d01e6b5ca48','v',true,true),
 ('session','public.mwd_pending_recipient_check_demo(uuid,text)','1b383c86178a689f0c8b11f912540d91','v',true,true),
 ('session','public.mwd_pickup_cancel_demo(uuid)','9c0a386c60cd44a59e9c0a9efc12319d','v',true,true),
 ('session','public.mwd_pickup_create_demo(text,bigint,uuid)','694e2eddb5692a2efe36a3f48f55d731','v',true,true),
 ('session','public.mwd_pickup_my_orders_demo()','b08a4c6c9053b20e20fe944f70d55170','s',true,true),
 ('session','public.mwd_agent_my_scope_demo()','3c2488f396cca25816e8b76d9dc63836','s',true,true),
 ('session','public.mwd_get_payment_request_demo(uuid)','9f8eaf35cd25a27a48e0b52eb13dff19','v',true,true),
 ('session','public.mwd_history_demo()','ffebc25f4a31ce7153b84a8bbbf14796','s',true,true),
 ('session','public.mwd_quote_international_demo(text,bigint,text)','10ca7a495ebbb3fe54c44f1c9b7f0b88','s',true,true),
 ('session','public.mwd_world_countries_demo()','9bd1d9b0b5ff5a3ba094346dc1d26049','s',true,true),
 ('pickup','public.mwd_owner_cancel_pickup_code_demo(uuid)','a89aaa34a9a065916d832e65742b4e1e','v',true,true),
 ('pickup','public.mwd_owner_issue_pickup_code_demo(uuid,uuid)','2eae584233bef0197ccf98d417c73407','v',true,true),
 ('pickup','public.mwd_owner_mock_beneficiary_check_demo(uuid,uuid)','12b8cb28817e784408ecd4cc2f4d7d50','v',true,true),
 ('pickup','public.mwd_owner_try_pickup_code_demo(uuid,text,uuid)','9c6b85f84dae7b7d9a8f5e507df1e7a2','v',true,true),
 ('conversion','public.mwd_conversion_confirm_demo(uuid)','e366f92dbf9487037fb40dba122f44ec','v',true,true),
 ('helper','mwd_remittance_demo_private.assert_owner()','424cb87d668a9c4f346b435997c92431','v',true,false),
 ('helper','mwd_pickup_private.has_live_reservation_session_v1()','444c0074c04712edb97ae03cefafeb02','s',true,false),
 ('helper','mwd_swap_private.ensure_demo_balances(uuid)','3ffe36ccebb68e4bd87cbe4eb5d17366','v',false,false)

), recognized(signature,observed_md5,classification) AS (VALUES
 ('public.mwd_conversion_reconcile_demo(uuid)','c5706832f1605337734349f5b109938f','recognized_equivalent'),
 ('public.mwd_conversion_wallet_demo()','677459817bb8ba5386532be9a9c25878','recognized_equivalent'),
 ('public.mwd_agent_my_scope_demo()','bcd6253b056fff31c18b93ae6f57c2d5','recognized_equivalent'),
 ('public.mwd_operation_status_demo(uuid)','fd5eb609aa52c5f42184efcb79b58b07','recognized_equivalent'),
 ('public.mwd_pending_recipient_check_demo(uuid,text)','12afee4156524b6d9a83753f9cbbe5dc','recognized_equivalent'),
 ('public.mwd_pickup_cancel_demo(uuid)','11addc85b40170dbb8a2a62a272ef747','recognized_equivalent'),
 ('public.mwd_pickup_create_demo(text,bigint,uuid)','b649918222ed28ed9e6ffb96f8d780b2','recognized_equivalent'),
 ('public.mwd_pickup_my_orders_demo()','1958ad6ebc4a181458f8f66a65a9a4fc','recognized_equivalent'),
 ('public.mwd_cancel_payment_request_demo(uuid)','820c445f167fd01bd515d3bd514d8862','reviewed_sqlstate_difference'),
 ('public.mwd_get_payment_request_demo(uuid)','587a2fac2325c34f250fe1364b2a7150','reviewed_sqlstate_difference')
), actual AS (
 SELECT e.module,e.signature,e.fingerprint,r.observed_md5,r.classification,
 CASE WHEN p.prokind='f' THEN md5(pg_get_functiondef(p.oid)) END AS actual_md5,
 coalesce(p.prokind='f' AND p.provolatile::text=e.volatility AND p.prosecdef=e.definer
 AND p.proconfig=ARRAY['search_path=""']::text[]
 AND pg_get_userbyid(p.proowner)='postgres'
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 AND has_function_privilege('authenticated',p.oid,'EXECUTE')=e.auth_exec,false) AS metadata_matches
 FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
 LEFT JOIN recognized r USING(signature)
), classified AS (
 SELECT module,signature,CASE
 WHEN actual_md5 IS NULL THEN 'missing_or_wrong_kind'
 WHEN NOT metadata_matches THEN 'metadata_mismatch'
 WHEN actual_md5=observed_md5 THEN classification
 WHEN actual_md5=fingerprint THEN 'historical_baseline'
 ELSE 'unreviewed_definition' END AS state
 FROM actual
), names(module,schema_name,table_name) AS (VALUES
 ('pickup','mwd_remittance_demo_private','orders'),
 ('pickup','mwd_remittance_demo_private','payout_assignments'),
 ('pickup','mwd_remittance_demo_private','pickup_code_samples'),
 ('pickup','mwd_remittance_demo_private','pickup_code_events'),
 ('pickup','mwd_remittance_demo_private','pickup_code_attempts'),
 ('conversion','mwd_swap_private','demo_quotes'),
 ('conversion','mwd_swap_private','demo_conversions'),
 ('conversion','mwd_swap_private','demo_pool'),
 ('conversion','mwd_swap_private','demo_balances'),
 ('conversion','mwd_swap_private','demo_journal')
), relations AS (
 SELECT n.module,n.schema_name||'.'||n.table_name AS signature,
 coalesce(c.relkind IN ('r','p')
 AND NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 AND NOT has_any_column_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
 AND NOT has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 AND NOT has_any_column_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,REFERENCES'),false) AS matches
 FROM names n LEFT JOIN pg_class c ON c.oid=to_regclass(format('%I.%I',n.schema_name,n.table_name))

)
SELECT jsonb_build_object(
 'functions_expected',21,
 'functions',(SELECT jsonb_agg(jsonb_build_object('module',module,'signature',signature,'state',state) ORDER BY module,signature) FROM classified),
 'private_tables_expected',10,
 'private_tables_matched',(SELECT count(*) FROM relations WHERE matches),
 'table_mismatches',(SELECT coalesce(jsonb_agg(signature ORDER BY signature),'[]'::jsonb) FROM relations WHERE NOT matches),
 'all_catalog_entries_recognized', (SELECT count(*)=21 AND bool_and(state IN ('historical_baseline','recognized_equivalent','reviewed_sqlstate_difference')) FROM classified)
 AND (SELECT count(*)=10 AND bool_and(matches) FROM relations),
 'candidate_equivalence_complete',(SELECT count(*)=21 AND bool_and(state='recognized_equivalent') FROM classified),
 'deployment_authorized',false,
 'recovery_verified',false,
 'commercial_settlement_covered',false);
COMMIT;
