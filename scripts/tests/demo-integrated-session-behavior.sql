-- Manual differential behavioral checks; run INSIDE the integrated rehearsal,
-- after all three proposals and before its final ROLLBACK. Never run on hosted data.
-- Synthetic fixture contract (no actual account IDs, emails or credentials):
-- A and B each have a wallet and an exclusive contribution; A is owner, B is not.
-- A/B have live sessions; A also has an expired session. HN quote and country exist.
-- auth.uid()/auth.jwt() must honor request.jwt.claims. This is NOT a JWT signature test.
DO $fixture$
DECLARE a constant uuid:='00000000-0000-4000-8000-000000000001';
 b constant uuid:='00000000-0000-4000-8000-000000000002';
BEGIN
 IF current_database()<>'mwd_rls_fixture' OR inet_server_addr() IS NOT NULL
 OR shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()),'pg_database')
 IS DISTINCT FROM 'MWD_DISPOSABLE_RLS_FIXTURE_ONLY' THEN RAISE EXCEPTION 'Local fixture required'; END IF;
 IF (SELECT count(*) FROM pg_policies WHERE policyname='mwd_live_session_required' AND schemaname='public')<>6
 THEN RAISE EXCEPTION 'Integrated proposal not installed in transaction'; END IF;
 IF (SELECT count(*) FROM public.mwd_wallets WHERE user_id IN (a,b))<>2
 OR NOT EXISTS(SELECT 1 FROM public.mwd_operations WHERE source_user_id=a AND destination_user_id IS NULL)
 OR NOT EXISTS(SELECT 1 FROM public.mwd_operations WHERE source_user_id=b AND destination_user_id IS NULL)
 OR NOT EXISTS(SELECT 1 FROM public.mwd_admin_roles WHERE user_id=a AND role='owner')
 OR EXISTS(SELECT 1 FROM public.mwd_admin_roles WHERE user_id=b)
 OR NOT EXISTS(SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE origin_country='US' AND destination_country='HN' AND simulator_enabled)
 OR NOT EXISTS(SELECT 1 FROM mwd_finance_private.world_country_catalog WHERE country_code='HN')
 THEN RAISE EXCEPTION 'Incomplete synthetic fixture'; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001' AND user_id=a AND (not_after IS NULL OR not_after>statement_timestamp()))
 OR NOT EXISTS(SELECT 1 FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000002' AND user_id=b AND (not_after IS NULL OR not_after>statement_timestamp()))
 OR NOT EXISTS(SELECT 1 FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000003' AND user_id=a AND not_after<=statement_timestamp())
 OR EXISTS(SELECT 1 FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000099')
 THEN RAISE EXCEPTION 'Incomplete synthetic session fixture'; END IF;
END
$fixture$;
SET LOCAL ROLE authenticated;
DO $behavior$
DECLARE a constant uuid:='00000000-0000-4000-8000-000000000001';
 b constant uuid:='00000000-0000-4000-8000-000000000002';
 s_a constant text:='10000000-0000-4000-8000-000000000001';
 s_b constant text:='10000000-0000-4000-8000-000000000002';
 scenario record; h jsonb; q jsonb; c jsonb; n integer;
BEGIN
 IF current_user<>'authenticated' THEN RAISE EXCEPTION 'Wrong test role'; END IF;
 FOR scenario IN SELECT * FROM (VALUES
 ('live_a',a,s_a,false,true),
 ('live_b',b,s_b,false,true),
 ('expired',a,'10000000-0000-4000-8000-000000000003',false,false),
 ('missing_or_revoked',a,'10000000-0000-4000-8000-000000000099',false,false),
 ('wrong_owner',a,s_b,false,false),
 ('malformed',a,'invalid',false,false),
 ('anonymous_claim',a,s_a,true,false)
 ) AS x(label,actor,sid,anonymous,allowed)
 LOOP
  PERFORM set_config('request.jwt.claim.sub',scenario.actor::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',scenario.actor,'role','authenticated','session_id',scenario.sid,'is_anonymous',scenario.anonymous)::text,true);
  IF auth.uid() IS DISTINCT FROM scenario.actor OR auth.jwt()->>'session_id' IS DISTINCT FROM scenario.sid
  THEN RAISE EXCEPTION 'Fixture JWT adapter incompatible'; END IF;
  SELECT count(*) INTO n FROM public.mwd_wallets;
  IF n<>(CASE WHEN scenario.allowed THEN 1 ELSE 0 END)
  OR EXISTS(SELECT 1 FROM public.mwd_wallets WHERE user_id<>scenario.actor)
  THEN RAISE EXCEPTION 'Wallet visibility: %',scenario.label; END IF;
  IF EXISTS(SELECT 1 FROM public.mwd_operations WHERE source_user_id IS DISTINCT FROM scenario.actor AND destination_user_id IS DISTINCT FROM scenario.actor)
  OR (scenario.allowed AND NOT EXISTS(SELECT 1 FROM public.mwd_operations WHERE source_user_id=scenario.actor))
  OR (NOT scenario.allowed AND EXISTS(SELECT 1 FROM public.mwd_operations))
  THEN RAISE EXCEPTION 'Direct history visibility: %',scenario.label; END IF;
  IF EXISTS(SELECT 1 FROM public.mwd_admin_roles WHERE user_id<>scenario.actor)
  OR (NOT scenario.allowed AND EXISTS(SELECT 1 FROM public.mwd_admin_roles))
  OR (scenario.allowed AND scenario.actor=a AND NOT EXISTS(SELECT 1 FROM public.mwd_admin_roles WHERE role='owner'))
  THEN RAISE EXCEPTION 'Admin visibility: %',scenario.label; END IF;
  h:=public.mwd_history_demo();
  IF jsonb_typeof(h) IS DISTINCT FROM 'array'
  OR (NOT scenario.allowed AND h IS DISTINCT FROM '[]'::jsonb)
  OR (scenario.allowed AND (jsonb_array_length(h)=0 OR EXISTS(SELECT 1 FROM jsonb_array_elements(h) e WHERE e->>'source_user_id' IS DISTINCT FROM scenario.actor::text AND e->>'destination_user_id' IS DISTINCT FROM scenario.actor::text)))
  THEN RAISE EXCEPTION 'RPC history visibility: %',scenario.label; END IF;
  IF scenario.allowed THEN
   q:=public.mwd_quote_international_demo('HN',10000,'bank');
   c:=public.mwd_world_countries_demo();
   IF q->>'status' IS DISTINCT FROM 'simulation_only' OR q->>'realPaymentsEnabled' IS DISTINCT FROM 'false'
   OR (q ? 'costEstimateCents') IS DISTINCT FROM (scenario.actor=a)
   OR (q ? 'illustrativeMarginCents') IS DISTINCT FROM (scenario.actor=a)
   OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(c) e WHERE e->>'code'='HN' AND e->>'realPaymentsEnabled'='false')
   THEN RAISE EXCEPTION 'Quote/country contract: %',scenario.label; END IF;
  ELSE
   BEGIN
    PERFORM public.mwd_quote_international_demo('HN',10000,'bank');
    RAISE EXCEPTION 'Quote unexpectedly allowed: %',scenario.label;
   EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   BEGIN
    PERFORM public.mwd_world_countries_demo();
    RAISE EXCEPTION 'Countries unexpectedly allowed: %',scenario.label;
   EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END IF;
 END LOOP;
 -- Stored policy calls must work while direct name-based access stays denied.
 BEGIN
  EXECUTE 'SELECT mwd_pickup_private.has_live_reservation_session_v1()';
  RAISE EXCEPTION 'Private helper directly accessible';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$behavior$;
RESET ROLE;
-- No COMMIT or ROLLBACK here; the parent runner owns the transaction.
-- Remaining coverage: actual hosted revocation, banned/deleted user rows,
-- merchant/profile write paths, JWT verification and Android session behavior.
