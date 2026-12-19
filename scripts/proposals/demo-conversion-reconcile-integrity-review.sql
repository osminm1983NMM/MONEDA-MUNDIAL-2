-- REVIEW ONLY: rollback-only rehearsal of conversion/quote integrity guard.
-- No hosted deployment. No production or customer data. Explicit test
-- authorization and a fresh disposable PostgreSQL 17 fixture are required.
-- 2026-12-09: read-only aggregate on DEMO: 23 conversions, zero quote mismatches.
-- Current hosted reconcile already checks live session and ownership, but
-- returns quote amounts after checking only that a conversion row exists.
-- This proposal prevents a divergent conversion row from being reported as
-- executed with the original quote's amounts, which could clear the local ref.
-- Separate from the expiry candidate; do not replace or promote it.
BEGIN;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
DO $review$
DECLARE
 target_oid oid;
 original text;
 candidate text;
 before_meta jsonb;
 after_meta jsonb;
 anchor constant text := E'    v_state:=''executed'';';
 guard_text constant text := E'    if v_conversion.from_asset is distinct from v_quote.from_asset\n       or v_conversion.to_asset is distinct from v_quote.to_asset\n       or v_conversion.amount_in_micro is distinct from v_quote.amount_in_micro\n       or v_conversion.amount_out_micro is distinct from v_quote.amount_out_micro\n       or v_conversion.fee_out_micro is distinct from v_quote.fee_out_micro\n       or v_conversion.stable_per_coin is distinct from v_quote.stable_per_coin then\n      raise exception ''Conciliación pendiente de revisión'' using errcode=''55000'';\n    end if;\n';
BEGIN
 IF current_database() <> 'mwd_conversion_reconcile_integrity_fixture'
    OR current_setting('server_version_num')::int / 10000 <> 17
    OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database())
       IS DISTINCT FROM 'MWD_DISPOSABLE_RECONCILE_INTEGRITY_20261209'
 THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF;
 target_oid := to_regprocedure('public.mwd_conversion_reconcile_demo(uuid)');
 IF target_oid IS NULL THEN RAISE EXCEPTION 'RECONCILE_NOT_FOUND'; END IF;
 original := pg_get_functiondef(target_oid);
 IF md5(original) IS DISTINCT FROM 'c5706832f1605337734349f5b109938f'
    OR (length(original)-length(replace(original,anchor,'')))/length(anchor) <> 1
    OR NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid=target_oid
       AND p.prosecdef AND p.provolatile='v'
       AND p.proconfig=ARRAY['search_path=""']::text[]
       AND pg_get_userbyid(p.proowner)='postgres'
       AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
       AND has_function_privilege('authenticated',p.oid,'EXECUTE'))
 THEN RAISE EXCEPTION 'RECONCILE_BASELINE_MISMATCH'; END IF;
 SELECT to_jsonb(p)-'prosrc' INTO before_meta FROM pg_proc p WHERE p.oid=target_oid;
 candidate := replace(original,anchor,guard_text||anchor);
 IF candidate=original OR replace(candidate,guard_text||anchor,anchor) IS DISTINCT FROM original
 THEN RAISE EXCEPTION 'RECONCILE_DELTA_MISMATCH'; END IF;
 EXECUTE candidate;
 SELECT to_jsonb(p)-'prosrc' INTO after_meta FROM pg_proc p WHERE p.oid=target_oid;
 IF after_meta IS DISTINCT FROM before_meta OR pg_get_functiondef(target_oid) IS DISTINCT FROM candidate
 THEN RAISE EXCEPTION 'RECONCILE_METADATA_OR_BODY_MISMATCH'; END IF;
END $review$;
-- Deliberately no commit and no test calls. Future authorized harness must
-- exercise both asset directions, all six mismatched fields (including NULL
-- if schema permits), correct executed result, quoted/expired behavior,
-- wrong owner, revoked session, unchanged balances/journal and restored DDL.
-- This alone does not validate journal integrity or concurrent session revocation.
ROLLBACK;
