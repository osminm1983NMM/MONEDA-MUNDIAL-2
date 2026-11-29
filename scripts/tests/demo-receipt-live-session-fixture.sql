\set ON_ERROR_STOP on
BEGIN;
\ir ../../database/replay/merchant-receipt-live-session-candidate.sql
REVOKE ALL ON FUNCTION public.mwd_pay_merchant_demo(uuid),public.mwd_history_demo() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mwd_pay_merchant_demo(uuid),public.mwd_history_demo() TO authenticated;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',true);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',true);
SELECT mwd_pickup_private.reserve_mwd_demo_v1('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',9500);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN
  PERFORM public.mwd_pay_merchant_demo('40000000-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'RESERVED_BALANCE_SPENT';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'Saldo ficticio disponible insuficiente' THEN RAISE; END IF;
 END;
END $$;
RESET ROLE;
SELECT mwd_pickup_private.release_mwd_demo_v1(user_id,id,'cancelled') FROM mwd_pickup_private.demo_mwd_reservations;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF public.mwd_pay_merchant_demo('40000000-0000-4000-8000-000000000001')->>'status' IS DISTINCT FROM 'ok' THEN RAISE EXCEPTION 'PAYMENT_FAILED'; END IF;
 IF public.mwd_pay_merchant_demo('40000000-0000-4000-8000-000000000001')->>'status' IS DISTINCT FROM 'already_processed' THEN RAISE EXCEPTION 'RETRY_FAILED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.mwd_history_receipts_v2_demo()) e(item) WHERE item->>'receipt_status'='merchant_verified') THEN RAISE EXCEPTION 'RECEIPT_MISSING'; END IF;
END $$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mwd_pay_merchant_demo('40000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'REVOKED_REPLAY_ACCEPTED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_pay_merchant_demo('40000000-0000-4000-8000-000000000002'); RAISE EXCEPTION 'REVOKED_PAYMENT_ACCEPTED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_history_demo(); RAISE EXCEPTION 'REVOKED_HISTORY_ACCEPTED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.mwd_history_receipts_v2_demo(); RAISE EXCEPTION 'REVOKED_RECEIPT_ACCEPTED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.mwd_operations)<>1 OR (SELECT count(*) FROM mwd_finance_private.demo_merchant_settlements)<>1
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='TEST-1')<>9000
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='TEST-2')<>11000
 OR (SELECT status FROM public.mwd_payment_requests WHERE id='40000000-0000-4000-8000-000000000002')<>'pending'
 THEN RAISE EXCEPTION 'FINANCIAL_STATE_CHANGED'; END IF;
END $$;
ROLLBACK;
