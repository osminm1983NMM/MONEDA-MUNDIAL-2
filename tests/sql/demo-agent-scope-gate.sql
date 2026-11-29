-- Disposable synthetic database only: agent scope is informational, never payout authority.
BEGIN;
SET LOCAL lock_timeout='2s';
DO $gate$
DECLARE a constant uuid:='f1a00000-0000-4000-8000-000000000001';
 b constant uuid:='f1a00000-0000-4000-8000-000000000002';
 actor uuid; p uuid; i integer; expiry timestamptz:=clock_timestamp()+interval '7 days';
 j jsonb; expected jsonb; checked integer:=0;
BEGIN
 IF current_database()<>'mwd_demo_isolated' OR
 (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()) IS DISTINCT FROM 'MWD_DISPOSABLE_CONCURRENCY_TEST_ONLY'
 THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
 IF (SELECT count(*) FROM auth.users)<>2 OR
 (SELECT count(*) FROM auth.users WHERE ((id=a AND email='fixture-a@example.invalid') OR (id=b AND email='fixture-b@example.invalid')) AND coalesce(encrypted_password,'')='')<>2
 OR EXISTS(SELECT 1 FROM mwd_agents_private.demo_assignments)
 THEN RAISE EXCEPTION 'SYNTHETIC_FIXTURES_REQUIRED'; END IF;
 IF EXISTS(SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM false) THEN RAISE EXCEPTION 'REAL_PAYMENTS_MUST_BE_DISABLED'; END IF;
 -- Six partners: A active, B active, A suspended, A revoked, A expired, A archived.
 FOR i IN 1..6 LOOP
  INSERT INTO mwd_partners_private.partners(legal_name,partner_kind,country_code,review_status,created_by,updated_by)
  VALUES('Synthetic scope '||i,'agent_network','HN',CASE WHEN i=6 THEN 'archived' ELSE 'draft' END,a,a)
  RETURNING id INTO p;
  INSERT INTO mwd_agents_private.demo_assignments(user_id,partner_id,status,expires_at,created_by,updated_by)
  VALUES(CASE WHEN i=2 THEN b ELSE a END,p,
   CASE WHEN i=3 THEN 'suspended' WHEN i=4 THEN 'revoked' ELSE 'active' END,
   CASE WHEN i=5 THEN clock_timestamp()-interval '1 day' ELSE expiry END,a,a);
 END LOOP;
 FOREACH actor IN ARRAY ARRAY[a,b] LOOP
  expected:=jsonb_build_object('mode','demo_only','realPaymentsEnabled',false,'canPayCash',false,
   'scopes',jsonb_build_array(jsonb_build_object('partnerName',CASE WHEN actor=a THEN 'Synthetic scope 1' ELSE 'Synthetic scope 2' END,
   'country','HN','expiresAt',expiry,'readOnly',true,'canViewOrders',false,'canSimulatePickup',false)));
  PERFORM set_config('request.jwt.claim.sub',actor::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  j:=public.mwd_agent_my_scope_demo();
  IF j IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Agent scope projection or authorization mismatch'; END IF;
  RESET ROLE;
  checked:=checked+1;
 END LOOP;
 -- A valid role without an assigned identity receives no scope.
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 PERFORM set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
 SET LOCAL ROLE authenticated;
 IF public.mwd_agent_my_scope_demo() IS DISTINCT FROM jsonb_build_object('mode','demo_only','scopes','[]'::jsonb,'realPaymentsEnabled',false,'canPayCash',false)
 THEN RAISE EXCEPTION 'Unexpected unassigned scope'; END IF;
 RESET ROLE;
 IF checked<>2 THEN RAISE EXCEPTION 'Incomplete agent scope coverage'; END IF;
 RAISE NOTICE 'PASS agent scope: bilateral ownership, suspended/revoked/expired/archived excluded, no payout authority';
END $gate$;
ROLLBACK;
