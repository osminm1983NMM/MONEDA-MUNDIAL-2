-- READ ONLY. Run only against the verified DEMO project, never production.
-- Does not install anything. All 25 rows must report matches=true.
WITH expected(signature,expected_md5,volatility) AS (VALUES
('public.mwd_agent_my_scope_demo()','3c2488f396cca25816e8b76d9dc63836','s'),
('public.mwd_cancel_payment_request_demo(uuid)','d942758c55108554aab2cfcdad16c126','v'),
('public.mwd_conversion_reconcile_demo(uuid)','90cb64980034953349412a913968460d','v'),
('public.mwd_conversion_wallet_demo()','d22313be7853de36e74d6efa749847db','v'),
('public.mwd_get_payment_request_demo(uuid)','9f8eaf35cd25a27a48e0b52eb13dff19','v'),
('public.mwd_history_demo()','ffebc25f4a31ce7153b84a8bbbf14796','s'),
('public.mwd_operation_status_demo(uuid)','49fedde2e382a083535e9d01e6b5ca48','v'),
('public.mwd_pending_recipient_check_demo(uuid,text)','1b383c86178a689f0c8b11f912540d91','v'),
('public.mwd_pickup_cancel_demo(uuid)','9c0a386c60cd44a59e9c0a9efc12319d','v'),
('public.mwd_pickup_create_demo(text,bigint,uuid)','694e2eddb5692a2efe36a3f48f55d731','v'),
('public.mwd_pickup_my_orders_demo()','b08a4c6c9053b20e20fe944f70d55170','s'),
('public.mwd_quote_international_demo(text,bigint,text)','10ca7a495ebbb3fe54c44f1c9b7f0b88','s'),
('public.mwd_world_countries_demo()','9bd1d9b0b5ff5a3ba094346dc1d26049','s'),
('mwd_pickup_private.has_live_reservation_session_v1()','444c0074c04712edb97ae03cefafeb02','s')
,
('public.mwd_owner_cancel_pickup_code_demo(uuid)','a89aaa34a9a065916d832e65742b4e1e','v'),
('public.mwd_owner_issue_pickup_code_demo(uuid,uuid)','2eae584233bef0197ccf98d417c73407','v'),
('public.mwd_owner_mock_beneficiary_check_demo(uuid,uuid)','12b8cb28817e784408ecd4cc2f4d7d50','v'),
('public.mwd_owner_try_pickup_code_demo(uuid,text,uuid)','9c6b85f84dae7b7d9a8f5e507df1e7a2','v'),
('public.mwd_owner_agent_access_demo(uuid,uuid,text,text,integer)','280856ac566d6943b9207eb874737d06','v'),
('public.mwd_owner_assign_payout_design_demo(uuid,uuid,uuid,uuid)','806318b859471622b993f4cdd43ce31f','v'),
('public.mwd_owner_partner_set_status_demo(uuid,text)','ee5f1eabe098dccf0de9242c3c685c85','v'),
('public.mwd_pay_merchant_demo(uuid)','ecf82d927d20dfa34e99d66951c1b172','v'),
('public.mwd_transfer_demo(text,bigint,uuid)','a26969555d11f25086eb9574c46546af','v'),
('mwd_partners_private.assert_owner()','13ca3a461f1e4973aa73ca7e60780ee5','v'),
('mwd_remittance_demo_private.assert_owner()','424cb87d668a9c4f346b435997c92431','v')
)
SELECT e.signature,COALESCE(p.prokind='f' AND CASE WHEN p.prokind='f' THEN md5(pg_get_functiondef(p.oid)) END=e.expected_md5 AND p.provolatile::text=e.volatility AND p.prosecdef AND pg_get_userbyid(p.proowner)='postgres' AND p.proconfig=ARRAY['search_path=""'] AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND has_function_privilege('authenticated',p.oid,'EXECUTE')=(e.signature LIKE 'public.%'),false) AS matches
FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature) ORDER BY e.signature;
