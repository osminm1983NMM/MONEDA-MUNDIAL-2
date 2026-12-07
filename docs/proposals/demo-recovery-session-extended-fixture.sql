-- DRAFT. NOT EXECUTED. Fresh disposable PostgreSQL fixture only.
-- Extends the existing repository rehearsal rather than duplicating its RPCs.
\set ON_ERROR_STOP on
DO $$ BEGIN
 IF current_database()<>'mwd_recovery_fixture'
 OR to_regnamespace('auth') IS NOT NULL
 OR to_regnamespace('mwd_swap_private') IS NOT NULL
 THEN RAISE EXCEPTION 'FRESH_DISPOSABLE_DATABASE_REQUIRED'; END IF;
END $$;
\ir ../../scripts/tests/demo-recovery-session-fixture.sql
BEGIN;
SET LOCAL statement_timeout='20s';
SET LOCAL lock_timeout='2s';
DO $$ BEGIN
 IF current_database()<>'mwd_recovery_fixture'
 OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'recovery-session-20261130'
 OR (SELECT count(*) FROM auth.users)<>2
 THEN RAISE EXCEPTION 'FIXTURE_REQUIRED'; END IF;
END $$;
-- The original fixture revoked A's session. Restore only a synthetic row.
INSERT INTO auth.sessions(id,user_id) VALUES
 ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001');
INSERT INTO mwd_swap_private.demo_quotes VALUES
 ('20000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','quoted',clock_timestamp()-interval '1 hour','COIN','STABLE',1000000,1900000,100000),
 ('20000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','executed',clock_timestamp()-interval '1 hour','COIN','STABLE',1000000,1900000,100000);
INSERT INTO mwd_swap_private.demo_conversions VALUES
 ('50000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','COIN','STABLE',1000000,1900000,100000,2,clock_timestamp());
CREATE TEMP TABLE snapshot AS
 SELECT (SELECT jsonb_agg(to_jsonb(q) ORDER BY q.id) FROM mwd_swap_private.demo_quotes q) quotes,
 (SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id) FROM mwd_swap_private.demo_conversions c) conversions,
 (SELECT jsonb_agg(to_jsonb(b) ORDER BY b.user_id,b.asset_code) FROM mwd_swap_private.demo_balances b) balances;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',true);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE j jsonb; q uuid; expected jsonb; BEGIN
 q:='20000000-0000-4000-8000-000000000002';
 j:=public.mwd_conversion_reconcile_demo(q);
 expected:=jsonb_build_object('mode','sandbox_only','realPaymentsEnabled',false,'status','expired','quoteId',q,'fromAsset','COIN','toAsset','STABLE','amountInMicro',1000000,'amountOutMicro',1900000,'feeOutMicro',100000,'conversionId',null);
 IF j IS DISTINCT FROM expected THEN RAISE EXCEPTION 'EXPIRED_PROJECTION_MISMATCH'; END IF;
 q:='20000000-0000-4000-8000-000000000003';
 j:=public.mwd_conversion_reconcile_demo(q);
 expected:=expected||jsonb_build_object('status','executed','quoteId',q,'conversionId','50000000-0000-4000-8000-000000000001'::uuid);
 IF j IS DISTINCT FROM expected THEN RAISE EXCEPTION 'EXECUTED_PROJECTION_MISMATCH'; END IF;
END $$;
DO $$ DECLARE claims jsonb; BEGIN
 FOR claims IN SELECT value FROM jsonb_array_elements(
 '[{"role":"authenticated","is_anonymous":false},
 {"role":"authenticated","is_anonymous":false,"session_id":"bad"},
 {"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"},
 {"role":"authenticated","is_anonymous":true,"session_id":"10000000-0000-4000-8000-000000000001"}]'::jsonb)
 LOOP
 PERFORM set_config('fixture.jwt',claims::text,true);
 BEGIN
 PERFORM public.mwd_conversion_reconcile_demo('20000000-0000-4000-8000-000000000003');
 RAISE EXCEPTION 'INVALID_SESSION_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
END $$;
RESET ROLE;
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',true);
UPDATE auth.sessions SET not_after=clock_timestamp()-interval '1 hour' WHERE id='10000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.mwd_conversion_reconcile_demo('20000000-0000-4000-8000-000000000003');
 RAISE EXCEPTION 'EXPIRED_SESSION_ACCEPTED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM snapshot s WHERE
 s.quotes IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(q) ORDER BY q.id) FROM mwd_swap_private.demo_quotes q)
 OR s.conversions IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id) FROM mwd_swap_private.demo_conversions c)
 OR s.balances IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(b) ORDER BY b.user_id,b.asset_code) FROM mwd_swap_private.demo_balances b))
 THEN RAISE EXCEPTION 'RECOVERY_MUTATED_ACCOUNTING'; END IF;
END $$;
ROLLBACK;
-- Original fixture creates objects outside this transaction. Destroy only the
-- disposable fixture database/container afterward; never target hosted data.
-- Future coverage: banned/deleted user, true concurrent confirmation/revoke.
\echo Extended recovery fixture completed
