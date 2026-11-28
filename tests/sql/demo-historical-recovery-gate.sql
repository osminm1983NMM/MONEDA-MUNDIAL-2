-- DEMO only: read-only historical operation recovery and cross-account privacy.
BEGIN TRANSACTION READ ONLY;
DO $gate$
DECLARE a uuid; ref uuid; oid uuid; k text; amount bigint; code text; foreign_actor uuid; j jsonb; expected uuid[]; checked integer:=0; blocked integer:=0; op record; missing_ref uuid:=gen_random_uuid(); lookup_code text; missing_code text:='MWD-0000000000000000'; pending jsonb; unknown jsonb;
BEGIN
 IF EXISTS(SELECT 1 FROM public.mwd_operations WHERE request_id=missing_ref) OR EXISTS(SELECT 1 FROM public.mwd_wallets WHERE account_code=missing_code) THEN RAISE EXCEPTION 'Negative fixture collision'; END IF;
 FOR op IN SELECT o.actor_id,o.request_id,o.id,o.kind,o.amount_cents,w.account_code FROM public.mwd_operations o LEFT JOIN public.mwd_wallets w ON w.user_id=o.destination_user_id WHERE o.kind IN ('transfer','contribution') AND o.source_user_id=o.actor_id LOOP
  a:=op.actor_id; ref:=op.request_id; oid:=op.id; k:=op.kind; amount:=op.amount_cents; code:=op.account_code;
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  j:=public.mwd_operation_status_demo(ref);
  IF j->>'status' IS DISTINCT FROM 'processed' OR j->>'operationId' IS DISTINCT FROM oid::text OR j->>'kind' IS DISTINCT FROM k OR (j->>'amountCents')::bigint IS DISTINCT FROM amount OR j->>'realPaymentsEnabled' IS DISTINCT FROM 'false' OR (k='transfer' AND j->>'recipientCode' IS DISTINCT FROM code) THEN RAISE EXCEPTION 'Own operation recovery mismatch'; END IF;
  -- Recovery by reference may expose only the documented own-operation fields.
  IF (SELECT array_agg(key ORDER BY key) FROM jsonb_object_keys(j) AS key) IS DISTINCT FROM ARRAY['amountCents','createdAt','kind','mode','operationId','realPaymentsEnabled','recipientCode','requestId','status']::text[] OR j->>'requestId' IS DISTINCT FROM ref::text OR j->>'mode' IS DISTINCT FROM 'sandbox_only' THEN RAISE EXCEPTION 'Own recovery projection changed'; END IF;
  RESET ROLE;
  SELECT w.account_code INTO STRICT lookup_code FROM public.mwd_wallets w WHERE w.user_id=a;
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  pending:=public.mwd_pending_recipient_check_demo(ref,lookup_code);
  IF pending IS DISTINCT FROM jsonb_build_object('status','processed','operationId',oid) THEN RAISE EXCEPTION 'Own pending recovery contract changed'; END IF;
  RESET ROLE;
  checked:=checked+1;
  SELECT w.user_id INTO foreign_actor FROM public.mwd_wallets w WHERE w.user_id<>a AND NOT EXISTS(SELECT 1 FROM public.mwd_operations o WHERE o.actor_id=w.user_id AND o.request_id=ref) ORDER BY w.user_id LIMIT 1;
  IF foreign_actor IS NULL THEN RAISE EXCEPTION 'Missing cross-account fixture'; END IF;
  PERFORM set_config('request.jwt.claim.sub',foreign_actor::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',foreign_actor,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  j:=public.mwd_operation_status_demo(ref);
  IF j IS DISTINCT FROM jsonb_build_object('mode','sandbox_only','realPaymentsEnabled',false,'status','unconfirmed','requestId',ref) THEN RAISE EXCEPTION 'Foreign operation leaked'; END IF;
  unknown:=public.mwd_operation_status_demo(missing_ref);
  IF unknown IS DISTINCT FROM (j || jsonb_build_object('requestId',missing_ref)) THEN RAISE EXCEPTION 'Foreign reference distinguishable from unknown'; END IF;
  pending:=public.mwd_pending_recipient_check_demo(ref,lookup_code);
  IF pending IS DISTINCT FROM jsonb_build_object('status','unconfirmed') OR pending IS DISTINCT FROM public.mwd_pending_recipient_check_demo(missing_ref,lookup_code) THEN RAISE EXCEPTION 'Foreign pending reference leaked'; END IF;
  pending:=public.mwd_pending_recipient_check_demo(ref,missing_code);
  IF pending IS DISTINCT FROM jsonb_build_object('status','invalid_recipient') OR pending IS DISTINCT FROM public.mwd_pending_recipient_check_demo(missing_ref,missing_code) THEN RAISE EXCEPTION 'Foreign pending reference leaked through invalid recipient'; END IF;
  RESET ROLE;
  blocked:=blocked+1;
 END LOOP;
 IF checked=0 OR blocked<>checked THEN RAISE EXCEPTION 'Recovery coverage incomplete'; END IF;
 RAISE NOTICE 'PASS recovery privacy: exact own projection and foreign/unknown equivalence across both lookup RPCs (% operations)',checked;
 FOR a IN SELECT user_id FROM public.mwd_wallets LOOP
  SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO expected FROM (SELECT id FROM public.mwd_operations WHERE source_user_id=a OR destination_user_id=a ORDER BY created_at DESC LIMIT 50) h;
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  j:=public.mwd_history_demo();
  IF jsonb_array_length(j)<>cardinality(expected) OR EXISTS(SELECT 1 FROM jsonb_array_elements(j) x WHERE NOT coalesce((x->>'id')::uuid=ANY(expected),false)) OR (SELECT count(DISTINCT x->>'id') FROM jsonb_array_elements(j) x)<>cardinality(expected) THEN RAISE EXCEPTION 'History coverage or privacy mismatch'; END IF;
  RESET ROLE;
 END LOOP;
END $gate$;
SELECT count(*) FILTER (WHERE kind IN ('transfer','contribution') AND source_user_id=actor_id) AS recoverable_operations,(SELECT count(*) FROM public.mwd_wallets) AS wallets_checked FROM public.mwd_operations;
ROLLBACK;
