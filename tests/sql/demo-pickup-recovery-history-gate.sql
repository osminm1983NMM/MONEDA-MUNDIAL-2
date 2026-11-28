-- DEMO: historical pickup privacy, retry and cancellation checks.
-- No new orders. Existing cancelled orders only for own cancellation retry.
BEGIN;
SET LOCAL lock_timeout='2s';
DO $gate$
DECLARE o record; a uuid; j jsonb; n int:=0; cancelled_n int:=0; missing_id uuid:=gen_random_uuid(); probe uuid; expected_ids uuid[]; x jsonb;
BEGIN
 IF EXISTS(SELECT 1 FROM mwd_pickup_private.demo_orders WHERE id=missing_id) THEN RAISE EXCEPTION 'Negative fixture collision'; END IF;
 FOR o IN SELECT id,sender_user_id,client_request_id,destination_country,amount_cents,status,expires_at FROM mwd_pickup_private.demo_orders LOOP
  PERFORM set_config('request.jwt.claim.sub',o.sender_user_id::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',o.sender_user_id,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  j:=public.mwd_pickup_create_demo(o.destination_country,o.amount_cents,o.client_request_id);
  IF j->>'status' IS DISTINCT FROM 'already_created' OR j->>'orderId' IS DISTINCT FROM o.id::text OR j->>'pickupCode' IS NOT NULL OR j->>'realPaymentsEnabled' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Pickup retry mismatch'; END IF;
  IF j IS DISTINCT FROM jsonb_build_object('status','already_created','orderId',o.id,'pickupCode',NULL::text,'expiresAt',o.expires_at,'realPaymentsEnabled',false) THEN RAISE EXCEPTION 'Pickup retry projection changed'; END IF;
  IF o.status='cancelled' THEN
   j:=public.mwd_pickup_cancel_demo(o.id);
   IF j->>'status' IS DISTINCT FROM 'already_cancelled' THEN RAISE EXCEPTION 'Cancelled retry mismatch'; END IF;
   cancelled_n:=cancelled_n+1;
  END IF;
  RESET ROLE;
  SELECT user_id INTO a FROM public.mwd_wallets WHERE user_id<>o.sender_user_id LIMIT 1;
  IF a IS NULL THEN RAISE EXCEPTION 'Missing foreign fixture'; END IF;
  SELECT coalesce(array_agg(id),ARRAY[]::uuid[]) INTO expected_ids FROM (SELECT id FROM mwd_pickup_private.demo_orders WHERE sender_user_id=a ORDER BY created_at DESC LIMIT 50) own_orders;
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  j:=public.mwd_pickup_my_orders_demo();
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(j) AS entry(item) WHERE entry.item->>'orderId'=o.id::text OR entry.item ? 'pickupCode' OR entry.item ? 'pickup_code_sha256') THEN RAISE EXCEPTION 'Foreign order or secret exposed'; END IF;
  IF jsonb_array_length(j)<>cardinality(expected_ids) OR (SELECT count(DISTINCT item->>'orderId') FROM jsonb_array_elements(j) item)<>cardinality(expected_ids) THEN RAISE EXCEPTION 'Pickup history coverage changed'; END IF;
  FOR x IN SELECT item FROM jsonb_array_elements(j) item LOOP
   IF NOT coalesce((x->>'orderId')::uuid=ANY(expected_ids),false) OR (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(x) k) IS DISTINCT FROM ARRAY['amountCents','createdAt','currency','destinationCountry','expiresAt','orderId','processedAt','status']::text[] THEN RAISE EXCEPTION 'Pickup history projection or ownership changed'; END IF;
  END LOOP;
  FOREACH probe IN ARRAY ARRAY[o.id,missing_id] LOOP
   BEGIN
    PERFORM public.mwd_pickup_cancel_demo(probe);
    RAISE EXCEPTION 'Foreign or unknown cancellation accepted';
   EXCEPTION WHEN invalid_parameter_value THEN
    IF SQLERRM IS DISTINCT FROM 'Orden de prueba no disponible' THEN RAISE; END IF;
   END;
  END LOOP;
  RESET ROLE;
  n:=n+1;
 END LOOP;
 IF n=0 OR cancelled_n=0 THEN RAISE EXCEPTION 'Missing historical fixtures'; END IF;
 RAISE NOTICE 'PASS pickup privacy: exact retry/history projections and equivalent foreign/unknown denials (% orders, % cancelled)',n,cancelled_n;
END $gate$;
SELECT count(*) AS orders_checked,count(*) FILTER(WHERE status='cancelled') AS cancelled_checked FROM mwd_pickup_private.demo_orders;
ROLLBACK;
