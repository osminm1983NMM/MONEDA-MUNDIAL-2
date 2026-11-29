-- Hosted LAB only. Negative SQL-role/JWT-claim tests; no tokens or account data exported.
-- This exercises deployed functions and RLS, not the HTTP authentication gateway.
DO $test$
DECLARE u uuid; sid uuid:=gen_random_uuid(); ord uuid; j jsonb; test_case jsonb; passed integer:=0;
BEGIN
 SELECT user_id INTO u FROM mwd_financial_hosted.status_bindings WHERE active LIMIT 1;
 IF u IS NULL THEN u:=gen_random_uuid(); END IF;
 SELECT order_id INTO ord FROM mwd_financial_hosted.order_status_projection WHERE user_id=u LIMIT 1;
 IF ord IS NULL THEN ord:=gen_random_uuid(); END IF;
 IF EXISTS(SELECT 1 FROM auth.sessions WHERE id=sid) THEN RAISE EXCEPTION 'fixture collision'; END IF;
 EXECUTE 'SET LOCAL ROLE authenticated';
 PERFORM set_config('request.jwt.claim.sub','',true);
 PERFORM set_config('request.jwt.claim.role','',true);
 j:=jsonb_build_object('sub',u::text,'role','authenticated','is_anonymous',false,'session_id',sid::text);
 FOR test_case IN SELECT value FROM jsonb_array_elements(jsonb_build_array(
 '{}'::jsonb,
 j-'sub',
 j-'session_id',
 j||jsonb_build_object('session_id','invalid'),
 j||jsonb_build_object('is_anonymous',true),
 j||jsonb_build_object('role','anon'),
 j,
 j-'is_anonymous'
 )) LOOP
  PERFORM set_config('request.jwt.claims',test_case::text,true);
  IF mwd_financial_hosted.has_live_session() IS DISTINCT FROM false
   OR public.mwd_lab_session_identity() IS NOT NULL
   OR public.mwd_lab_read_wallet_snapshot() IS NOT NULL
   OR public.mwd_lab_read_status(ord) IS NOT NULL THEN
   RAISE EXCEPTION 'session denial failed at case %',passed+1;
  END IF;
  passed:=passed+1;
 END LOOP;
 EXECUTE 'RESET ROLE';
 PERFORM set_config('request.jwt.claims','{}',true);
 IF passed<>8 THEN RAISE EXCEPTION 'incomplete test'; END IF;
 PERFORM set_config('mwd.test_session_denial_count',passed::text,true);
END $test$;
SELECT current_setting('mwd.test_session_denial_count',true) AS cases_passed;