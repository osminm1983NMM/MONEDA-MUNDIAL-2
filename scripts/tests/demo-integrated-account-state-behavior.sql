-- Synthetic account state transitions, not a hosted Auth or JWT integration test.
-- Run after the session/write fragments inside the parent rollback transaction.
DO $guard$
BEGIN
 IF current_database()<>'mwd_rls_fixture' OR inet_server_addr() IS NOT NULL
 OR shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()),'pg_database')
 IS DISTINCT FROM 'MWD_DISPOSABLE_RLS_FIXTURE_ONLY'
 OR current_user<>'postgres'
 OR (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND policyname='mwd_live_session_required')<>6
 OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id='00000000-0000-4000-8000-000000000001' AND NOT is_anonymous AND deleted_at IS NULL AND banned_until IS NULL)
 OR NOT EXISTS(SELECT 1 FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001' AND user_id='00000000-0000-4000-8000-000000000001' AND not_after IS NULL)
 THEN RAISE EXCEPTION 'Unexpected synthetic transition fixture'; END IF;
END
$guard$;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"10000000-0000-4000-8000-000000000001","is_anonymous":false}',true);
-- banned: keep the same synthetic claims while changing server-side state.
SET LOCAL ROLE authenticated;
DO $live$
BEGIN
 IF (SELECT count(*) FROM public.mwd_wallets)<>1
 OR jsonb_array_length(public.mwd_history_demo())=0
 OR public.mwd_quote_international_demo('HN',10000,'bank')->>'status' IS DISTINCT FROM 'simulation_only'
 THEN RAISE EXCEPTION 'Live synthetic baseline unavailable'; END IF;
END
$live$;
RESET ROLE;
UPDATE auth.users SET banned_until=statement_timestamp()+interval '1 day' WHERE id='00000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $denied$
DECLARE n integer;
BEGIN
 IF EXISTS(SELECT 1 FROM public.mwd_wallets)
 OR EXISTS(SELECT 1 FROM public.mwd_operations)
 OR EXISTS(SELECT 1 FROM public.mwd_admin_roles)
 OR EXISTS(SELECT 1 FROM public.mwd_profiles)
 OR EXISTS(SELECT 1 FROM public.mwd_merchants)
 OR EXISTS(SELECT 1 FROM public.mwd_payment_requests)
 OR public.mwd_history_demo() IS DISTINCT FROM '[]'::jsonb
 THEN RAISE EXCEPTION 'banned: unexpected data visibility'; END IF;
 UPDATE public.mwd_profiles SET display_name='Forbidden state edit' WHERE user_id='00000000-0000-4000-8000-000000000001';
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>0 THEN RAISE EXCEPTION 'banned: unexpected profile write'; END IF;
 BEGIN
  PERFORM public.mwd_quote_international_demo('HN',10000,'bank');
  RAISE EXCEPTION 'banned: quote unexpectedly permitted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.mwd_world_countries_demo();
  RAISE EXCEPTION 'banned: country query unexpectedly permitted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$denied$;
RESET ROLE;
UPDATE auth.users SET banned_until=NULL WHERE id='00000000-0000-4000-8000-000000000001';

-- deleted: keep the same synthetic claims while changing server-side state.
SET LOCAL ROLE authenticated;
DO $live$
BEGIN
 IF (SELECT count(*) FROM public.mwd_wallets)<>1
 OR jsonb_array_length(public.mwd_history_demo())=0
 OR public.mwd_quote_international_demo('HN',10000,'bank')->>'status' IS DISTINCT FROM 'simulation_only'
 THEN RAISE EXCEPTION 'Live synthetic baseline unavailable'; END IF;
END
$live$;
RESET ROLE;
UPDATE auth.users SET deleted_at=statement_timestamp() WHERE id='00000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $denied$
DECLARE n integer;
BEGIN
 IF EXISTS(SELECT 1 FROM public.mwd_wallets)
 OR EXISTS(SELECT 1 FROM public.mwd_operations)
 OR EXISTS(SELECT 1 FROM public.mwd_admin_roles)
 OR EXISTS(SELECT 1 FROM public.mwd_profiles)
 OR EXISTS(SELECT 1 FROM public.mwd_merchants)
 OR EXISTS(SELECT 1 FROM public.mwd_payment_requests)
 OR public.mwd_history_demo() IS DISTINCT FROM '[]'::jsonb
 THEN RAISE EXCEPTION 'deleted: unexpected data visibility'; END IF;
 UPDATE public.mwd_profiles SET display_name='Forbidden state edit' WHERE user_id='00000000-0000-4000-8000-000000000001';
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>0 THEN RAISE EXCEPTION 'deleted: unexpected profile write'; END IF;
 BEGIN
  PERFORM public.mwd_quote_international_demo('HN',10000,'bank');
  RAISE EXCEPTION 'deleted: quote unexpectedly permitted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.mwd_world_countries_demo();
  RAISE EXCEPTION 'deleted: country query unexpectedly permitted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$denied$;
RESET ROLE;
UPDATE auth.users SET deleted_at=NULL WHERE id='00000000-0000-4000-8000-000000000001';

-- anonymous_account: keep the same synthetic claims while changing server-side state.
SET LOCAL ROLE authenticated;
DO $live$
BEGIN
 IF (SELECT count(*) FROM public.mwd_wallets)<>1
 OR jsonb_array_length(public.mwd_history_demo())=0
 OR public.mwd_quote_international_demo('HN',10000,'bank')->>'status' IS DISTINCT FROM 'simulation_only'
 THEN RAISE EXCEPTION 'Live synthetic baseline unavailable'; END IF;
END
$live$;
RESET ROLE;
UPDATE auth.users SET is_anonymous=true WHERE id='00000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $denied$
DECLARE n integer;
BEGIN
 IF EXISTS(SELECT 1 FROM public.mwd_wallets)
 OR EXISTS(SELECT 1 FROM public.mwd_operations)
 OR EXISTS(SELECT 1 FROM public.mwd_admin_roles)
 OR EXISTS(SELECT 1 FROM public.mwd_profiles)
 OR EXISTS(SELECT 1 FROM public.mwd_merchants)
 OR EXISTS(SELECT 1 FROM public.mwd_payment_requests)
 OR public.mwd_history_demo() IS DISTINCT FROM '[]'::jsonb
 THEN RAISE EXCEPTION 'anonymous_account: unexpected data visibility'; END IF;
 UPDATE public.mwd_profiles SET display_name='Forbidden state edit' WHERE user_id='00000000-0000-4000-8000-000000000001';
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>0 THEN RAISE EXCEPTION 'anonymous_account: unexpected profile write'; END IF;
 BEGIN
  PERFORM public.mwd_quote_international_demo('HN',10000,'bank');
  RAISE EXCEPTION 'anonymous_account: quote unexpectedly permitted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.mwd_world_countries_demo();
  RAISE EXCEPTION 'anonymous_account: country query unexpectedly permitted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$denied$;
RESET ROLE;
UPDATE auth.users SET is_anonymous=false WHERE id='00000000-0000-4000-8000-000000000001';

-- revoked: keep the same synthetic claims while changing server-side state.
SET LOCAL ROLE authenticated;
DO $live$
BEGIN
 IF (SELECT count(*) FROM public.mwd_wallets)<>1
 OR jsonb_array_length(public.mwd_history_demo())=0
 OR public.mwd_quote_international_demo('HN',10000,'bank')->>'status' IS DISTINCT FROM 'simulation_only'
 THEN RAISE EXCEPTION 'Live synthetic baseline unavailable'; END IF;
END
$live$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id='10000000-0000-4000-8000-000000000001' AND user_id='00000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $denied$
DECLARE n integer;
BEGIN
 IF EXISTS(SELECT 1 FROM public.mwd_wallets)
 OR EXISTS(SELECT 1 FROM public.mwd_operations)
 OR EXISTS(SELECT 1 FROM public.mwd_admin_roles)
 OR EXISTS(SELECT 1 FROM public.mwd_profiles)
 OR EXISTS(SELECT 1 FROM public.mwd_merchants)
 OR EXISTS(SELECT 1 FROM public.mwd_payment_requests)
 OR public.mwd_history_demo() IS DISTINCT FROM '[]'::jsonb
 THEN RAISE EXCEPTION 'revoked: unexpected data visibility'; END IF;
 UPDATE public.mwd_profiles SET display_name='Forbidden state edit' WHERE user_id='00000000-0000-4000-8000-000000000001';
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>0 THEN RAISE EXCEPTION 'revoked: unexpected profile write'; END IF;
 BEGIN
  PERFORM public.mwd_quote_international_demo('HN',10000,'bank');
  RAISE EXCEPTION 'revoked: quote unexpectedly permitted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.mwd_world_countries_demo();
  RAISE EXCEPTION 'revoked: country query unexpectedly permitted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$denied$;
RESET ROLE;

-- Session deletion and all earlier synthetic changes are undone by parent ROLLBACK.
