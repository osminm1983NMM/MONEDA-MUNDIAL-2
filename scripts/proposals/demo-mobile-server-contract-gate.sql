-- Proposed mobile/server contract gate. Execute only in the marked disposable
-- historical replay, with the two synthetic identities. No live database.
BEGIN;
DO $gate$
DECLARE
 a constant uuid := 'f1a00000-0000-4000-8000-000000000001';
 b constant uuid := 'f1a00000-0000-4000-8000-000000000002';
 req uuid := gen_random_uuid(); pickup_req uuid := gen_random_uuid();
 code text; x jsonb; y jsonb; r jsonb; orders jsonb; oid uuid;
 before_a bigint; before_b bigint; rejected boolean;
BEGIN
 IF current_database() <> 'mwd_demo_isolated' OR inet_server_addr() IS NOT NULL OR
 (SELECT shobj_description(d.oid,'pg_database') FROM pg_database d WHERE d.datname=current_database())
 IS DISTINCT FROM 'MWD_DISPOSABLE_CONCURRENCY_TEST_ONLY' THEN
   RAISE EXCEPTION 'DISPOSABLE_SOCKET_DATABASE_REQUIRED';
 END IF;
 IF (SELECT count(*) FROM auth.users)<>2 OR
 (SELECT count(*) FROM auth.users WHERE (id=a AND email='fixture-a@example.invalid' OR id=b AND email='fixture-b@example.invalid') AND coalesce(encrypted_password,'')='')<>2 OR
 (SELECT count(*) FROM public.mwd_wallets)<>2 OR
 EXISTS (SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM false)
 THEN RAISE EXCEPTION 'SYNTHETIC_FIXTURES_REQUIRED'; END IF;
 SELECT balance_cents INTO STRICT before_a FROM public.mwd_wallets WHERE user_id=a;
 SELECT account_code,balance_cents INTO STRICT code,before_b FROM public.mwd_wallets WHERE user_id=b;
 IF before_a<100 OR code IS NULL OR code !~ '^MWD-[A-F0-9]{16}$' THEN RAISE EXCEPTION 'FIXTURE_WALLET_INVALID'; END IF;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 r:=public.mwd_operation_status_demo(req);
 IF r IS DISTINCT FROM jsonb_build_object('mode','sandbox_only','realPaymentsEnabled',false,'status','unconfirmed','requestId',req)
 THEN RAISE EXCEPTION 'UNCONFIRMED_CONTRACT'; END IF;
 x:=public.mwd_transfer_demo(code,100,req);
 r:=public.mwd_operation_status_demo(req);
 IF x->>'status' IS DISTINCT FROM 'ok' OR
 r->>'mode' IS DISTINCT FROM 'sandbox_only' OR r->'realPaymentsEnabled' IS DISTINCT FROM 'false'::jsonb OR
 r->>'status' IS DISTINCT FROM 'processed' OR r->>'requestId' IS DISTINCT FROM req::text OR
 (r->>'operationId')::uuid IS NULL OR r->>'operationId' IS DISTINCT FROM x->>'operation_id' OR r->>'kind' IS DISTINCT FROM 'transfer' OR
 r->'amountCents' IS DISTINCT FROM '100'::jsonb OR r->>'recipientCode' IS DISTINCT FROM code OR
 (r->>'createdAt')::timestamptz IS NULL THEN RAISE EXCEPTION 'PROCESSED_CONTRACT'; END IF;
 RAISE NOTICE 'PASS transfer journal projection';
 x:=public.mwd_pickup_create_demo('HN',100,pickup_req);
 oid:=(x->>'orderId')::uuid;
 IF oid IS NULL OR x->>'status' IS DISTINCT FROM 'created' OR
 x->'realPaymentsEnabled' IS DISTINCT FROM 'false'::jsonb OR x->'isFunded' IS DISTINCT FROM 'false'::jsonb OR
 x->'canPayOut' IS DISTINCT FROM 'false'::jsonb OR x->'amountCents' IS DISTINCT FROM '100'::jsonb OR
 x->>'destinationCountry' IS DISTINCT FROM 'HN' THEN RAISE EXCEPTION 'PICKUP_CREATE_CONTRACT'; END IF;
 y:=public.mwd_pickup_create_demo('HN',100,pickup_req);
 IF y->>'status' IS DISTINCT FROM 'already_created' OR y->>'orderId' IS DISTINCT FROM oid::text OR
 y->'realPaymentsEnabled' IS DISTINCT FROM 'false'::jsonb OR y->>'pickupCode' IS NOT NULL
 THEN RAISE EXCEPTION 'PICKUP_RETRY_CONTRACT'; END IF;
 orders:=public.mwd_pickup_my_orders_demo();
 IF (SELECT count(*) FROM jsonb_array_elements(orders) o WHERE o->>'orderId'=oid::text)<>1 OR
 NOT EXISTS (SELECT 1 FROM jsonb_array_elements(orders) o WHERE o->>'orderId'=oid::text AND o->'amountCents'='100'::jsonb AND o->>'destinationCountry'='HN' AND o->>'status'='pending' AND NOT (o ? 'pickupCode'))
 THEN RAISE EXCEPTION 'PICKUP_LIST_CONTRACT'; END IF;
 rejected:=false;
 BEGIN
   PERFORM public.mwd_pickup_create_demo('HN',101,pickup_req);
 EXCEPTION WHEN SQLSTATE '22023' THEN rejected:=true;
 END;
 IF NOT rejected THEN RAISE EXCEPTION 'PICKUP_REFERENCE_CHANGED_AMOUNT_ACCEPTED'; END IF;
 RAISE NOTICE 'PASS pickup create retry and own projection; changed amount rejected';
 x:=public.mwd_pickup_cancel_demo(oid);
 y:=public.mwd_pickup_cancel_demo(oid);
 orders:=public.mwd_pickup_my_orders_demo();
 IF x->>'status' IS DISTINCT FROM 'cancelled' OR x->>'orderId' IS DISTINCT FROM oid::text OR
 x->'realPaymentsEnabled' IS DISTINCT FROM 'false'::jsonb OR
 y->>'status' IS DISTINCT FROM 'already_cancelled' OR y->>'orderId' IS DISTINCT FROM oid::text OR
 (SELECT count(*) FROM jsonb_array_elements(orders) o WHERE o->>'orderId'=oid::text AND o->>'status'='cancelled')<>1
 THEN RAISE EXCEPTION 'PICKUP_CANCEL_CONTRACT'; END IF;
 RAISE NOTICE 'PASS pickup cancellation projection';
 RESET ROLE;
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 r:=public.mwd_operation_status_demo(req);
 IF r->>'status' IS DISTINCT FROM 'unconfirmed' OR EXISTS(SELECT 1 FROM jsonb_array_elements(public.mwd_pickup_my_orders_demo()) o WHERE o->>'orderId'=oid::text)
 THEN RAISE EXCEPTION 'FOREIGN_ACTOR_PROJECTION'; END IF;
 rejected:=false;
 BEGIN
   PERFORM public.mwd_pickup_cancel_demo(oid);
 EXCEPTION WHEN SQLSTATE '22023' THEN rejected:=true;
 END;
 IF NOT rejected THEN RAISE EXCEPTION 'FOREIGN_PICKUP_CANCEL_ACCEPTED'; END IF;
 RESET ROLE;
 IF (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=a) IS DISTINCT FROM before_a-100 OR
 (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=b) IS DISTINCT FROM before_b+100
 THEN RAISE EXCEPTION 'PICKUP_CHANGED_BALANCE'; END IF;
 RAISE NOTICE 'PASS foreign actor isolation and unfunded pickup balance invariance';
END $gate$;
ROLLBACK;
