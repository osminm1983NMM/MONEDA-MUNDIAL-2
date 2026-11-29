\set ON_ERROR_STOP on
-- Disposable fixture only, after owner API fixture.
DO $$ BEGIN
 IF current_database()<>'mwd_fixture' OR (SELECT count(*) FROM public.mwd_wallets)<>4 THEN RAISE EXCEPTION 'Unexpected fixture'; END IF;
END $$;
\ir ../proposals/demo-mwd-reservation-create.sql
INSERT INTO public.mwd_wallets(user_id,balance_cents,account_code) VALUES ('00000000-0000-4000-8000-000000000005',10000,'TEST-5');
SET ROLE authenticated;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000005',false);
DO $$
DECLARE req uuid:=gen_random_uuid(); r jsonb; first_id uuid;
BEGIN
 BEGIN
 PERFORM public.mwd_demo_reservation_create_v1(gen_random_uuid(),10001);
 RAISE EXCEPTION 'Overspend succeeded';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 r:=public.mwd_demo_reservation_create_v1(req,1000);
 first_id:=(r->>'id')::uuid;
 IF first_id IS NULL OR r->>'status' IS DISTINCT FROM 'held' OR r->>'currency' IS DISTINCT FROM 'MWD'
 OR r->>'canPayOut' IS DISTINCT FROM 'false' OR r->>'realPaymentsEnabled' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Unexpected create response'; END IF;
 FOR i IN 1..4 LOOP PERFORM public.mwd_demo_reservation_create_v1(gen_random_uuid(),1000); END LOOP;
 IF public.mwd_demo_reservation_create_v1(req,1000)->>'id' IS DISTINCT FROM first_id::text THEN RAISE EXCEPTION 'Replay failed at limit'; END IF;
 BEGIN
 PERFORM public.mwd_demo_reservation_create_v1(req,2000);
 RAISE EXCEPTION 'Changed request succeeded';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM public.mwd_demo_reservation_cancel_v1(first_id);
 IF public.mwd_demo_reservation_create_v1(req,1000)->>'status' IS DISTINCT FROM 'cancelled' THEN RAISE EXCEPTION 'Cancelled hold reissued'; END IF;
 BEGIN
 PERFORM public.mwd_demo_reservation_create_v1(gen_random_uuid(),1000);
 RAISE EXCEPTION 'Hourly limit bypassed by cancellation';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'DEMO reservation limit reached' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
-- Age only synthetic fixture records to test the independent outstanding-hold limit.
UPDATE mwd_pickup_private.demo_mwd_reservations SET created_at=clock_timestamp()-interval '2 hours'
 WHERE user_id='00000000-0000-4000-8000-000000000005';
SET ROLE authenticated;
DO $$ BEGIN
 PERFORM public.mwd_demo_reservation_create_v1(gen_random_uuid(),1000);
 BEGIN
 PERFORM public.mwd_demo_reservation_create_v1(gen_random_uuid(),1000);
 RAISE EXCEPTION 'Outstanding hold limit bypassed';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'DEMO reservation limit reached' THEN RAISE; END IF; END;
END $$;
SELECT set_config('fixture.user_id','',false);
DO $$ BEGIN
 BEGIN
 PERFORM public.mwd_demo_reservation_create_v1(gen_random_uuid(),100);
 RAISE EXCEPTION 'Missing identity accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT reserved_cents FROM public.mwd_wallets WHERE account_code='TEST-5')<>5000
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE account_code='TEST-5')<>10000
 OR (SELECT count(*) FROM mwd_pickup_private.demo_mwd_reservations WHERE user_id='00000000-0000-4000-8000-000000000005' AND status='held')<>5
 OR has_function_privilege('anon','public.mwd_demo_reservation_create_v1(uuid,bigint)','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected balance, hold count or grant'; END IF;
 RAISE NOTICE 'PASS: owner creation, replay, amount, overspend, hourly and active limits, no payout, anonymous denial';
END $$;
