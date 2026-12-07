-- DISPOSABLE FIXTURE ONLY. No hosted deployment.
-- The direction is selected by the enclosing synthetic test.
BEGIN;
SET LOCAL statement_timeout='20s';
SET LOCAL lock_timeout='2s';
DO $guard$
BEGIN
 IF current_database()<>'mwd_recovery_fixture'
 OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'recovery-session-20261130'
 OR current_setting('mwd.release_rehearsal',true) IS DISTINCT FROM 'combined-20261207'
 OR current_setting('server_version_num')::int/10000<>17
 THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF;
END $guard$;
DO $review$
DECLARE r record; target oid; original text; proposed text; old_hash text; new_hash text;
 from_text text; to_text text; metadata jsonb; direction text:=current_setting('mwd.release_direction',true);
BEGIN
 IF direction IS NULL OR direction NOT IN ('apply','rollback') THEN RAISE EXCEPTION 'INVALID_DIRECTION'; END IF;
 IF md5(pg_get_functiondef(to_regprocedure('mwd_pickup_private.has_live_reservation_session_v1()'))) IS DISTINCT FROM '444c0074c04712edb97ae03cefafeb02'
 THEN RAISE EXCEPTION 'DEPENDENCY_DRIFT'; END IF;
 FOR r IN SELECT * FROM (VALUES
('public.mwd_conversion_reconcile_demo(uuid)','90cb64980034953349412a913968460d','556e937d46fa296a6829b888298c6664','if v_user is null then','if v_user is null or not mwd_pickup_private.has_live_reservation_session_v1() then','{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}'),
('public.mwd_conversion_wallet_demo()','d22313be7853de36e74d6efa749847db','5226c710fb31fd3719fc0973c5fc2be5','if v_user is null then','if v_user is null or not mwd_pickup_private.has_live_reservation_session_v1() then','{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}'),
('public.mwd_operation_status_demo(uuid)','49fedde2e382a083535e9d01e6b5ca48','3fb0aa3d5d720a05debf3e9a4cb065ca','if v_actor is null then','if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() then','{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}'),
('public.mwd_pending_recipient_check_demo(uuid,text)','1b383c86178a689f0c8b11f912540d91','4e3a396fc38c87650414cd532a7c7190','if v_actor is null then','if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() then','{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}'),
('public.mwd_conversion_confirm_demo(uuid)','e366f92dbf9487037fb40dba122f44ec','e16b76a8d6ca8e6dcaa118f57f4c2c3d','  update mwd_swap_private.demo_balances
    set balance_micro=balance_micro-v_quote.amount_in_micro,updated_at=now()','  if v_quote.expires_at<=clock_timestamp() then
    raise exception ''Cotización vencida. Solicita otra.'' using errcode=''22023'';
  end if;

  update mwd_swap_private.demo_balances
    set balance_micro=balance_micro-v_quote.amount_in_micro,updated_at=now()','{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}')
 ) AS v(signature,baseline_hash,candidate_hash,anchor,replacement,acl)
 LOOP
  target:=to_regprocedure(r.signature);
  IF target IS NULL THEN RAISE EXCEPTION 'TARGET_MISSING: %',r.signature; END IF;
  original:=pg_get_functiondef(target);
  IF direction='apply' THEN
   old_hash:=r.baseline_hash; new_hash:=r.candidate_hash; from_text:=r.anchor; to_text:=r.replacement;
  ELSE
   old_hash:=r.candidate_hash; new_hash:=r.baseline_hash; from_text:=r.replacement; to_text:=r.anchor;
  END IF;
  IF md5(original) IS DISTINCT FROM old_hash
   OR (length(original)-length(replace(original,from_text,'')))/length(from_text)<>1
   OR NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=target AND p.prosecdef
     AND p.provolatile='v' AND p.proowner::regrole::text='postgres'
     AND p.proconfig=ARRAY['search_path=""']::text[] AND p.proacl::text=r.acl)
  THEN RAISE EXCEPTION 'BASELINE_OR_METADATA_DRIFT: %',r.signature; END IF;
  proposed:=replace(original,from_text,to_text);
  IF md5(proposed) IS DISTINCT FROM new_hash OR replace(proposed,to_text,from_text) IS DISTINCT FROM original
  THEN RAISE EXCEPTION 'DELTA_DRIFT: %',r.signature; END IF;
  SELECT to_jsonb(p)-'prosrc' INTO metadata FROM pg_proc p WHERE p.oid=target;
  EXECUTE proposed;
  IF pg_get_functiondef(target) IS DISTINCT FROM proposed
    OR (SELECT to_jsonb(p)-'prosrc' FROM pg_proc p WHERE p.oid=target) IS DISTINCT FROM metadata
  THEN RAISE EXCEPTION 'POSTCONDITION_FAILED: %',r.signature; END IF;
 END LOOP;
END $review$;
COMMIT;
