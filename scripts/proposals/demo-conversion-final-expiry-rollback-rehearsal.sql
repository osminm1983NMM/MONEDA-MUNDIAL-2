-- ROLLBACK REHEARSAL ONLY. Never run on hosted or shared databases.
-- Restores the original, known late-expiry behavior solely in a disposable PG17 fixture.
-- Exact inverse of the final expiry guard. Refuses unexpected body, owner or metadata.
BEGIN;
SET LOCAL statement_timeout='20s';
SET LOCAL lock_timeout='2s';
DO $rehearsal$
DECLARE
  target_oid oid;
  original text;
  candidate text;
  anchor constant text := E'  update mwd_swap_private.demo_balances\n    set balance_micro=balance_micro-v_quote.amount_in_micro,updated_at=now()';
  guard_text constant text := E'  if v_quote.expires_at<=clock_timestamp() then\n    raise exception ''Cotización vencida. Solicita otra.'' using errcode=''22023'';\n  end if;\n\n';
  metadata_before jsonb;
  metadata_after jsonb;
BEGIN
  IF current_database()<>'mwd_conversion_final_expiry_fixture'
     OR current_setting('server_version_num')::int/10000<>17
     OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database())
        IS DISTINCT FROM 'MWD_DISPOSABLE_CONVERSION_FINAL_EXPIRY_20261203'
  THEN RAISE EXCEPTION 'DISPOSABLE_CONVERSION_FINAL_EXPIRY_FIXTURE_REQUIRED'; END IF;
  target_oid:=to_regprocedure('public.mwd_conversion_confirm_demo(uuid)');
  IF target_oid IS NULL THEN RAISE EXCEPTION 'CONFIRMATION_NOT_FOUND'; END IF;
  candidate:=pg_get_functiondef(target_oid);
  original:=replace(candidate,guard_text||anchor,anchor);
  IF md5(original) IS DISTINCT FROM 'e366f92dbf9487037fb40dba122f44ec'
     OR (length(candidate)-length(replace(candidate,guard_text||anchor,'')))/length(guard_text||anchor)<>1
     OR NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=target_oid
       AND p.prosecdef AND p.provolatile='v'
       AND p.proconfig=ARRAY['search_path=""']::text[]
       AND pg_get_userbyid(p.proowner)='postgres'
       AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
       AND has_function_privilege('authenticated',p.oid,'EXECUTE'))
  THEN RAISE EXCEPTION 'CONFIRMATION_BASELINE_MISMATCH'; END IF;
  SELECT to_jsonb(p)-'prosrc' INTO metadata_before FROM pg_proc p WHERE p.oid=target_oid;
  IF candidate=original OR replace(original,anchor,guard_text||anchor) IS DISTINCT FROM candidate
  THEN RAISE EXCEPTION 'CONFIRMATION_DELTA_MISMATCH'; END IF;
  EXECUTE original;
  SELECT to_jsonb(p)-'prosrc' INTO metadata_after FROM pg_proc p WHERE p.oid=target_oid;
  IF metadata_after IS DISTINCT FROM metadata_before
     OR pg_get_functiondef(target_oid) IS DISTINCT FROM original
  THEN RAISE EXCEPTION 'CONFIRMATION_METADATA_OR_BODY_MISMATCH'; END IF;
END
$rehearsal$;
COMMIT;
