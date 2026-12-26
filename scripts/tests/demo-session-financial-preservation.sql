\set ON_ERROR_STOP on
-- This extends the existing committed rollback fixture. All data is synthetic.
\ir demo-session-committed-rollback-fixture.sql
DO $$ BEGIN IF current_database()<>'mwd_joint_session_fixture'
 OR current_setting('mwd.disposable_fixture',true) IS DISTINCT FROM 'joint-session-20261130'
 OR current_setting('server_version_num')::int/10000<>17
 THEN RAISE EXCEPTION 'DISPOSABLE_FIXTURE_REQUIRED'; END IF; END $$;
CREATE TEMP TABLE expected_original(signature text PRIMARY KEY,digest text);
INSERT INTO expected_original VALUES
 ('public.mwd_agent_my_scope_demo()','3c2488f396cca25816e8b76d9dc63836'),
 ('public.mwd_cancel_payment_request_demo(uuid)','d942758c55108554aab2cfcdad16c126'),
 ('public.mwd_conversion_reconcile_demo(uuid)','90cb64980034953349412a913968460d'),
 ('public.mwd_conversion_wallet_demo()','d22313be7853de36e74d6efa749847db'),
 ('public.mwd_get_payment_request_demo(uuid)','9f8eaf35cd25a27a48e0b52eb13dff19'),
 ('public.mwd_history_demo()','ffebc25f4a31ce7153b84a8bbbf14796'),
 ('public.mwd_operation_status_demo(uuid)','49fedde2e382a083535e9d01e6b5ca48'),
 ('public.mwd_pending_recipient_check_demo(uuid,text)','1b383c86178a689f0c8b11f912540d91'),
 ('public.mwd_pickup_cancel_demo(uuid)','9c0a386c60cd44a59e9c0a9efc12319d'),
 ('public.mwd_pickup_create_demo(text,bigint,uuid)','694e2eddb5692a2efe36a3f48f55d731'),
 ('public.mwd_pickup_my_orders_demo()','b08a4c6c9053b20e20fe944f70d55170'),
 ('public.mwd_quote_international_demo(text,bigint,text)','10ca7a495ebbb3fe54c44f1c9b7f0b88'),
 ('public.mwd_world_countries_demo()','9bd1d9b0b5ff5a3ba094346dc1d26049');
DO $$ BEGIN IF (SELECT count(*) FROM expected_original e JOIN before_joint b ON b.oid=to_regprocedure(e.signature) WHERE b.hash=e.digest)<>13
 THEN RAISE EXCEPTION 'Captured baseline does not match hosted manifest'; END IF; END $$;

-- A historical paid request and a matching synthetic transfer. This is not a
-- settlement link or a claim about any real historical transaction.
INSERT INTO public.mwd_payment_requests VALUES
 ('20000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','paid',250,'MWD','legacy fixture');
INSERT INTO public.mwd_operations(id,actor_id,request_id,kind,source_user_id,destination_user_id,amount_cents,created_at)
 VALUES ('30000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','transfer','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001',250,'2026-11-01 00:00:00+00');
-- Restore the synthetic owner session to check both viewpoints.
INSERT INTO auth.sessions(id,user_id) VALUES ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001');
CREATE TEMP TABLE candidate_state AS
 SELECT p.oid,to_jsonb(p) AS metadata,CASE WHEN p.prokind='f' THEN md5(pg_get_functiondef(p.oid)) ELSE NULL END AS digest
 FROM pg_proc p JOIN expected_original e ON p.oid=to_regprocedure(e.signature);
-- All non-system fixture tables, not a hand-picked count of rows.
CREATE FUNCTION pg_temp.financial_snapshot() RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r record; data jsonb; out jsonb:='{}';
BEGIN
 FOR r IN SELECT n.nspname,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE (n.nspname IN ('public','auth') OR left(n.nspname,4)='mwd_') AND c.relkind IN ('r','p')
 ORDER BY 1,2 LOOP
 EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),''[]''::jsonb) FROM %I.%I t',r.nspname,r.relname) INTO data;
 out:=out||jsonb_build_object(r.nspname||'.'||r.relname,data);
 END LOOP;
 RETURN out;
END $$;
CREATE TEMP TABLE preserved_data AS SELECT pg_temp.financial_snapshot() AS snapshot;
CREATE TEMP TABLE preserved_history(account text PRIMARY KEY,history jsonb);
GRANT INSERT,SELECT ON preserved_history TO authenticated;
SET ROLE authenticated;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
INSERT INTO preserved_history VALUES ('owner',public.mwd_history_demo());
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000002',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"}',false);
INSERT INTO preserved_history VALUES ('payer',public.mwd_history_demo());
RESET ROLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM preserved_history h WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(h.history) x WHERE x->>'id'='30000000-0000-4000-8000-000000000002' AND x->>'is_merchant_payment'='true'))<>2
 THEN RAISE EXCEPTION 'Expected legacy classification for both participants'; END IF;
END $$;

-- A drifted candidate must not be overwritten. Alter only the disposable fixture.
ALTER FUNCTION public.mwd_history_demo() VOLATILE;
BEGIN;
\set ON_ERROR_STOP off
\ir ../proposals/demo-session-captured-rollback.sql
\set rejected_state :SQLSTATE
\set ON_ERROR_STOP on
ROLLBACK;
SELECT :'rejected_state'='25P02' AS refused \gset
\if :refused
\else
DO $$ BEGIN RAISE EXCEPTION 'Expected transaction abort on drifted candidate'; END $$;
\endif
DO $$ BEGIN
 IF (SELECT provolatile FROM pg_proc WHERE oid='public.mwd_history_demo()'::regprocedure)<>'v'
 OR pg_temp.financial_snapshot() IS DISTINCT FROM (SELECT snapshot FROM preserved_data)
 THEN RAISE EXCEPTION 'Refused rollback modified fixture data or drift'; END IF;
END $$;
ALTER FUNCTION public.mwd_history_demo() STABLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM candidate_state c JOIN pg_proc p USING(oid) WHERE c.metadata=to_jsonb(p))<>13
 THEN RAISE EXCEPTION 'Candidate not restored after synthetic drift'; END IF;
END $$;
\echo PASS drifted candidate refused without financial mutation

BEGIN;
\ir ../proposals/demo-session-captured-rollback.sql
COMMIT;
DO $$ BEGIN
 IF (SELECT count(*) FROM expected_original e JOIN pg_proc p ON p.oid=to_regprocedure(e.signature) WHERE CASE WHEN p.prokind='f' THEN md5(pg_get_functiondef(p.oid)) ELSE NULL END=e.digest)<>13
 THEN RAISE EXCEPTION 'Committed rollback failed exact original baseline'; END IF;
 IF pg_temp.financial_snapshot() IS DISTINCT FROM (SELECT snapshot FROM preserved_data)
 THEN RAISE EXCEPTION 'Rollback changed fixture data'; END IF;
END $$;
SET ROLE authenticated;
DO $$ BEGIN
 IF public.mwd_history_demo() IS DISTINCT FROM (SELECT history FROM preserved_history WHERE account='payer')
 THEN RAISE EXCEPTION 'Payer history changed after rollback'; END IF;
END $$;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000001"}',false);
DO $$ BEGIN
 IF public.mwd_history_demo() IS DISTINCT FROM (SELECT history FROM preserved_history WHERE account='owner')
 THEN RAISE EXCEPTION 'Owner history changed after rollback'; END IF;
END $$;
RESET ROLE;
-- Refuse a second reversal once originals are already installed.
BEGIN;
\set ON_ERROR_STOP off
\ir ../proposals/demo-session-captured-rollback.sql
\set rejected_state :SQLSTATE
\set ON_ERROR_STOP on
ROLLBACK;
SELECT :'rejected_state'='25P02' AS refused \gset
\if :refused
\else
DO $$ BEGIN RAISE EXCEPTION 'Expected transaction abort on repeated rollback'; END $$;
\endif
DO $$ BEGIN
 IF (SELECT count(*) FROM expected_original e JOIN pg_proc p ON p.oid=to_regprocedure(e.signature) WHERE CASE WHEN p.prokind='f' THEN md5(pg_get_functiondef(p.oid)) END=e.digest)<>13
 OR pg_temp.financial_snapshot() IS DISTINCT FROM (SELECT snapshot FROM preserved_data)
 THEN RAISE EXCEPTION 'Repeated rollback changed original state'; END IF;
END $$;
\echo PASS repeated reversal refused without financial mutation
-- Refuse an unexpected original definition before installation.
ALTER FUNCTION public.mwd_history_demo() VOLATILE;
BEGIN;
\set ON_ERROR_STOP off
\ir ../proposals/demo-session-install-guard-rehearsal.sql
\set rejected_state :SQLSTATE
\set ON_ERROR_STOP on
ROLLBACK;
SELECT :'rejected_state'='P0001' AS refused \gset
\if :refused
\else
DO $$ BEGIN RAISE EXCEPTION 'Expected original baseline refusal'; END $$;
\endif
DO $$ BEGIN
 IF (SELECT provolatile FROM pg_proc WHERE oid='public.mwd_history_demo()'::regprocedure)<>'v'
 OR pg_temp.financial_snapshot() IS DISTINCT FROM (SELECT snapshot FROM preserved_data)
 THEN RAISE EXCEPTION 'Refused installation changed state'; END IF;
END $$;
ALTER FUNCTION public.mwd_history_demo() STABLE;
\echo PASS drifted original refused without financial mutation
BEGIN;
\ir ../proposals/demo-session-install-guard-rehearsal.sql
\ir ../proposals/demo-joint-session-ddl.sql
COMMIT;
DO $$ BEGIN
 IF (SELECT count(*) FROM candidate_state c JOIN pg_proc p USING(oid)
 WHERE c.metadata=to_jsonb(p) AND c.digest=CASE WHEN p.prokind='f' THEN md5(pg_get_functiondef(p.oid)) ELSE NULL END)<>13
 THEN RAISE EXCEPTION 'Reapplication changed candidate definitions or metadata'; END IF;
 IF pg_temp.financial_snapshot() IS DISTINCT FROM (SELECT snapshot FROM preserved_data)
 THEN RAISE EXCEPTION 'Reapplication changed fixture data'; END IF;
END $$;
SET ROLE authenticated;
DO $$ BEGIN
 IF public.mwd_history_demo() IS DISTINCT FROM (SELECT history FROM preserved_history WHERE account='owner')
 THEN RAISE EXCEPTION 'Owner history changed after reapply'; END IF;
END $$;
SELECT set_config('fixture.user_id','00000000-0000-4000-8000-000000000002',false);
SELECT set_config('fixture.jwt','{"role":"authenticated","is_anonymous":false,"session_id":"10000000-0000-4000-8000-000000000002"}',false);
DO $$ BEGIN
 IF public.mwd_history_demo() IS DISTINCT FROM (SELECT history FROM preserved_history WHERE account='payer')
 THEN RAISE EXCEPTION 'Payer history changed after reapply'; END IF;
END $$;
RESET ROLE;
SELECT signature,md5(pg_get_functiondef(to_regprocedure(signature))) AS candidate_digest FROM expected_original ORDER BY signature;
-- A second application must refuse the now-installed candidate.
BEGIN;
\set ON_ERROR_STOP off
\ir ../proposals/demo-session-install-guard-rehearsal.sql
\set rejected_state :SQLSTATE
\set ON_ERROR_STOP on
ROLLBACK;
SELECT :'rejected_state'='P0001' AS refused \gset
\if :refused
\else
DO $$ BEGIN RAISE EXCEPTION 'Expected repeated installation refusal'; END $$;
\endif
DO $$ BEGIN
 IF (SELECT count(*) FROM candidate_state c JOIN pg_proc p USING(oid) WHERE c.metadata=to_jsonb(p))<>13
 OR pg_temp.financial_snapshot() IS DISTINCT FROM (SELECT snapshot FROM preserved_data)
 THEN RAISE EXCEPTION 'Repeated installation check changed state'; END IF;
END $$;
\echo PASS repeated installation refused without financial mutation
\echo PASS 13 exact hosted baseline fingerprints, committed rollback and reapplication after financial activity, complete fixture table snapshots and both legacy histories
