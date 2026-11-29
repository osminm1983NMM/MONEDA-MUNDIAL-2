\set ON_ERROR_STOP on
-- Only the disposable fixture database, after expiry/debit integration tests.
DO $$ BEGIN
 IF current_database()<>'mwd_fixture' OR (SELECT count(*) FROM public.mwd_wallets)<>4 THEN RAISE EXCEPTION 'Unexpected fixture'; END IF;
END $$;
\ir ../proposals/demo-mwd-reservation-api.sql
-- Save synthetic foreign ID while operating as fixture administrator.
SELECT set_config('fixture.foreign_reservation',(SELECT id::text FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id='00000000-0000-4000-8000-000000000002' AND status='held' LIMIT 1),false);
SET ROLE authenticated;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
DO $$
DECLARE w jsonb; l jsonb; item jsonb; page2 jsonb; r uuid;
BEGIN
 w:=public.mwd_demo_reservation_wallet_v1();
 IF (w->>'total_cents')::bigint IS DISTINCT FROM 6000::bigint OR
 (w->>'reserved_cents')::bigint IS DISTINCT FROM 6000::bigint OR
 (w->>'available_cents')::bigint IS DISTINCT FROM 0::bigint OR
 w->>'realPaymentsEnabled' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Wallet response mismatch'; END IF;
 l:=public.mwd_demo_reservation_list_v1(1);
 IF jsonb_array_length(l->'items')<>1 THEN RAISE EXCEPTION 'Page limit'; END IF;
 item:=l->'items'->0;
 page2:=public.mwd_demo_reservation_list_v1(100,(item->>'created_at')::timestamptz,(item->>'id')::uuid);
 IF jsonb_array_length(page2->'items')<>2 OR EXISTS(SELECT 1 FROM jsonb_array_elements(page2->'items') e WHERE e->>'id'=item->>'id') THEN RAISE EXCEPTION 'Cursor pagination'; END IF;
 l:=public.mwd_demo_reservation_list_v1();
 IF jsonb_array_length(l->'items')<>3 OR EXISTS(SELECT 1 FROM jsonb_array_elements(l->'items') e WHERE e->>'id'=current_setting('fixture.foreign_reservation')) THEN RAISE EXCEPTION 'Owner isolation'; END IF;
 SELECT (e->>'id')::uuid INTO STRICT r FROM jsonb_array_elements(l->'items') e WHERE e->>'status'='held';
 BEGIN
 PERFORM public.mwd_demo_reservation_cancel_v1(current_setting('fixture.foreign_reservation')::uuid);
 RAISE EXCEPTION 'Foreign cancellation succeeded';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF public.mwd_demo_reservation_cancel_v1(r)->>'status' IS DISTINCT FROM 'cancelled' OR
 public.mwd_demo_reservation_cancel_v1(r)->>'status' IS DISTINCT FROM 'cancelled' THEN RAISE EXCEPTION 'Cancellation replay'; END IF;
 w:=public.mwd_demo_reservation_wallet_v1();
 IF (w->>'total_cents')::bigint IS DISTINCT FROM 6000::bigint OR (w->>'available_cents')::bigint IS DISTINCT FROM 6000::bigint OR (w->>'reserved_cents')::bigint IS DISTINCT FROM 0::bigint THEN RAISE EXCEPTION 'Cancellation balance'; END IF;
 BEGIN
 PERFORM public.mwd_demo_reservation_list_v1(101);
 RAISE EXCEPTION 'Bad limit accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
 PERFORM public.mwd_demo_reservation_list_v1(10,now(),NULL);
 RAISE EXCEPTION 'Partial cursor accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
SELECT set_config('fixture.user_id','',false);
DO $$ BEGIN
 BEGIN
 PERFORM public.mwd_demo_reservation_wallet_v1();
 RAISE EXCEPTION 'Unauthenticated read';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT reserved_cents FROM public.mwd_wallets WHERE account_code='TEST-2')<>3000 OR
 (SELECT status FROM mwd_pickup_private.demo_mwd_reservations WHERE id=current_setting('fixture.foreign_reservation')::uuid)<>'held' THEN RAISE EXCEPTION 'Other wallet altered'; END IF;
 IF has_function_privilege('anon','public.mwd_demo_reservation_wallet_v1()','EXECUTE')
 OR has_function_privilege('anon','public.mwd_demo_reservation_list_v1(integer,timestamptz,uuid)','EXECUTE')
 OR has_function_privilege('anon','public.mwd_demo_reservation_cancel_v1(uuid)','EXECUTE') THEN RAISE EXCEPTION 'Anon API grants'; END IF;
 RAISE NOTICE 'PASS: owner wallet, cursor pages, cross-user isolation, cancel replay, input validation, missing identity, anon permissions';
END $$;
