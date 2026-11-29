-- Hosted DEMO post-deployment negative authorization smoke test.
-- No genuine user, token, money movement or persistent writes.
BEGIN READ ONLY;
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000099","role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000099"}',true);
SET LOCAL ROLE authenticated;
DO $test$
DECLARE msg text; passed int:=0;
BEGIN
 IF auth.uid() IS DISTINCT FROM '00000000-0000-4000-8000-000000000099'::uuid THEN RAISE EXCEPTION 'SYNTHETIC_IDENTITY_NOT_SET'; END IF;
 BEGIN PERFORM public.mwd_transfer_demo('TEST-INVALID',100,gen_random_uuid()); RAISE EXCEPTION 'Transfer accepted'; EXCEPTION WHEN insufficient_privilege THEN GET STACKED DIAGNOSTICS msg=MESSAGE_TEXT; IF msg<>'Debes iniciar sesion' THEN RAISE; END IF; passed:=passed+1; END;
 BEGIN PERFORM public.mwd_contribute_demo(100,gen_random_uuid()); RAISE EXCEPTION 'Contribution accepted'; EXCEPTION WHEN insufficient_privilege THEN GET STACKED DIAGNOSTICS msg=MESSAGE_TEXT; IF msg<>'Debes iniciar sesion' THEN RAISE; END IF; passed:=passed+1; END;
 BEGIN PERFORM public.mwd_pay_merchant_demo(gen_random_uuid()); RAISE EXCEPTION 'Payment accepted'; EXCEPTION WHEN insufficient_privilege THEN GET STACKED DIAGNOSTICS msg=MESSAGE_TEXT; IF msg<>'Debes iniciar sesion' THEN RAISE; END IF; passed:=passed+1; END;
 BEGIN PERFORM public.mwd_conversion_quote_demo('STABLE',1000000,gen_random_uuid()); RAISE EXCEPTION 'Quote accepted'; EXCEPTION WHEN insufficient_privilege THEN GET STACKED DIAGNOSTICS msg=MESSAGE_TEXT; IF msg<>'Inicia sesión' THEN RAISE; END IF; passed:=passed+1; END;
 BEGIN PERFORM public.mwd_conversion_confirm_demo(gen_random_uuid()); RAISE EXCEPTION 'Conversion accepted'; EXCEPTION WHEN insufficient_privilege THEN GET STACKED DIAGNOSTICS msg=MESSAGE_TEXT; IF msg<>'Inicia sesión' THEN RAISE; END IF; passed:=passed+1; END;
 BEGIN PERFORM public.mwd_demo_reservation_wallet_v1(); RAISE EXCEPTION 'Wallet accepted'; EXCEPTION WHEN insufficient_privilege THEN GET STACKED DIAGNOSTICS msg=MESSAGE_TEXT; IF msg<>'Sesion de prueba no vigente' THEN RAISE; END IF; passed:=passed+1; END;
 BEGIN PERFORM public.mwd_demo_reservation_list_v1(); RAISE EXCEPTION 'List accepted'; EXCEPTION WHEN insufficient_privilege THEN GET STACKED DIAGNOSTICS msg=MESSAGE_TEXT; IF msg<>'Sesion de prueba no vigente' THEN RAISE; END IF; passed:=passed+1; END;
 IF has_function_privilege('authenticated','public.mwd_demo_reservation_create_v1(uuid,bigint)','EXECUTE') OR has_function_privilege('authenticated','public.mwd_demo_reservation_cancel_v1(uuid)','EXECUTE') THEN RAISE EXCEPTION 'Write gate unexpectedly open'; END IF;
 IF passed<>7 THEN RAISE EXCEPTION 'Unexpected count'; END IF;
END $test$;
RESET ROLE;
SELECT 'PASS: 7 financial endpoints rejected nonexistent session; reservation writes closed' AS result;
ROLLBACK;
