-- Rehearsal proposal ONLY. Never run on hosted/shared databases.
-- Exact hosted confirmation definition fingerprint observed on 2026-12-03.
-- Preserve existing session guard, quote ownership and idempotent replay.
-- Add one expiry check after all explicit balance/pool locks, before mutations.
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
  original:=pg_get_functiondef(target_oid);
  IF md5(original) IS DISTINCT FROM 'e366f92dbf9487037fb40dba122f44ec'
     OR (length(original)-length(replace(original,anchor,'')))/length(anchor)<>1
     OR NOT EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=target_oid
       AND p.prosecdef AND p.provolatile='v'
       AND p.proconfig=ARRAY['search_path=""']::text[]
       AND pg_get_userbyid(p.proowner)='postgres'
       AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
       AND has_function_privilege('authenticated',p.oid,'EXECUTE'))
  THEN RAISE EXCEPTION 'CONFIRMATION_BASELINE_MISMATCH'; END IF;
  SELECT to_jsonb(p)-'prosrc' INTO metadata_before FROM pg_proc p WHERE p.oid=target_oid;
  candidate:=replace(original,anchor,guard_text||anchor);
  IF candidate=original OR replace(candidate,guard_text||anchor,anchor) IS DISTINCT FROM original
  THEN RAISE EXCEPTION 'CONFIRMATION_DELTA_MISMATCH'; END IF;
  EXECUTE candidate;
  SELECT to_jsonb(p)-'prosrc' INTO metadata_after FROM pg_proc p WHERE p.oid=target_oid;
  IF metadata_after IS DISTINCT FROM metadata_before
     OR pg_get_functiondef(target_oid) IS DISTINCT FROM candidate
  THEN RAISE EXCEPTION 'CONFIRMATION_METADATA_OR_BODY_MISMATCH'; END IF;
END
$rehearsal$;
COMMIT;
-- Still requires isolated regression with observed waits on pool and wallet rows,
-- expired quote rejection, no journal/balance mutation, valid conversion,
-- and replay after expiry. Does not guarantee completion before expiry or
-- revocation of a session during an already-running SQL statement.
