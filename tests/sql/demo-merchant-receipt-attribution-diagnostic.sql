-- Known-risk diagnostic, NOT a security acceptance gate.
-- Disposable PostgreSQL only; all synthetic writes rolled back.
BEGIN;
SET LOCAL lock_timeout='2s';
DO $probe$
DECLARE a constant uuid:='f1a00000-0000-4000-8000-000000000001';
 b constant uuid:='f1a00000-0000-4000-8000-000000000002';
 c constant uuid:='f1a00000-0000-4000-8000-000000000003';
 v_request uuid:=gen_random_uuid(); merchant_code text; payment jsonb; ordinary jsonb;
 retry jsonb; history jsonb; ordinary_id uuid; paid_operation uuid; misclassified boolean;
BEGIN
 IF current_database()<>'mwd_demo_isolated' OR
 (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM 'MWD_DISPOSABLE_CONCURRENCY_TEST_ONLY'
 THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
 IF (SELECT count(*) FROM auth.users)<>2 OR
 (SELECT count(*) FROM auth.users WHERE ((id=a AND email='fixture-a@example.invalid') OR (id=b AND email='fixture-b@example.invalid')) AND coalesce(encrypted_password,'')='')<>2
 OR EXISTS(SELECT 1 FROM public.mwd_merchants) OR EXISTS(SELECT 1 FROM public.mwd_payment_requests)
 THEN RAISE EXCEPTION 'SYNTHETIC_FIXTURES_REQUIRED'; END IF;
 IF EXISTS(SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM false)
 THEN RAISE EXCEPTION 'REAL_PAYMENTS_MUST_BE_DISABLED'; END IF;
 INSERT INTO auth.users(id,aud,role,email,created_at,updated_at)
 VALUES(c,'authenticated','authenticated','fixture-c@example.invalid',now(),now());
 SELECT account_code INTO STRICT merchant_code FROM public.mwd_wallets WHERE user_id=b;
 INSERT INTO public.mwd_merchants(owner_user_id,business_name,country_code) VALUES(b,'Synthetic receipt probe','HN');
 INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents) VALUES(v_request,b,100);
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 payment:=public.mwd_pay_merchant_demo(v_request);
 IF payment->>'status' IS DISTINCT FROM 'ok' THEN RAISE EXCEPTION 'Synthetic payment fixture failed'; END IF;
 RESET ROLE;
 SELECT id INTO STRICT paid_operation FROM public.mwd_operations o WHERE o.actor_id=a AND o.request_id=v_request;
 PERFORM set_config('request.jwt.claim.sub',c::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',c,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 ordinary:=public.mwd_transfer_demo(merchant_code,100,v_request);
 ordinary_id:=(ordinary->>'operation_id')::uuid;
 IF ordinary->>'status' IS DISTINCT FROM 'ok' OR ordinary_id IS NULL OR ordinary_id=paid_operation
 THEN RAISE EXCEPTION 'Independent ordinary transfer fixture failed'; END IF;
 retry:=public.mwd_pay_merchant_demo(v_request);
 history:=public.mwd_history_demo();
 SELECT coalesce(bool_or((entry.item->>'is_merchant_payment')::boolean),false) INTO misclassified
 FROM jsonb_array_elements(history) AS entry(item) WHERE entry.item->>'id'=ordinary_id::text;
 RESET ROLE;
 IF (SELECT count(*) FROM public.mwd_operations o WHERE o.request_id=v_request)<>2
 THEN RAISE EXCEPTION 'Expected two distinct synthetic postings'; END IF;
 IF retry->>'status' IS DISTINCT FROM 'already_processed' OR NOT misclassified
 THEN RAISE EXCEPTION 'Known baseline behavior changed; review and replace diagnostic with secure acceptance'; END IF;
 RAISE WARNING 'KNOWN DESIGN GAP REPRODUCED: commercial receipt attribution is not bound to a unique settlement operation; no real funds';
END $probe$;
ROLLBACK;
