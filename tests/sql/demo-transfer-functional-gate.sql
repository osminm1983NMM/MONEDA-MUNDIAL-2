BEGIN;
DO $gate$
DECLARE a uuid; b uuid; code text; req uuid:=gen_random_uuid(); x jsonb; y jsonb; r jsonb; before_a bigint; before_b bigint; b_result jsonb; a_operation uuid; b_operation uuid;
BEGIN
 SELECT user_id,balance_cents INTO a,before_a FROM public.mwd_wallets WHERE balance_cents>=1 ORDER BY user_id LIMIT 1;
 SELECT user_id,account_code,balance_cents INTO b,code,before_b FROM public.mwd_wallets WHERE user_id<>a AND balance_cents<100000000000 ORDER BY user_id LIMIT 1;
 IF a IS NULL OR b IS NULL THEN RAISE EXCEPTION 'Missing fixtures'; END IF;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 x:=public.mwd_transfer_demo(code,1,req);
 y:=public.mwd_transfer_demo(code,1,req);
 r:=public.mwd_operation_status_demo(req);
 IF x->>'status' IS DISTINCT FROM 'ok' OR y->>'status' IS DISTINCT FROM 'already_processed' OR x->>'operation_id' IS DISTINCT FROM y->>'operation_id' THEN RAISE EXCEPTION 'Transfer retry failure'; END IF;
 IF r->>'status' IS NULL OR r->>'status'='unconfirmed' THEN RAISE EXCEPTION 'Recovery failure'; END IF;
 RESET ROLE;
 IF (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=a) IS DISTINCT FROM before_a-1 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=b) IS DISTINCT FROM before_b+1 THEN RAISE EXCEPTION 'Balance mismatch'; END IF;
 IF (SELECT count(*) FROM public.mwd_operations WHERE actor_id=a AND request_id=req)<>1 THEN RAISE EXCEPTION 'Duplicate operation'; END IF;
 -- The same client request identifier must be scoped to its authenticated actor.
 a_operation:=(x->>'operation_id')::uuid;
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 IF public.mwd_operation_status_demo(req)->>'status' IS DISTINCT FROM 'unconfirmed' THEN RAISE EXCEPTION 'Other actor request leaked'; END IF;
 b_result:=public.mwd_contribute_demo(1,req);
 b_operation:=(b_result->>'operation_id')::uuid;
 IF b_result->>'status' IS DISTINCT FROM 'ok' OR b_operation IS NULL OR b_operation=a_operation THEN RAISE EXCEPTION 'Request identity collision'; END IF;
 r:=public.mwd_contribute_demo(1,req);
 IF r->>'status' IS DISTINCT FROM 'already_processed' OR r->>'operation_id' IS DISTINCT FROM b_operation::text THEN RAISE EXCEPTION 'Second actor retry mismatch'; END IF;
 r:=public.mwd_operation_status_demo(req);
 IF r->>'operationId' IS DISTINCT FROM b_operation::text OR r->>'kind' IS DISTINCT FROM 'contribution' OR r->>'status' IS DISTINCT FROM 'processed' OR r->>'recipientCode' IS NOT NULL THEN RAISE EXCEPTION 'Second actor recovery mismatch'; END IF;
 RESET ROLE;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 r:=public.mwd_operation_status_demo(req);
 IF r->>'operationId' IS DISTINCT FROM a_operation::text OR r->>'kind' IS DISTINCT FROM 'transfer' OR r->>'status' IS DISTINCT FROM 'processed' THEN RAISE EXCEPTION 'First actor recovery overwritten'; END IF;
 RESET ROLE;
 IF (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=a) IS DISTINCT FROM before_a-1 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=b) IS DISTINCT FROM before_b THEN RAISE EXCEPTION 'Cross-actor retry changed balances'; END IF;
 IF (SELECT count(*) FROM public.mwd_operations WHERE request_id=req)<>2 OR
 (SELECT count(*) FROM public.mwd_operations WHERE request_id=req AND ((actor_id=a AND id=a_operation) OR (actor_id=b AND id=b_operation)))<>2
 THEN RAISE EXCEPTION 'Cross-actor request isolation mismatch'; END IF;
 RAISE NOTICE 'PASS identical request identifier isolated by actor, with independent recovery and retry';
END $gate$;
ROLLBACK;
