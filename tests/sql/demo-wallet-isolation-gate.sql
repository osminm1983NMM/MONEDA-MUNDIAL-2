-- Read-only DEMO RLS check using two simulated authenticated identities.
-- Verify exact own history membership in both directions, not merely counts.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
DO $gate$
DECLARE a uuid; b uuid; actor uuid; expected_ids uuid[]; actual_ids uuid[];
 expected_balance bigint; actual_balance bigint; checked integer:=0;
BEGIN
 SELECT user_id INTO a FROM public.mwd_wallets ORDER BY user_id LIMIT 1;
 SELECT user_id INTO b FROM public.mwd_wallets WHERE user_id<>a ORDER BY user_id LIMIT 1;
 IF a IS NULL OR b IS NULL THEN RAISE EXCEPTION 'Two wallets required'; END IF;
 FOREACH actor IN ARRAY ARRAY[a,b] LOOP
  SELECT balance_cents INTO STRICT expected_balance FROM public.mwd_wallets WHERE user_id=actor;
  SELECT coalesce(array_agg(id ORDER BY id),ARRAY[]::uuid[]) INTO expected_ids
   FROM public.mwd_operations WHERE source_user_id=actor OR destination_user_id=actor;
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
  RESET ROLE;
  checked:=checked+1;
 END LOOP;
 IF checked<>2 THEN RAISE EXCEPTION 'Incomplete bidirectional coverage'; END IF;
 RAISE NOTICE 'PASS bidirectional wallet isolation and exact history membership (2 identities)';
END $gate$;
ROLLBACK;
