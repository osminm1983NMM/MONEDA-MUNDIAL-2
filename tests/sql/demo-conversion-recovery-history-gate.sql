-- DEMO: historical confirmations and expiry. Locks require a read/write transaction;
-- no new quotes or successful first confirmations; rollback even on success.
BEGIN;
SET LOCAL lock_timeout='2s';
DO $gate$
DECLARE q record; a uuid; j jsonb; oid uuid; executed_n int:=0; expired_n int:=0; missing_id uuid:=gen_random_uuid(); probe uuid; expected jsonb;
 expected_history jsonb; actual_history jsonb; own_coin bigint; own_stable bigint; own_count integer; wallets_checked integer:=0;
BEGIN
 IF EXISTS(SELECT 1 FROM mwd_swap_private.demo_quotes WHERE id=missing_id) THEN RAISE EXCEPTION 'Negative fixture collision'; END IF;
 FOR q IN SELECT * FROM mwd_swap_private.demo_quotes WHERE status='executed' OR (status='quoted' AND expires_at<=clock_timestamp()) LOOP
  SELECT id INTO oid FROM mwd_swap_private.demo_conversions WHERE quote_id=q.id;
  PERFORM set_config('request.jwt.claim.sub',q.user_id::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',q.user_id,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  j:=public.mwd_conversion_reconcile_demo(q.id);
  IF j->>'realPaymentsEnabled' IS DISTINCT FROM 'false' OR j->>'quoteId' IS DISTINCT FROM q.id::text OR (j->>'amountOutMicro')::bigint IS DISTINCT FROM q.amount_out_micro THEN RAISE EXCEPTION 'Recovery mismatch'; END IF;
  expected:=jsonb_build_object('mode','sandbox_only','realPaymentsEnabled',false,'status',CASE WHEN q.status='executed' THEN 'executed' ELSE 'expired' END,'quoteId',q.id,'fromAsset',q.from_asset,'toAsset',q.to_asset,'amountInMicro',q.amount_in_micro,'amountOutMicro',q.amount_out_micro,'feeOutMicro',q.fee_out_micro,'conversionId',oid);
  IF j IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Conversion recovery projection changed'; END IF;
  IF q.status='executed' THEN
   IF oid IS NULL OR j->>'status' IS DISTINCT FROM 'executed' OR j->>'conversionId' IS DISTINCT FROM oid::text THEN RAISE EXCEPTION 'Executed recovery mismatch'; END IF;
   j:=public.mwd_conversion_confirm_demo(q.id);
   IF j->>'status' IS DISTINCT FROM 'already_processed' OR j->>'conversionId' IS DISTINCT FROM oid::text OR j->>'realPaymentsEnabled' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Repeated confirmation mismatch'; END IF;
   executed_n:=executed_n+1;
  ELSE
   IF oid IS NOT NULL OR j->>'status' IS DISTINCT FROM 'expired' OR j->>'conversionId' IS NOT NULL THEN RAISE EXCEPTION 'Expiry recovery mismatch'; END IF;
   BEGIN
    PERFORM public.mwd_conversion_confirm_demo(q.id);
    RAISE EXCEPTION 'Expired quote accepted';
   EXCEPTION WHEN invalid_parameter_value THEN NULL;
   END;
   expired_n:=expired_n+1;
  END IF;
  RESET ROLE;
  SELECT user_id INTO a FROM public.mwd_wallets WHERE user_id<>q.user_id LIMIT 1;
  IF a IS NULL THEN RAISE EXCEPTION 'Missing foreign fixture'; END IF;
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  FOREACH probe IN ARRAY ARRAY[q.id,missing_id] LOOP
   BEGIN
    PERFORM public.mwd_conversion_reconcile_demo(probe);
    RAISE EXCEPTION 'Foreign or unknown reconciliation accepted';
   EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM IS DISTINCT FROM 'Referencia no disponible' THEN RAISE; END IF;
   END;
   BEGIN
    PERFORM public.mwd_conversion_confirm_demo(probe);
    RAISE EXCEPTION 'Foreign or unknown confirmation accepted';
   EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM IS DISTINCT FROM 'Cotización no disponible' THEN RAISE; END IF;
   END;
  END LOOP;
  RESET ROLE;
 END LOOP;
 -- Verify the actual customer-facing conversion wallet, not only order recovery.
 FOR a IN SELECT user_id FROM public.mwd_wallets ORDER BY user_id LOOP
  SELECT balance_micro INTO STRICT own_coin FROM mwd_swap_private.demo_balances WHERE user_id=a AND asset_code='COIN';
  SELECT balance_micro INTO STRICT own_stable FROM mwd_swap_private.demo_balances WHERE user_id=a AND asset_code='STABLE';
  SELECT count(*)::integer,coalesce(jsonb_object_agg(h.id::text,jsonb_build_object(
   'id',h.id,'fromAsset',h.from_asset,'toAsset',h.to_asset,
   'amountInMicro',h.amount_in_micro,'amountOutMicro',h.amount_out_micro,
   'feeOutMicro',h.fee_out_micro,'priceSnapshot',h.stable_per_coin,'settledAt',h.settled_at
  )),'{}'::jsonb) INTO own_count,expected_history
  FROM mwd_swap_private.demo_conversions h WHERE h.user_id=a;
  IF own_count<1 OR own_count>20 THEN RAISE EXCEPTION 'Conversion history fixtures outside coverage'; END IF;
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  j:=public.mwd_conversion_wallet_demo();
  IF jsonb_typeof(j->'history') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid conversion history array'; END IF;
  IF j-'history' IS DISTINCT FROM jsonb_build_object('mode','sandbox_only','realPaymentsEnabled',false,
   'marketRateConnected',false,'stableBackedByReserves',false,'coinMicro',own_coin,'stableMicro',own_stable)
  THEN RAISE EXCEPTION 'Conversion wallet projection or balance mismatch'; END IF;
  IF jsonb_array_length(j->'history')<>own_count OR EXISTS(
   SELECT 1 FROM jsonb_array_elements(j->'history') AS entry(item)
   WHERE jsonb_typeof(entry.item) IS DISTINCT FROM 'object' OR entry.item->>'id' IS NULL)
  THEN RAISE EXCEPTION 'Conversion history cardinality or item mismatch'; END IF;
  SELECT coalesce(jsonb_object_agg(entry.item->>'id',entry.item),'{}'::jsonb)
  INTO actual_history FROM jsonb_array_elements(j->'history') AS entry(item);
  IF actual_history IS DISTINCT FROM expected_history THEN RAISE EXCEPTION 'Conversion history exact projection mismatch'; END IF;
  RESET ROLE;
  wallets_checked:=wallets_checked+1;
 END LOOP;
 IF wallets_checked<>2 THEN RAISE EXCEPTION 'Incomplete conversion wallet isolation coverage'; END IF;
 RAISE NOTICE 'PASS conversion wallet exact balances, flags and history for both identities';
 IF executed_n=0 OR expired_n=0 THEN RAISE EXCEPTION 'Missing executed or expired fixture'; END IF;
 RAISE NOTICE 'PASS conversion privacy: exact projection and equivalent foreign/unknown denials (% executed, % expired)',executed_n,expired_n;
END $gate$;
SELECT count(*) FILTER(WHERE status='executed') AS executed_checked,count(*) FILTER(WHERE status='quoted' AND expires_at<=clock_timestamp()) AS expired_checked FROM mwd_swap_private.demo_quotes;
ROLLBACK;

-- Additional candidate rehearsal only. The candidate and artificial delay
-- never persist; this is not a production migration or a real lock test.
BEGIN;
SET LOCAL statement_timeout='20s';
SET LOCAL lock_timeout='2s';
DO $guard$
BEGIN
 IF current_database()<>'mwd_demo_isolated' OR
 (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM 'MWD_DISPOSABLE_CONCURRENCY_TEST_ONLY'
 THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
 IF (SELECT count(*) FROM auth.users)<>2 OR
 (SELECT count(*) FROM auth.users WHERE ((id='f1a00000-0000-4000-8000-000000000001' AND email='fixture-a@example.invalid') OR (id='f1a00000-0000-4000-8000-000000000002' AND email='fixture-b@example.invalid')) AND coalesce(encrypted_password,'')='')<>2
 THEN RAISE EXCEPTION 'SYNTHETIC_FIXTURES_REQUIRED'; END IF;
 IF EXISTS(SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM false)
 THEN RAISE EXCEPTION 'REAL_PAYMENTS_MUST_BE_DISABLED'; END IF;
END $guard$;
-- This test-only trigger runs before the existing policy trigger and
-- simulates elapsed time after the RPC's first expiry check.
CREATE FUNCTION mwd_swap_private.test_delay_conversion_expiry()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $delay$
DECLARE deadline timestamptz;
BEGIN
 SELECT expires_at INTO STRICT deadline FROM mwd_swap_private.demo_quotes WHERE id=NEW.quote_id;
 IF deadline<=clock_timestamp() THEN RAISE EXCEPTION 'Fixture expired before induced delay'; END IF;
 PERFORM pg_catalog.pg_sleep(greatest(0,extract(epoch FROM deadline-clock_timestamp()))::double precision+0.1);
 RETURN NEW;
END $delay$;
REVOKE ALL ON FUNCTION mwd_swap_private.test_delay_conversion_expiry() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER a00_test_delay_conversion_expiry BEFORE INSERT ON mwd_swap_private.demo_conversions
 FOR EACH ROW EXECUTE FUNCTION mwd_swap_private.test_delay_conversion_expiry();
-- Demonstrate the gap using the unchanged function; roll back its posting
-- in a subtransaction before testing the candidate.
DO $baseline$
DECLARE a constant uuid:='f1a00000-0000-4000-8000-000000000001'; q uuid; j jsonb; deadline timestamptz;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 j:=public.mwd_conversion_quote_demo('COIN',1000000,gen_random_uuid());
 RESET ROLE;
 q:=(j->>'quoteId')::uuid;
 UPDATE mwd_swap_private.demo_quotes SET expires_at=clock_timestamp()+interval '3 seconds' WHERE id=q RETURNING expires_at INTO deadline;
 BEGIN
  SET LOCAL ROLE authenticated;
  j:=public.mwd_conversion_confirm_demo(q);
  RESET ROLE;
  IF j->>'status' IS DISTINCT FROM 'ok' OR clock_timestamp()<=deadline THEN RAISE EXCEPTION 'Expected legacy expiry gap not reproduced'; END IF;
  RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='LEGACY_LATE_CONFIRMATION_REPRODUCED';
 EXCEPTION WHEN no_data_found THEN
  IF SQLERRM IS DISTINCT FROM 'LEGACY_LATE_CONFIRMATION_REPRODUCED' THEN RAISE; END IF;
 END;
 RESET ROLE;
 IF EXISTS(SELECT 1 FROM mwd_swap_private.demo_conversions WHERE quote_id=q)
 OR (SELECT status FROM mwd_swap_private.demo_quotes WHERE id=q) IS DISTINCT FROM 'quoted'
 THEN RAISE EXCEPTION 'Legacy diagnostic subtransaction not rolled back'; END IF;
 RAISE NOTICE 'PASS diagnostic: old confirmation accepted after induced expiry; posting rolled back';
END $baseline$;
-- Candidate: preserve the existing pause guard, then check the quote
-- again after acquiring the policy row lock, at conversion insertion.
CREATE OR REPLACE FUNCTION mwd_swap_private.reject_paused_conversion_demo()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $candidate$
DECLARE v_active boolean; v_expiry timestamptz;
BEGIN
 SELECT r.active INTO v_active FROM mwd_swap_private.demo_rates r WHERE r.id='sandbox_v1' FOR SHARE;
 IF v_active IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Simulador pausado: no se permiten conversiones ficticias' USING ERRCODE='55000';
 END IF;
 SELECT q.expires_at INTO v_expiry FROM mwd_swap_private.demo_quotes q
 WHERE q.id=NEW.quote_id AND q.user_id=NEW.user_id AND q.status='quoted';
 IF v_expiry IS NULL THEN RAISE EXCEPTION 'Cotización no disponible' USING ERRCODE='22023'; END IF;
 IF v_expiry<=clock_timestamp() THEN RAISE EXCEPTION 'Cotización vencida. Solicita otra.' USING ERRCODE='22023'; END IF;
 RETURN NEW;
END $candidate$;
DO $candidate_test$
DECLARE a constant uuid:='f1a00000-0000-4000-8000-000000000001'; q uuid; j jsonb;
 before_wallet jsonb; before_pool jsonb; before_journal bigint; before_conversions bigint; rejected boolean:=false;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 j:=public.mwd_conversion_quote_demo('COIN',1000000,gen_random_uuid());
 RESET ROLE;
 q:=(j->>'quoteId')::uuid;
 SELECT jsonb_object_agg(asset_code,balance_micro) INTO before_wallet FROM mwd_swap_private.demo_balances WHERE user_id=a;
 SELECT jsonb_object_agg(asset_code,balance_micro) INTO before_pool FROM mwd_swap_private.demo_pool;
 SELECT count(*) INTO before_journal FROM mwd_swap_private.demo_journal;
 SELECT count(*) INTO before_conversions FROM mwd_swap_private.demo_conversions;
 UPDATE mwd_swap_private.demo_quotes SET expires_at=clock_timestamp()+interval '3 seconds' WHERE id=q;
 SET LOCAL ROLE authenticated;
 BEGIN
  PERFORM public.mwd_conversion_confirm_demo(q);
 EXCEPTION WHEN invalid_parameter_value THEN
  IF SQLERRM IS DISTINCT FROM 'Cotización vencida. Solicita otra.' THEN RAISE; END IF;
  rejected:=true;
 END;
 RESET ROLE;
 IF NOT rejected OR (SELECT status FROM mwd_swap_private.demo_quotes WHERE id=q) IS DISTINCT FROM 'quoted'
 OR (SELECT executed_at FROM mwd_swap_private.demo_quotes WHERE id=q) IS NOT NULL
 OR (SELECT jsonb_object_agg(asset_code,balance_micro) FROM mwd_swap_private.demo_balances WHERE user_id=a) IS DISTINCT FROM before_wallet
 OR (SELECT jsonb_object_agg(asset_code,balance_micro) FROM mwd_swap_private.demo_pool) IS DISTINCT FROM before_pool
 OR (SELECT count(*) FROM mwd_swap_private.demo_journal)<>before_journal
 OR (SELECT count(*) FROM mwd_swap_private.demo_conversions)<>before_conversions
 THEN RAISE EXCEPTION 'Late conversion rejection changed financial state'; END IF;
 RAISE NOTICE 'PASS candidate: expired conversion rejected, wallet, pool, journal and quote unchanged';
END $candidate_test$;
-- Without artificial delay, a valid quote must still execute and its
-- original conversion must remain recoverable after quote expiry.
DROP TRIGGER a00_test_delay_conversion_expiry ON mwd_swap_private.demo_conversions;
DO $valid$
DECLARE a constant uuid:='f1a00000-0000-4000-8000-000000000001'; q uuid; j jsonb; first_id uuid;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 SET LOCAL ROLE authenticated;
 j:=public.mwd_conversion_quote_demo('COIN',1000000,gen_random_uuid()); q:=(j->>'quoteId')::uuid;
 j:=public.mwd_conversion_confirm_demo(q); first_id:=(j->>'conversionId')::uuid;
 RESET ROLE;
 IF j->>'status' IS DISTINCT FROM 'ok' OR first_id IS NULL THEN RAISE EXCEPTION 'Candidate rejected valid quote'; END IF;
 UPDATE mwd_swap_private.demo_quotes SET expires_at=clock_timestamp()-interval '1 second' WHERE id=q;
 SET LOCAL ROLE authenticated;
 j:=public.mwd_conversion_confirm_demo(q);
 RESET ROLE;
 IF j->>'status' IS DISTINCT FROM 'already_processed' OR j->>'conversionId' IS DISTINCT FROM first_id::text
 OR (SELECT count(*) FROM mwd_swap_private.demo_conversions WHERE quote_id=q)<>1
 OR (SELECT count(*) FROM mwd_swap_private.demo_journal WHERE conversion_id=first_id)<>4
 THEN RAISE EXCEPTION 'Candidate broke idempotent recovery'; END IF;
 RAISE NOTICE 'PASS candidate: valid conversion and expired executed retry with four journal entries';
END $valid$;
ROLLBACK;
