-- Candidate acceptance: exact merchant settlement attribution, no real funds.
-- Disposable PostgreSQL only; all synthetic writes rolled back.
BEGIN;
\ir ../../database/replay/merchant-settlement-link-candidate.sql
SET LOCAL lock_timeout='2s';
DO $probe$
DECLARE a constant uuid:='f1a00000-0000-4000-8000-000000000001';
 b constant uuid:='f1a00000-0000-4000-8000-000000000002';
 c constant uuid:='f1a00000-0000-4000-8000-000000000003';
 v_request uuid:=gen_random_uuid(); merchant_code text; payment jsonb; ordinary jsonb;
 retry jsonb; history jsonb; ordinary_id uuid; paid_operation uuid; misclassified boolean; rejected boolean:=false; prior_request uuid:=gen_random_uuid();
 before_a bigint; before_b bigint; before_c bigint; checked_operations bigint;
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
 SELECT balance_cents INTO STRICT before_a FROM public.mwd_wallets WHERE user_id=a;
 SELECT balance_cents INTO STRICT before_b FROM public.mwd_wallets WHERE user_id=b;
 SELECT balance_cents INTO STRICT before_c FROM public.mwd_wallets WHERE user_id=c;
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
 BEGIN
  retry:=public.mwd_pay_merchant_demo(v_request);
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM IS DISTINCT FROM 'Solicitud ya pagada' THEN RAISE; END IF;
  rejected:=true;
 END;
 IF NOT rejected THEN RAISE EXCEPTION 'Foreign commercial receipt returned'; END IF;
 history:=public.mwd_history_demo();
 SELECT coalesce(bool_or((entry.item->>'is_merchant_payment')::boolean),false) INTO misclassified
 FROM jsonb_array_elements(history) AS entry(item) WHERE entry.item->>'id'=ordinary_id::text;
 RESET ROLE;
 IF (SELECT count(*) FROM public.mwd_operations o WHERE o.request_id=v_request)<>2
 THEN RAISE EXCEPTION 'Expected two distinct synthetic postings'; END IF;
 IF misclassified OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(history) AS e(item)
   WHERE item->>'id'=ordinary_id::text AND item->'is_merchant_payment'='false'::jsonb)
 THEN RAISE EXCEPTION 'Ordinary transfer missing or misclassified'; END IF;
 PERFORM set_config('request.jwt.claim.sub',b::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 history:=public.mwd_history_demo();
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(history) AS e(item)
    WHERE item->>'id'=paid_operation::text AND item->'is_merchant_payment'='true'::jsonb)
 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(history) AS e(item)
    WHERE item->>'id'=ordinary_id::text AND item->'is_merchant_payment'='false'::jsonb)
 THEN RAISE EXCEPTION 'Merchant history attribution incorrect'; END IF;
 RESET ROLE;
 IF (SELECT operation_id FROM mwd_finance_private.demo_merchant_settlements WHERE payment_id=v_request) IS DISTINCT FROM paid_operation
 THEN RAISE EXCEPTION 'Settlement link mismatch'; END IF;
 IF has_table_privilege('authenticated','mwd_finance_private.demo_merchant_settlements','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('anon','mwd_finance_private.demo_merchant_settlements','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('service_role','mwd_finance_private.demo_merchant_settlements','SELECT,INSERT,UPDATE,DELETE')
 THEN RAISE EXCEPTION 'Private settlement permissions exposed'; END IF;
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 IF public.mwd_pay_merchant_demo(v_request)->>'status' IS DISTINCT FROM 'already_processed'
 THEN RAISE EXCEPTION 'Actual payer retry failed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.mwd_history_demo()) AS e(item)
 WHERE item->>'id'=paid_operation::text AND item->>'is_merchant_payment'='true')
 THEN RAISE EXCEPTION 'Actual payer receipt missing'; END IF;
 RESET ROLE;
 INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents) VALUES(prior_request,b,100);
 SET LOCAL ROLE authenticated;
 ordinary:=public.mwd_transfer_demo(merchant_code,100,prior_request);
 rejected:=false;
 BEGIN
  PERFORM public.mwd_pay_merchant_demo(prior_request);
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM IS DISTINCT FROM 'Identificador ya usado para una transferencia distinta' THEN RAISE; END IF;
  rejected:=true;
 END;
 IF NOT rejected THEN RAISE EXCEPTION 'Prior ordinary transfer accepted as payment'; END IF;
 RESET ROLE;
 IF (SELECT status FROM public.mwd_payment_requests WHERE id=prior_request) IS DISTINCT FROM 'pending'
 OR EXISTS(SELECT 1 FROM mwd_finance_private.demo_merchant_settlements WHERE payment_id=prior_request)
 OR (SELECT count(*) FROM public.mwd_operations WHERE request_id=prior_request)<>1
 THEN RAISE EXCEPTION 'Prior transfer rejection changed settlement'; END IF;
 -- Validate the three actual movements inside this transaction, before rollback.
 -- A paid once and made one ordinary transfer; C made one ordinary transfer.
 IF (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=a) IS DISTINCT FROM before_a-200
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=b) IS DISTINCT FROM before_b+300
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=c) IS DISTINCT FROM before_c-100
 THEN RAISE EXCEPTION 'Candidate wallet conservation failed'; END IF;
 SELECT count(*) INTO checked_operations FROM (
   SELECT o.id
   FROM public.mwd_operations o
   LEFT JOIN mwd_finance_private.ledger_transactions t
     ON t.external_reference='mwd-demo-transfer:'||o.id::text
   LEFT JOIN mwd_finance_private.ledger_entries e ON e.transaction_id=t.id
   LEFT JOIN mwd_finance_private.ledger_accounts la ON la.id=e.account_id
   WHERE o.request_id IN(v_request,prior_request)
     AND o.actor_id IN(a,c) AND o.source_user_id=o.actor_id
     AND o.destination_user_id=b AND o.kind='transfer' AND o.amount_cents=100
   GROUP BY o.id,o.actor_id
   HAVING count(DISTINCT t.id)=1 AND count(e.id)=2
     AND bool_and(t.status='posted' AND t.currency_code='MWD' AND t.transaction_kind='wallet_transfer')
     AND count(*) FILTER (WHERE e.entry_side='debit' AND e.amount_minor=100
       AND la.owner_user_id=o.actor_id AND la.currency_code='MWD' AND la.account_type='customer_liability'
       AND la.account_code='MWD-DEMO-USER-'||o.actor_id::text)=1
     AND count(*) FILTER (WHERE e.entry_side='credit' AND e.amount_minor=100
       AND la.owner_user_id=b AND la.currency_code='MWD' AND la.account_type='customer_liability'
       AND la.account_code='MWD-DEMO-USER-'||b::text)=1
 ) verified;
 IF checked_operations<>3 OR (SELECT count(*) FROM public.mwd_operations WHERE request_id IN(v_request,prior_request))<>3
 OR (SELECT count(*) FROM mwd_finance_private.demo_merchant_settlements)<>1
 THEN RAISE EXCEPTION 'Candidate ledger attribution or duplicate posting mismatch'; END IF;
 RAISE NOTICE 'PASS candidate: unique merchant receipt, true payer retry, unrelated transfer excluded, prior transfer cannot settle request, exact wallet deltas and three balanced postings';
END $probe$;
ROLLBACK;
