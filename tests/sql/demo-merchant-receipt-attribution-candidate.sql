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

-- LEGACY_QUARANTINE_ALTERNATIVE: isolated alternative, not a migration.
-- Null receipt classification means unverified, not an ordinary transfer.
-- Do not deploy until UI handling and the historical policy are approved.
BEGIN;
SET LOCAL lock_timeout='2s';
DO $probe$
DECLARE a constant uuid:='f1a00000-0000-4000-8000-000000000001';
 b constant uuid:='f1a00000-0000-4000-8000-000000000002';
 c constant uuid:='f1a00000-0000-4000-8000-000000000003';
 v_request constant uuid:='f1a00000-0000-4000-8000-000000000011'; merchant_code text; payment jsonb; ordinary jsonb;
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
 PERFORM set_config('request.jwt.claim.sub',c::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',c,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 ordinary:=public.mwd_transfer_demo(merchant_code,100,v_request);
 RESET ROLE;
 IF ordinary->>'status' IS DISTINCT FROM 'ok' THEN RAISE EXCEPTION 'Legacy collision fixture failed'; END IF;
 IF (SELECT status FROM public.mwd_payment_requests WHERE id=v_request) IS DISTINCT FROM 'paid'
 THEN RAISE EXCEPTION 'Legacy paid fixture missing'; END IF;
END $probe$;

-- CANDIDATE ONLY. Requires outer transaction in disposable PostgreSQL; never deploy.
DO $guard$
BEGIN
 IF current_database()<>'mwd_demo_isolated' OR
 (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM 'MWD_DISPOSABLE_CONCURRENCY_TEST_ONLY'
 THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
 IF EXISTS(SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM false)
 THEN RAISE EXCEPTION 'REAL_PAYMENTS_MUST_BE_DISABLED'; END IF;
 -- Never infer the historical payer from a coincident reference, amount or destination.
 -- Freeze existing request writes before checking for legacy paid rows.
 LOCK TABLE public.mwd_payment_requests IN SHARE ROW EXCLUSIVE MODE;
 -- Alternative: freeze paid request identities, never infer a historical payer.
END $guard$;
CREATE TABLE mwd_finance_private.demo_merchant_legacy_unverified(
 payment_id uuid PRIMARY KEY REFERENCES public.mwd_payment_requests(id)
);
ALTER TABLE mwd_finance_private.demo_merchant_legacy_unverified ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mwd_finance_private.demo_merchant_legacy_unverified FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO mwd_finance_private.demo_merchant_legacy_unverified(payment_id)
 SELECT id FROM public.mwd_payment_requests WHERE status='paid';
CREATE TABLE mwd_finance_private.demo_merchant_settlements(
 payment_id uuid PRIMARY KEY REFERENCES public.mwd_payment_requests(id),
 operation_id uuid NOT NULL UNIQUE REFERENCES public.mwd_operations(id)
);
ALTER TABLE mwd_finance_private.demo_merchant_settlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mwd_finance_private.demo_merchant_settlements FROM PUBLIC,anon,authenticated,service_role;
create or replace function public.mwd_pay_merchant_demo(p_payment_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := auth.uid(); v_request public.mwd_payment_requests%rowtype; v_code text; v_result jsonb;
begin
 if v_actor is null then raise exception 'Debes iniciar sesion'; end if;
 if p_payment_id is null then raise exception 'Solicitud invalida'; end if;
 select * into v_request from public.mwd_payment_requests where id=p_payment_id for update;
 if not found then raise exception 'Solicitud no disponible'; end if;
 if v_request.merchant_user_id=v_actor then raise exception 'No puedes pagarte a ti mismo'; end if;
 if v_request.currency_code <> 'MWD' then raise exception 'Solo pagos de prueba'; end if;
 if v_request.status = 'paid' then
   if exists(select 1 from mwd_finance_private.demo_merchant_settlements s
     join public.mwd_operations o on o.id=s.operation_id
     where s.payment_id=p_payment_id and o.actor_id=v_actor and o.source_user_id=v_actor
       and o.kind='transfer' and o.request_id=p_payment_id
       and o.destination_user_id=v_request.merchant_user_id and o.amount_cents=v_request.amount_cents) then
     return jsonb_build_object('status','already_processed','payment_id',p_payment_id);
   end if;
   raise exception 'Solicitud ya pagada';
 end if;
 if v_request.status <> 'pending' then raise exception 'Solicitud no disponible'; end if;
 select account_code into v_code from public.mwd_wallets where user_id=v_request.merchant_user_id;
 if v_code is null then raise exception 'Comercio sin billetera de prueba'; end if;
 v_result := public.mwd_transfer_demo(v_code,v_request.amount_cents,p_payment_id);
 if v_result->>'status' IS DISTINCT FROM 'ok' then
   raise exception 'Identificador ya usado para una transferencia distinta';
 end if;
 insert into mwd_finance_private.demo_merchant_settlements(payment_id,operation_id)
 values(p_payment_id,(v_result->>'operation_id')::uuid);
 update public.mwd_payment_requests set status='paid' where id=p_payment_id;
 return jsonb_build_object('status','ok','payment_id',p_payment_id,'transfer',v_result);
end $$;
create or replace function public.mwd_history_demo()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when auth.uid() is null then
    '[]'::jsonb
  else coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', h.id,
    'kind', h.kind,
    'source_user_id', h.source_user_id,
    'destination_user_id', h.destination_user_id,
    'amount_cents', h.amount_cents,
    'created_at', h.created_at,
    'is_merchant_payment', h.is_merchant_payment
  ) order by h.created_at desc), '[]'::jsonb)
  end
  from (
    select o.id, o.kind, o.source_user_id, o.destination_user_id, o.amount_cents, o.created_at,
      case when exists (
        select 1 from mwd_finance_private.demo_merchant_settlements s
        join public.mwd_payment_requests p on p.id=s.payment_id
        where s.operation_id=o.id and o.kind='transfer' and p.id = o.request_id
          and p.merchant_user_id = o.destination_user_id
          and p.amount_cents = o.amount_cents
          and p.status = 'paid'
      ) then true
      when exists (
        select 1 from mwd_finance_private.demo_merchant_legacy_unverified l
        join public.mwd_payment_requests p on p.id=l.payment_id
        where p.id=o.request_id and o.kind='transfer'
          and p.merchant_user_id=o.destination_user_id
          and p.amount_cents=o.amount_cents and p.status='paid'
      ) then null::boolean else false end as is_merchant_payment
    from public.mwd_operations o
    where auth.uid() is not null
      and (o.source_user_id = auth.uid() or o.destination_user_id = auth.uid())
    order by o.created_at desc
    limit 50
  ) h
$$;


-- Explicitly versioned read contract for a future Android revision.
-- Never make a client infer historical classification from a boolean.
CREATE FUNCTION public.mwd_history_receipts_v2_demo()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $receipt_v2$
 SELECT coalesce(jsonb_agg(
  (e.item-'is_merchant_payment') || jsonb_build_object('receipt_status',
   CASE e.item->'is_merchant_payment'
    WHEN 'true'::jsonb THEN 'merchant_verified'
    WHEN 'false'::jsonb THEN 'ordinary'
    ELSE 'legacy_unverified' END)
  ORDER BY e.ordinality),'[]'::jsonb)
 FROM jsonb_array_elements(public.mwd_history_demo()) WITH ORDINALITY AS e(item,ordinality)
 WHERE auth.uid() IS NOT NULL
$receipt_v2$;
REVOKE ALL ON FUNCTION public.mwd_history_receipts_v2_demo() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mwd_history_receipts_v2_demo() TO authenticated;

DO $legacy_alternative$
DECLARE a constant uuid:='f1a00000-0000-4000-8000-000000000001';
 b constant uuid:='f1a00000-0000-4000-8000-000000000002';
 c constant uuid:='f1a00000-0000-4000-8000-000000000003';
 old_id constant uuid:='f1a00000-0000-4000-8000-000000000011';
 fresh_id uuid:=gen_random_uuid(); u uuid; h jsonb; v2 jsonb; r jsonb; rejected boolean; before_a bigint; before_b bigint; before_c bigint; new_operation uuid;
BEGIN
 IF (SELECT count(*) FROM mwd_finance_private.demo_merchant_legacy_unverified WHERE payment_id=old_id)<>1
 OR EXISTS(SELECT 1 FROM mwd_finance_private.demo_merchant_settlements)
 OR (SELECT status FROM public.mwd_payment_requests WHERE id=old_id) IS DISTINCT FROM 'paid'
 THEN RAISE EXCEPTION 'Legacy settlement was inferred or changed'; END IF;
 SELECT balance_cents INTO STRICT before_a FROM public.mwd_wallets WHERE user_id=a;
 SELECT balance_cents INTO STRICT before_b FROM public.mwd_wallets WHERE user_id=b;
 SELECT balance_cents INTO STRICT before_c FROM public.mwd_wallets WHERE user_id=c;
 FOREACH u IN ARRAY ARRAY[a,b,c] LOOP
  PERFORM set_config('request.jwt.claim.sub',u::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  h:=public.mwd_history_demo();
  v2:=public.mwd_history_receipts_v2_demo();
  RESET ROLE;
  IF (SELECT count(*) FROM jsonb_array_elements(h) e(item)
      JOIN public.mwd_operations o ON o.id=(item->>'id')::uuid
      WHERE o.request_id=old_id AND item->'is_merchant_payment'='null'::jsonb)
      <> (CASE WHEN u=b THEN 2 ELSE 1 END)
  THEN RAISE EXCEPTION 'Legacy history was assigned or lost'; END IF;
  IF jsonb_array_length(v2)<>jsonb_array_length(h)
  OR (SELECT count(*) FROM jsonb_array_elements(v2) e(item)
      JOIN public.mwd_operations o ON o.id=(item->>'id')::uuid
      WHERE o.request_id=old_id AND item->>'receipt_status'='legacy_unverified')
     <> (CASE WHEN u=b THEN 2 ELSE 1 END)
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(v2) e(item)
     WHERE item ? 'is_merchant_payment' OR item->>'receipt_status' NOT IN ('merchant_verified','ordinary','legacy_unverified')
       OR item->>'receipt_status' IS NULL
       OR NOT EXISTS(SELECT 1 FROM public.mwd_operations o WHERE o.id=(item->>'id')::uuid AND (o.source_user_id=u OR o.destination_user_id=u)))
  THEN RAISE EXCEPTION 'Versioned history lost classification or ownership'; END IF;
  IF u<>b THEN
   rejected:=false;
   SET LOCAL ROLE authenticated;
   BEGIN
    PERFORM public.mwd_pay_merchant_demo(old_id);
   EXCEPTION WHEN raise_exception THEN
    IF SQLERRM IS DISTINCT FROM 'Solicitud ya pagada' THEN RAISE; END IF;
    rejected:=true;
   END;
   RESET ROLE;
   IF NOT rejected THEN RAISE EXCEPTION 'Legacy receipt replay accepted'; END IF;
  END IF;
 END LOOP;
 IF (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=a) IS DISTINCT FROM before_a
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=b) IS DISTINCT FROM before_b
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=c) IS DISTINCT FROM before_c
 OR (SELECT count(*) FROM public.mwd_operations WHERE request_id=old_id)<>2
 THEN RAISE EXCEPTION 'Legacy retry changed financial state'; END IF;
 INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents) VALUES(fresh_id,b,100);
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 r:=public.mwd_pay_merchant_demo(fresh_id);
 IF r->>'status' IS DISTINCT FROM 'ok' THEN RAISE EXCEPTION 'New payment failed'; END IF;
 new_operation:=(r->'transfer'->>'operation_id')::uuid;
 IF public.mwd_pay_merchant_demo(fresh_id)->>'status' IS DISTINCT FROM 'already_processed'
 THEN RAISE EXCEPTION 'New payment retry failed'; END IF;
 h:=public.mwd_history_demo();
 v2:=public.mwd_history_receipts_v2_demo();
 RESET ROLE;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(h) e(item) WHERE item->>'id'=new_operation::text AND item->'is_merchant_payment'='true'::jsonb)
 OR (SELECT operation_id FROM mwd_finance_private.demo_merchant_settlements WHERE payment_id=fresh_id) IS DISTINCT FROM new_operation
 OR (SELECT count(*) FROM mwd_finance_private.demo_merchant_settlements)<>1
 OR (SELECT count(*) FROM mwd_finance_private.demo_merchant_legacy_unverified)<>1
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=a) IS DISTINCT FROM before_a-100
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=b) IS DISTINCT FROM before_b+100
 OR (SELECT balance_cents FROM public.mwd_wallets WHERE user_id=c) IS DISTINCT FROM before_c
 OR (SELECT count(*) FROM public.mwd_operations WHERE request_id=fresh_id)<>1
 THEN RAISE EXCEPTION 'New receipt failed or changed historical state'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v2) e(item)
   WHERE item->>'id'=new_operation::text AND item->>'receipt_status'='merchant_verified')
 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v2) e(item)
   JOIN public.mwd_operations o ON o.id=(item->>'id')::uuid
   WHERE o.request_id=old_id AND item->>'receipt_status'='legacy_unverified')
 OR has_function_privilege('anon','public.mwd_history_receipts_v2_demo()','EXECUTE')
 OR has_function_privilege('service_role','public.mwd_history_receipts_v2_demo()','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.mwd_history_receipts_v2_demo()','EXECUTE')
 THEN RAISE EXCEPTION 'Versioned history receipt or privileges mismatch'; END IF;
 IF has_table_privilege('anon','mwd_finance_private.demo_merchant_legacy_unverified','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('authenticated','mwd_finance_private.demo_merchant_legacy_unverified','SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('service_role','mwd_finance_private.demo_merchant_legacy_unverified','SELECT,INSERT,UPDATE,DELETE')
 THEN RAISE EXCEPTION 'Legacy quarantine permissions exposed'; END IF;
 RAISE NOTICE 'PASS versioned history: explicit classifications, ownership and restricted RPC';
 RAISE NOTICE 'PASS alternative: legacy ambiguity preserved without assigning receipts, no replay debit, new payment exact and idempotent';
END $legacy_alternative$;
ROLLBACK;
