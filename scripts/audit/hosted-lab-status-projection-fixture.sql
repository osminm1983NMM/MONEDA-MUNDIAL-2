-- LAB only: test the deployed ledger-to-client status projection.
-- Synthetic identities and orders are rolled back; no provider requests.
DO $test$
DECLARE u uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); item record; claims jsonb; passed int:=0; actual jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM mwd_financial_hosted.environment_guard WHERE environment='sandbox' AND NOT live_funds_enabled AND NOT provider_dispatch_enabled) THEN RAISE EXCEPTION 'not sandbox'; END IF;
 BEGIN
 INSERT INTO auth.users(id,aud,role,is_anonymous,created_at,updated_at) VALUES(u,'authenticated','authenticated',false,now(),now());
 INSERT INTO auth.sessions(id,user_id,created_at,updated_at,not_after) VALUES(sid,u,now(),now(),now()+interval '1 hour');
 INSERT INTO mwd_financial_hosted.status_bindings(user_id,active) VALUES(u,true);
 PERFORM mwd_financial_hosted.hosted_register_synthetic_order(a,u,1000,100,25000);
 PERFORM mwd_financial_hosted.hosted_register_synthetic_order(b,u,1000,100,25000);
 PERFORM mwd_financial_hosted.hosted_register_synthetic_order(c,u,1000,100,25000);
 claims:=jsonb_build_object('sub',u::text,'role','authenticated','is_anonymous',false,'session_id',sid::text);
 FOR item IN SELECT * FROM (VALUES
 (1,a,NULL::text,NULL::bigint,NULL::bigint,NULL::bigint,'funding_pending'),
 (2,a,'funding_confirmed',1100,NULL,NULL,'funded'),
 (3,a,'fx_acquired',1000,25000,20,'funded'),
 (4,a,'payout_confirmed',NULL,25000,NULL,'paid'),
 (5,b,'funding_confirmed',1100,NULL,NULL,'funded'),
 (6,b,'fx_acquired',1000,25000,20,'funded'),
 (7,b,'payout_failed',NULL,NULL,NULL,'payout_failed'),
 (8,b,'fx_unwound',1000,25000,10,'payout_failed'),
 (9,b,'refund_confirmed',1100,NULL,NULL,'refunded'),
 (10,c,'funding_failed',NULL,NULL,NULL,'funding_failed')
 ) AS t(step,ord,kind,usd,hnl,cost,expected) ORDER BY step LOOP
 IF item.kind IS NOT NULL THEN
 PERFORM mwd_financial_hosted.multi_apply(item.ord::text,gen_random_uuid()::text,item.kind,item.usd,item.hnl,item.cost);
 END IF;
 EXECUTE 'SET LOCAL ROLE authenticated';
 PERFORM set_config('request.jwt.claim.sub','',true);
 PERFORM set_config('request.jwt.claim.role','',true);
 PERFORM set_config('request.jwt.claims',claims::text,true);
 actual:=public.mwd_lab_read_status(item.ord);
 IF actual->>'status' IS DISTINCT FROM item.expected OR actual->>'orderId' IS DISTINCT FROM item.ord::text OR actual#>>'{source,totalMinor}' IS DISTINCT FROM '1100' OR actual#>>'{destination,amountMinor}' IS DISTINCT FROM '25000' OR actual->>'mode' IS DISTINCT FROM 'sandbox' THEN RAISE EXCEPTION 'projection mismatch step %',item.step; END IF;
 EXECUTE 'RESET ROLE';
 passed:=passed+1;
 END LOOP;
 BEGIN UPDATE mwd_financial_hosted.order_status_projection SET status='paid' WHERE order_id=b; RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'PROJECTION_LEDGER_MISMATCH' THEN RAISE; END IF; END; passed:=passed+1;
 BEGIN UPDATE mwd_financial_hosted.order_status_projection SET principal_minor=2000,total_minor=2100 WHERE order_id=a; RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'PROJECTION_IDENTITY_IMMUTABLE' THEN RAISE; END IF; END; passed:=passed+1;
 RAISE SQLSTATE 'ZX001' USING MESSAGE='fixture rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN IF passed<>12 THEN RAISE EXCEPTION 'incomplete checks'; END IF;
 END;
 IF EXISTS(SELECT 1 FROM auth.users WHERE id=u) OR EXISTS(SELECT 1 FROM auth.sessions WHERE id=sid) OR EXISTS(SELECT 1 FROM mwd_financial_hosted.status_bindings WHERE user_id=u) OR EXISTS(SELECT 1 FROM mwd_financial_hosted.order_status_projection WHERE order_id IN (a,b,c)) OR EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_orders WHERE id IN (a::text,b::text,c::text)) OR EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_events WHERE order_id IN (a::text,b::text,c::text)) OR EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_journal WHERE order_id IN (a::text,b::text,c::text)) THEN RAISE EXCEPTION 'fixture cleanup failed'; END IF;
 PERFORM set_config('mwd.test_projection_count',passed::text,true);
END $test$;
SELECT current_setting('mwd.test_projection_count',true) AS cases_passed,'fixture_rollback_verified' AS cleanup;