-- Called only inside the guarded differential rehearsal transaction.
-- No network, production accounts or real money. Requires the synthetic baseline.
DO $$ BEGIN
 IF current_database()<>'mwd_joint_session_differential_fixture'
 OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'joint-session-differential-20261210'
 OR to_regclass('pg_temp.mwd_three_expected') IS NULL
 THEN RAISE EXCEPTION 'DISPOSABLE_BASELINE_REQUIRED'; END IF;
END $$;
SET ROLE authenticated;
DO $valid$
DECLARE r record; actual_history jsonb; actual_quote jsonb; actual_countries jsonb;
BEGIN
 FOR r IN SELECT * FROM pg_temp.mwd_three_expected ORDER BY actor LOOP
  PERFORM set_config('fixture.user_id',r.actor,true);
  PERFORM set_config('fixture.jwt',r.jwt,true);
  actual_history:=public.mwd_history_demo();
  actual_quote:=public.mwd_quote_international_demo('HN',10000,'card');
  actual_countries:=public.mwd_world_countries_demo();
  IF actual_history IS DISTINCT FROM r.history OR actual_quote IS DISTINCT FROM r.quote
     OR actual_countries IS DISTINCT FROM r.countries
  THEN RAISE EXCEPTION 'VALID_SESSION_RESULT_CHANGED'; END IF;
  IF jsonb_array_length(actual_history)<>1
   OR actual_history->0->>'source_user_id' IS DISTINCT FROM r.actor
   OR actual_quote->>'realPaymentsEnabled' IS DISTINCT FROM 'false'
   OR actual_countries->0->>'realPaymentsEnabled' IS DISTINCT FROM 'false'
  THEN RAISE EXCEPTION 'IDENTITY_OR_SANDBOX_MISMATCH'; END IF;
  IF (actual_quote ? 'costEstimateCents') IS DISTINCT FROM (r.actor='00000000-0000-4000-8000-000000000001')
   OR (actual_quote ? 'illustrativeMarginCents') IS DISTINCT FROM (r.actor='00000000-0000-4000-8000-000000000001')
  THEN RAISE EXCEPTION 'OWNER_COST_VISIBILITY_CHANGED'; END IF;
 END LOOP;
END $valid$;
RESET ROLE;
-- Revocation is synthetic and belongs to the transaction that will roll back.
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
DO $invalid$
DECLARE claims text;
BEGIN
 PERFORM set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',true);
 FOREACH claims IN ARRAY ARRAY[
  '{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',
  '{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"}',
  '{"role":"authenticated","is_anonymous":true,"session_id":"10000000-0000-4000-8000-000000000002"}',
  '{"role":"authenticated","is_anonymous":false}'
 ] LOOP
  PERFORM set_config('fixture.jwt',claims,true);
  BEGIN PERFORM public.mwd_history_demo(); RAISE EXCEPTION 'INVALID_HISTORY_ACCEPTED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.mwd_quote_international_demo('HN',10000,'card'); RAISE EXCEPTION 'INVALID_QUOTE_ACCEPTED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.mwd_world_countries_demo(); RAISE EXCEPTION 'INVALID_COUNTRY_ACCEPTED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
 -- Revoking A must not invalidate B or expose A's history or owner-only costs.
 PERFORM set_config('fixture.user_id','00000000-0000-4000-8000-000000000002',true);
 PERFORM set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"}',true);
 IF public.mwd_history_demo() IS DISTINCT FROM (SELECT history FROM pg_temp.mwd_three_expected WHERE actor=current_setting('fixture.user_id'))
 OR public.mwd_quote_international_demo('HN',10000,'card') IS DISTINCT FROM (SELECT quote FROM pg_temp.mwd_three_expected WHERE actor=current_setting('fixture.user_id'))
 OR public.mwd_world_countries_demo() IS DISTINCT FROM (SELECT countries FROM pg_temp.mwd_three_expected WHERE actor=current_setting('fixture.user_id'))
 THEN RAISE EXCEPTION 'OTHER_SESSION_CHANGED'; END IF;
END $invalid$;
RESET ROLE;
\echo PASS: active sessions, ownership, owner costs, invalid sessions and independent second account
