-- Hosted financial LAB: synthetic identity isolation/revocation test.
-- SQL role + simulated claims, not signed HTTP tokens. Never run against production.
-- All inserted rows are rolled back inside the exception subtransaction.
DO $test$
DECLARE a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); sa uuid:=gen_random_uuid(); sb uuid:=gen_random_uuid(); oa uuid:=gen_random_uuid(); ob uuid:=gen_random_uuid(); claims jsonb; v jsonb; passed integer:=0;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM mwd_financial_hosted.environment_guard WHERE environment='sandbox' AND NOT live_funds_enabled AND NOT provider_dispatch_enabled) THEN RAISE EXCEPTION 'not isolated sandbox'; END IF;
 BEGIN
 INSERT INTO auth.users(id,aud,role,is_anonymous,created_at,updated_at) VALUES(a,'authenticated','authenticated',false,now(),now()),(b,'authenticated','authenticated',false,now(),now());
 INSERT INTO auth.sessions(id,user_id,created_at,updated_at,not_after) VALUES(sa,a,now(),now(),now()+interval '1 hour'),(sb,b,now(),now(),now()+interval '1 hour');
 INSERT INTO mwd_financial_hosted.status_bindings(user_id,active) VALUES(a,true),(b,true);
 PERFORM mwd_financial_hosted.hosted_register_synthetic_order(oa,a,1000,100,25000);
 PERFORM mwd_financial_hosted.hosted_register_synthetic_order(ob,b,2000,200,50000);
 INSERT INTO mwd_financial_hosted.wallet_snapshot(user_id,exported_at,source_manifest_sha256,source_event_count,portfolio) VALUES
 (a,now(),repeat('a',64),0,'{"mode":"sandbox","assets":[],"pendingRedemptionUsdMinor":"0","conversions":[]}'::jsonb),
 (b,now(),repeat('b',64),0,'{"mode":"sandbox","assets":[],"pendingRedemptionUsdMinor":"0","conversions":[]}'::jsonb);
 EXECUTE 'SET LOCAL ROLE authenticated';
 PERFORM set_config('request.jwt.claim.sub','',true);
 PERFORM set_config('request.jwt.claim.role','',true);
 claims:=jsonb_build_object('sub',a::text,'role','authenticated','is_anonymous',false,'session_id',sa::text);
 PERFORM set_config('request.jwt.claims',claims::text,true);
 IF NOT mwd_financial_hosted.has_live_session() OR public.mwd_lab_session_identity()->>'actor' IS DISTINCT FROM a::text THEN RAISE EXCEPTION 'A valid identity denied'; END IF; passed:=passed+1;
 IF public.mwd_lab_read_status(oa)->>'orderId' IS DISTINCT FROM oa::text OR public.mwd_lab_read_wallet_snapshot() IS NULL THEN RAISE EXCEPTION 'A own data denied'; END IF; passed:=passed+1;
 IF public.mwd_lab_read_status(ob) IS NOT NULL OR EXISTS(SELECT 1 FROM mwd_financial_hosted.wallet_snapshot WHERE user_id=b) THEN RAISE EXCEPTION 'A sees B'; END IF; passed:=passed+1;
 PERFORM set_config('request.jwt.claims',(claims||jsonb_build_object('sub',b::text,'session_id',sb::text))::text,true);
 IF public.mwd_lab_session_identity()->>'actor' IS DISTINCT FROM b::text OR public.mwd_lab_read_status(ob)->>'orderId' IS DISTINCT FROM ob::text OR public.mwd_lab_read_wallet_snapshot() IS NULL THEN RAISE EXCEPTION 'B own access denied'; END IF; passed:=passed+1;
 IF public.mwd_lab_read_status(oa) IS NOT NULL OR EXISTS(SELECT 1 FROM mwd_financial_hosted.wallet_snapshot WHERE user_id=a) THEN RAISE EXCEPTION 'B sees A'; END IF; passed:=passed+1;
 PERFORM set_config('request.jwt.claims',(claims||jsonb_build_object('session_id',sb::text))::text,true);
 IF mwd_financial_hosted.has_live_session() IS DISTINCT FROM false OR public.mwd_lab_read_status(oa) IS NOT NULL THEN RAISE EXCEPTION 'foreign session accepted'; END IF; passed:=passed+1;
 EXECUTE 'RESET ROLE';
 UPDATE auth.sessions SET not_after=now()-interval '1 second' WHERE id=sa;
 EXECUTE 'SET LOCAL ROLE authenticated';
 PERFORM set_config('request.jwt.claims',claims::text,true);
 IF mwd_financial_hosted.has_live_session() IS DISTINCT FROM false OR public.mwd_lab_session_identity() IS NOT NULL OR public.mwd_lab_read_status(oa) IS NOT NULL OR public.mwd_lab_read_wallet_snapshot() IS NOT NULL THEN RAISE EXCEPTION 'expired session accepted'; END IF; passed:=passed+1;
 EXECUTE 'RESET ROLE';
 UPDATE auth.sessions SET not_after=now()+interval '1 hour' WHERE id=sa;
 UPDATE mwd_financial_hosted.status_bindings SET active=false WHERE user_id=a;
 EXECUTE 'SET LOCAL ROLE authenticated';
 IF mwd_financial_hosted.has_live_session() IS DISTINCT FROM true OR public.mwd_lab_session_identity() IS NOT NULL OR public.mwd_lab_read_status(oa) IS NOT NULL OR public.mwd_lab_read_wallet_snapshot() IS NOT NULL THEN RAISE EXCEPTION 'inactive binding accepted'; END IF; passed:=passed+1;
 EXECUTE 'RESET ROLE';
 UPDATE mwd_financial_hosted.status_bindings SET active=true WHERE user_id=a;
 DELETE FROM auth.sessions WHERE id=sa AND user_id=a;
 EXECUTE 'SET LOCAL ROLE authenticated';
 IF mwd_financial_hosted.has_live_session() IS DISTINCT FROM false OR public.mwd_lab_session_identity() IS NOT NULL OR public.mwd_lab_read_status(oa) IS NOT NULL OR public.mwd_lab_read_wallet_snapshot() IS NOT NULL THEN RAISE EXCEPTION 'revoked session accepted'; END IF; passed:=passed+1;
 EXECUTE 'RESET ROLE';
 RAISE SQLSTATE 'ZX001' USING MESSAGE='intentional fixture rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN
 IF passed<>9 THEN RAISE EXCEPTION 'incomplete fixture'; END IF;
 END;
 IF EXISTS(SELECT 1 FROM auth.users WHERE id IN (a,b)) OR EXISTS(SELECT 1 FROM auth.sessions WHERE id IN (sa,sb)) OR EXISTS(SELECT 1 FROM mwd_financial_hosted.status_bindings WHERE user_id IN (a,b)) OR EXISTS(SELECT 1 FROM mwd_financial_hosted.order_status_projection WHERE order_id IN (oa,ob)) OR EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_orders WHERE id IN (oa::text,ob::text)) OR EXISTS(SELECT 1 FROM mwd_financial_hosted.wallet_snapshot WHERE user_id IN (a,b)) THEN RAISE EXCEPTION 'fixture cleanup failed'; END IF;
 PERFORM set_config('mwd.test_identity_isolation',passed::text,true);
END $test$;
SELECT current_setting('mwd.test_identity_isolation',true) AS cases_passed,'fixture_rollback_verified' AS cleanup;