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
