-- LAB only. Verify deployed multi-currency accounting functions using synthetic orders.
-- Roll back the fixture, including all journal and event rows.
DO $test$
DECLARE a text:=gen_random_uuid()::text; b text:=gen_random_uuid()::text; e text:=gen_random_uuid()::text; passed integer:=0; v text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM mwd_financial_hosted.environment_guard WHERE environment='sandbox' AND NOT live_funds_enabled AND NOT provider_dispatch_enabled) THEN RAISE EXCEPTION 'not sandbox'; END IF;
 BEGIN
 IF mwd_financial_hosted.multi_create(a,1000,100,25000) IS DISTINCT FROM 'created' OR mwd_financial_hosted.multi_create(b,2000,200,50000) IS DISTINCT FROM 'created' THEN RAISE EXCEPTION 'create failure'; END IF; passed:=passed+1;
 IF mwd_financial_hosted.multi_create(a,1000,100,25000) IS DISTINCT FROM 'duplicate' THEN RAISE EXCEPTION 'create retry failure'; END IF; passed:=passed+1;
 BEGIN PERFORM mwd_financial_hosted.multi_create(a,1001,100,25000); RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'ORDER_ID_CONFLICT' THEN RAISE; END IF; END; passed:=passed+1;
 BEGIN PERFORM mwd_financial_hosted.multi_apply(a,e||'-early','payout_confirmed',NULL,25000,NULL); RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'INVALID_TRANSITION' THEN RAISE; END IF; END;
 IF EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_events WHERE id=e||'-early') THEN RAISE EXCEPTION 'failed transition persisted'; END IF; passed:=passed+1;
 BEGIN PERFORM mwd_financial_hosted.multi_apply(a,e||'-wrong','funding_confirmed',1099,NULL,NULL); RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'AMOUNT_MISMATCH' THEN RAISE; END IF; END;
 IF EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_events WHERE id=e||'-wrong') THEN RAISE EXCEPTION 'wrong amount persisted'; END IF; passed:=passed+1;
 IF mwd_financial_hosted.multi_apply(a,e||'-fund','funding_confirmed',1100,NULL,NULL) IS DISTINCT FROM 'funded' THEN RAISE EXCEPTION 'funding failed'; END IF; passed:=passed+1;
 IF mwd_financial_hosted.multi_apply(a,e||'-fund','funding_confirmed',1100,NULL,NULL) IS DISTINCT FROM 'duplicate' OR (SELECT count(*) FROM mwd_financial_hosted.multi_journal WHERE event_id=e||'-fund')<>1 THEN RAISE EXCEPTION 'duplicate posting'; END IF; passed:=passed+1;
 BEGIN PERFORM mwd_financial_hosted.multi_apply(b,e||'-fund','funding_confirmed',2200,NULL,NULL); RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'EVENT_ID_CONFLICT' THEN RAISE; END IF; END; passed:=passed+1;
 IF mwd_financial_hosted.multi_apply(a,e||'-fx','fx_acquired',1000,25000,20) IS DISTINCT FROM 'fx_acquired' OR mwd_financial_hosted.multi_apply(a,e||'-pay','payout_confirmed',NULL,25000,NULL) IS DISTINCT FROM 'paid' THEN RAISE EXCEPTION 'payout failed'; END IF; passed:=passed+1;
 IF NOT EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_journal WHERE order_id=a AND currency='USD' GROUP BY order_id HAVING sum(cash)=80 AND sum(payable)=0 AND sum(bridge)=0 AND sum(revenue)=-100 AND sum(expense)=20) OR NOT EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_journal WHERE order_id=a AND currency='HNL' GROUP BY order_id HAVING sum(cash)=0 AND sum(bridge)=0) THEN RAISE EXCEPTION 'paid ledger mismatch'; END IF; passed:=passed+1;
 PERFORM mwd_financial_hosted.multi_apply(b,e||'-b-fund','funding_confirmed',2200,NULL,NULL);
 PERFORM mwd_financial_hosted.multi_apply(b,e||'-b-fx','fx_acquired',2000,50000,30);
 PERFORM mwd_financial_hosted.multi_apply(b,e||'-b-fail','payout_failed',NULL,NULL,NULL);
 BEGIN PERFORM mwd_financial_hosted.multi_apply(b,e||'-b-early-refund','refund_confirmed',2200,NULL,NULL); RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'INVALID_TRANSITION' THEN RAISE; END IF; END; passed:=passed+1;
 IF mwd_financial_hosted.multi_apply(b,e||'-b-unwind','fx_unwound',2000,50000,10) IS DISTINCT FROM 'payout_failed_unconverted' OR mwd_financial_hosted.multi_apply(b,e||'-b-refund','refund_confirmed',2200,NULL,NULL) IS DISTINCT FROM 'refunded' THEN RAISE EXCEPTION 'refund failure'; END IF; passed:=passed+1;
 IF NOT EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_journal WHERE order_id=b AND currency='USD' GROUP BY order_id HAVING sum(cash)=-40 AND sum(payable)=0 AND sum(bridge)=0 AND sum(revenue)=0 AND sum(expense)=40) OR NOT EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_journal WHERE order_id=b AND currency='HNL' GROUP BY order_id HAVING sum(cash)=0 AND sum(bridge)=0) THEN RAISE EXCEPTION 'refund ledger mismatch'; END IF; passed:=passed+1;
 IF EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_journal WHERE order_id IN (a,b) AND cash::numeric+payable+bridge+revenue+expense<>0) THEN RAISE EXCEPTION 'unbalanced journal'; END IF; passed:=passed+1;
 BEGIN UPDATE mwd_financial_hosted.multi_journal SET cash=cash WHERE event_id=e||'-fund'; RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'APPEND_ONLY' THEN RAISE; END IF; END; passed:=passed+1;
 BEGIN DELETE FROM mwd_financial_hosted.multi_journal WHERE event_id=e||'-fund'; RAISE EXCEPTION 'unexpected success'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'APPEND_ONLY' THEN RAISE; END IF; END; passed:=passed+1;
 RAISE SQLSTATE 'ZX001' USING MESSAGE='fixture rollback';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN IF passed<>16 THEN RAISE EXCEPTION 'incomplete checks'; END IF;
 END;
 IF EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_orders WHERE id IN (a,b)) OR EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_events WHERE order_id IN (a,b)) OR EXISTS(SELECT 1 FROM mwd_financial_hosted.multi_journal WHERE order_id IN (a,b)) THEN RAISE EXCEPTION 'fixture cleanup failed'; END IF;
 PERFORM set_config('mwd.test_ledger_count',passed::text,true);
END $test$;
SELECT current_setting('mwd.test_ledger_count',true) AS cases_passed,'fixture_rollback_verified' AS cleanup;