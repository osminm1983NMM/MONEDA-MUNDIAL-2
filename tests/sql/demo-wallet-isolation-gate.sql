-- Read-only DEMO RLS check using two simulated authenticated identities.
-- Verify exact own history membership in both directions, not merely counts.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
DO $gate$
DECLARE a uuid; b uuid; actor uuid; expected_ids uuid[]; actual_ids uuid[];
 expected_balance bigint; actual_balance bigint; checked integer:=0;
 expected_history jsonb; history jsonb; actual_history jsonb; expected_length integer;
BEGIN
 SELECT user_id INTO a FROM public.mwd_wallets ORDER BY user_id LIMIT 1;
 SELECT user_id INTO b FROM public.mwd_wallets WHERE user_id<>a ORDER BY user_id LIMIT 1;
 IF a IS NULL OR b IS NULL THEN RAISE EXCEPTION 'Two wallets required'; END IF;
 FOREACH actor IN ARRAY ARRAY[a,b] LOOP
  SELECT balance_cents INTO STRICT expected_balance FROM public.mwd_wallets WHERE user_id=actor;
  SELECT coalesce(array_agg(id ORDER BY id),ARRAY[]::uuid[]) INTO expected_ids
   FROM public.mwd_operations WHERE source_user_id=actor OR destination_user_id=actor;
  -- The disposable fixtures contain fewer than 50 operations per identity.
  -- Compare exact fields and membership, independent of tied timestamps.
  IF cardinality(expected_ids)>50 THEN RAISE EXCEPTION 'History fixture exceeds projection limit'; END IF;
  SELECT coalesce(jsonb_object_agg(h.id::text,jsonb_build_object(
   'id',h.id,'kind',h.kind,'source_user_id',h.source_user_id,'destination_user_id',h.destination_user_id,
   'amount_cents',h.amount_cents,'created_at',h.created_at,
   'is_merchant_payment',EXISTS(SELECT 1 FROM public.mwd_payment_requests p
    WHERE p.id=h.request_id AND p.merchant_user_id=h.destination_user_id
     AND p.amount_cents=h.amount_cents AND p.status='paid'))),'{}'::jsonb),count(*)::integer
  INTO expected_history,expected_length
  FROM public.mwd_operations h WHERE h.source_user_id=actor OR h.destination_user_id=actor;
  PERFORM set_config('request.jwt.claim.sub',actor::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  IF (SELECT count(*) FROM public.mwd_wallets)<>1 OR
     EXISTS(SELECT 1 FROM public.mwd_wallets WHERE user_id IS DISTINCT FROM actor)
  THEN RAISE EXCEPTION 'Wallet isolation failure'; END IF;
  SELECT balance_cents INTO STRICT actual_balance FROM public.mwd_wallets WHERE user_id=actor;
  IF actual_balance IS DISTINCT FROM expected_balance THEN RAISE EXCEPTION 'Own wallet balance mismatch'; END IF;
  SELECT coalesce(array_agg(id ORDER BY id),ARRAY[]::uuid[]) INTO actual_ids FROM public.mwd_operations;
  IF actual_ids IS DISTINCT FROM expected_ids THEN RAISE EXCEPTION 'Exact history membership mismatch'; END IF;
  IF EXISTS(SELECT 1 FROM public.mwd_operations WHERE source_user_id IS DISTINCT FROM actor AND destination_user_id IS DISTINCT FROM actor)
  THEN RAISE EXCEPTION 'Foreign operation visible'; END IF;
  history:=public.mwd_history_demo();
  IF jsonb_typeof(history) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid history RPC projection'; END IF;
  IF jsonb_array_length(history)<>expected_length OR EXISTS(
    SELECT 1 FROM jsonb_array_elements(history) AS entry(item)
    WHERE jsonb_typeof(entry.item) IS DISTINCT FROM 'object' OR entry.item->>'id' IS NULL)
  THEN RAISE EXCEPTION 'History RPC cardinality or item mismatch'; END IF;
  SELECT coalesce(jsonb_object_agg(entry.item->>'id',entry.item),'{}'::jsonb)
  INTO actual_history FROM jsonb_array_elements(history) AS entry(item);
  IF actual_history IS DISTINCT FROM expected_history THEN RAISE EXCEPTION 'History RPC exact projection mismatch'; END IF;
  RESET ROLE;
  checked:=checked+1;
 END LOOP;
 IF checked<>2 THEN RAISE EXCEPTION 'Incomplete bidirectional coverage'; END IF;
 RAISE NOTICE 'PASS bidirectional wallet isolation and exact history membership and public RPC projection (2 identities)';
END $gate$;
ROLLBACK;
