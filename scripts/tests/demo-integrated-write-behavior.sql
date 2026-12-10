-- Differential checks of direct profile/merchant/payment-request access.
-- Synthetic fixture only; invoked inside the integrated rollback transaction.
DO $write_guard$
BEGIN
 IF current_database()<>'mwd_rls_fixture' OR inet_server_addr() IS NOT NULL
 OR shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()),'pg_database')
 IS DISTINCT FROM 'MWD_DISPOSABLE_RLS_FIXTURE_ONLY'
 OR (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND policyname='mwd_live_session_required')<>6
 THEN RAISE EXCEPTION 'Marked integrated local fixture required'; END IF;
 IF EXISTS(SELECT 1 FROM public.mwd_merchants) OR EXISTS(SELECT 1 FROM public.mwd_payment_requests)
 THEN RAISE EXCEPTION 'Expected empty synthetic merchant/payment fixture'; END IF;
END
$write_guard$;
SET LOCAL ROLE authenticated;
DO $writes$
DECLARE a constant uuid:='00000000-0000-4000-8000-000000000001';
 b constant uuid:='00000000-0000-4000-8000-000000000002';
 s_a constant text:='10000000-0000-4000-8000-000000000001';
 s_b constant text:='10000000-0000-4000-8000-000000000002';
 scenario record; n integer;
BEGIN
 FOR scenario IN SELECT * FROM (VALUES (a,s_a),(b,s_b)) AS x(actor,sid)
 LOOP
  PERFORM set_config('request.jwt.claim.sub',scenario.actor::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',scenario.actor,'role','authenticated','session_id',scenario.sid,'is_anonymous',false)::text,true);
  UPDATE public.mwd_profiles SET display_name='Authorized synthetic edit' WHERE user_id=scenario.actor;
  GET DIAGNOSTICS n=ROW_COUNT;
  IF n<>1 THEN RAISE EXCEPTION 'Own profile edit denied'; END IF;
  UPDATE public.mwd_profiles SET display_name='Forbidden edit' WHERE user_id<>scenario.actor;
  GET DIAGNOSTICS n=ROW_COUNT;
  IF n<>0 THEN RAISE EXCEPTION 'Cross-account profile edit allowed'; END IF;
  INSERT INTO public.mwd_merchants(owner_user_id,business_name,country_code) VALUES(scenario.actor,'Synthetic merchant','HN');
  UPDATE public.mwd_merchants SET business_name='Authorized synthetic merchant edit' WHERE owner_user_id=scenario.actor;
  GET DIAGNOSTICS n=ROW_COUNT;
  IF n<>1 THEN RAISE EXCEPTION 'Own merchant edit denied'; END IF;
  INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents,status)
  VALUES(CASE WHEN scenario.actor=a THEN '40000000-0000-4000-8000-000000000001'::uuid ELSE '40000000-0000-4000-8000-000000000002'::uuid END,scenario.actor,100,'pending');
  IF (SELECT count(*) FROM public.mwd_payment_requests)<>1 THEN RAISE EXCEPTION 'Payment request isolation failed'; END IF;
 END LOOP;
 -- B is active and both synthetic merchants exist.
 UPDATE public.mwd_merchants SET business_name='Forbidden edit' WHERE owner_user_id=a;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>0 THEN RAISE EXCEPTION 'Cross-account merchant edit allowed'; END IF;
 BEGIN
  INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents,status)
  VALUES('40000000-0000-4000-8000-000000000003',a,100,'pending');
  RAISE EXCEPTION 'Cross-account payment creation allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents,status)
  VALUES('40000000-0000-4000-8000-000000000004',b,100,'paid');
  RAISE EXCEPTION 'Direct paid-state creation allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 -- Invalid A session: test same-owner operations rather than cross-owner denial.
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated','session_id','10000000-0000-4000-8000-000000000003','is_anonymous',false)::text,true);
 IF EXISTS(SELECT 1 FROM public.mwd_profiles) OR EXISTS(SELECT 1 FROM public.mwd_merchants) OR EXISTS(SELECT 1 FROM public.mwd_payment_requests)
 THEN RAISE EXCEPTION 'Expired session read allowed'; END IF;
 UPDATE public.mwd_profiles SET display_name='Forbidden expired edit' WHERE user_id=a;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>0 THEN RAISE EXCEPTION 'Expired profile edit allowed'; END IF;
 UPDATE public.mwd_merchants SET business_name='Forbidden expired edit' WHERE owner_user_id=a;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>0 THEN RAISE EXCEPTION 'Expired merchant edit allowed'; END IF;
 BEGIN
  INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents,status)
  VALUES('40000000-0000-4000-8000-000000000005',a,100,'pending');
  RAISE EXCEPTION 'Expired payment creation allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$writes$;
RESET ROLE;
-- Parent transaction must roll back synthetic edits; no payment or transfer executed.
