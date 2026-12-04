-- Disposable rehearsal only. Caller must own a transaction with ON_ERROR_STOP.
-- Execute before joint-session DDL, not as an independent authorization.
DO $guard$
BEGIN
 IF current_database()<>'mwd_joint_session_fixture'
 OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'joint-session-20261130'
 OR current_setting('server_version_num')::int/10000<>17
 THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF;
 IF (WITH expected(signature,digest,auth_exec) AS (VALUES
 ('public.mwd_agent_my_scope_demo()','3c2488f396cca25816e8b76d9dc63836',true),
 ('public.mwd_cancel_payment_request_demo(uuid)','d942758c55108554aab2cfcdad16c126',true),
 ('public.mwd_conversion_reconcile_demo(uuid)','90cb64980034953349412a913968460d',true),
 ('public.mwd_conversion_wallet_demo()','d22313be7853de36e74d6efa749847db',true),
 ('public.mwd_get_payment_request_demo(uuid)','9f8eaf35cd25a27a48e0b52eb13dff19',true),
 ('public.mwd_history_demo()','ffebc25f4a31ce7153b84a8bbbf14796',true),
 ('public.mwd_operation_status_demo(uuid)','49fedde2e382a083535e9d01e6b5ca48',true),
 ('public.mwd_pending_recipient_check_demo(uuid,text)','1b383c86178a689f0c8b11f912540d91',true),
 ('public.mwd_pickup_cancel_demo(uuid)','9c0a386c60cd44a59e9c0a9efc12319d',true),
 ('public.mwd_pickup_create_demo(text,bigint,uuid)','694e2eddb5692a2efe36a3f48f55d731',true),
 ('public.mwd_pickup_my_orders_demo()','b08a4c6c9053b20e20fe944f70d55170',true),
 ('public.mwd_quote_international_demo(text,bigint,text)','10ca7a495ebbb3fe54c44f1c9b7f0b88',true),
 ('public.mwd_world_countries_demo()','9bd1d9b0b5ff5a3ba094346dc1d26049',true),
 ('mwd_pickup_private.has_live_reservation_session_v1()','444c0074c04712edb97ae03cefafeb02',false)
 ) SELECT count(*) FROM expected e JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
 WHERE CASE WHEN p.prokind='f' THEN md5(pg_get_functiondef(p.oid)) END=e.digest
 AND pg_get_userbyid(p.proowner)='postgres'
 AND p.prosecdef AND p.proconfig=ARRAY['search_path=""']::text[]
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 AND has_function_privilege('authenticated',p.oid,'EXECUTE')=e.auth_exec)<>14
 THEN RAISE EXCEPTION 'SESSION_INSTALL_BASELINE_MISMATCH'; END IF;
END $guard$;
