#!/usr/bin/env python3
"""Isolated legacy alternative: simulated Auth and transfer dependency, never hosted."""
import os
import re
import subprocess
from pathlib import Path

if os.environ.get("GITHUB_ACTIONS") != "true":
    raise SystemExit("Disposable CI only")
container = os.environ.get("FIXTURE_CONTAINER", "")
if not re.fullmatch(r"[a-f0-9]{64}", container):
    raise SystemExit("Invalid fixture container")
root = Path(__file__).resolve().parents[2]
candidate = (root / "scripts/proposals/demo-merchant-legacy-failclosed-rehearsal.sql").read_text()

def sql(query, error=None):
    result = subprocess.run(["docker", "exec", "-i", container, "psql", "-X", "-q",
        "--csv", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "mwd_merchant_session_fixture"],
        input=query, text=True, capture_output=True, timeout=30)
    if error:
        if result.returncode == 0 or error not in result.stderr:
            raise AssertionError("Expected rejection: " + error + "\n" + result.stderr)
    elif result.returncode:
        raise RuntimeError(result.stderr)
    return result.stdout

def check(condition, message):
    if not condition:
        raise AssertionError(message)

sql("""
COMMENT ON DATABASE mwd_merchant_session_fixture IS 'MWD_DISPOSABLE_MERCHANT_SESSION_20261130';
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE SCHEMA mwd_pickup_private;
CREATE SCHEMA mwd_finance_private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
 $$ SELECT nullif(current_setting('fixture.uid',true),'')::uuid $$;
CREATE FUNCTION mwd_pickup_private.has_live_reservation_session_v1() RETURNS boolean
 LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.live',true),'')::boolean $$;
CREATE TABLE mwd_finance_private.demo_fee_routes(real_payments_enabled boolean NOT NULL);
INSERT INTO mwd_finance_private.demo_fee_routes VALUES(false);
CREATE TABLE public.mwd_payment_requests(id uuid PRIMARY KEY,merchant_user_id uuid NOT NULL,
 amount_cents bigint NOT NULL,currency_code text NOT NULL,status text NOT NULL,created_at timestamptz DEFAULT now());
CREATE TABLE public.mwd_operations(id uuid PRIMARY KEY,actor_id uuid,request_id uuid,kind text,
 source_user_id uuid,destination_user_id uuid,amount_cents bigint,created_at timestamptz DEFAULT now());
CREATE TABLE public.mwd_wallets(user_id uuid PRIMARY KEY,account_code text UNIQUE,balance bigint);
CREATE FUNCTION public.mwd_pay_merchant_demo(p_payment_id uuid) RETURNS jsonb LANGUAGE plpgsql
 SECURITY DEFINER SET search_path='' AS $$ BEGIN RETURN '{}'::jsonb; END; $$;
CREATE FUNCTION public.mwd_history_demo() RETURNS jsonb LANGUAGE sql STABLE
 SECURITY DEFINER SET search_path='' AS $$ SELECT '[]'::jsonb $$;
REVOKE ALL ON FUNCTION public.mwd_pay_merchant_demo(uuid),public.mwd_history_demo() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mwd_pay_merchant_demo(uuid),public.mwd_history_demo() TO authenticated;
CREATE FUNCTION public.mwd_transfer_demo(code text, cents bigint, ref uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); dest uuid; op uuid:=gen_random_uuid();
BEGIN
 IF EXISTS(SELECT 1 FROM public.mwd_operations WHERE request_id=ref AND actor_id=actor)
 THEN RETURN jsonb_build_object('status','already_processed'); END IF;
 SELECT user_id INTO STRICT dest FROM public.mwd_wallets WHERE account_code=code;
 UPDATE public.mwd_wallets SET balance=balance-cents WHERE user_id=actor;
 UPDATE public.mwd_wallets SET balance=balance+cents WHERE user_id=dest;
 INSERT INTO public.mwd_operations(id,actor_id,request_id,kind,source_user_id,destination_user_id,amount_cents)
 VALUES(op,actor,ref,'transfer',actor,dest,cents);
 IF current_setting('fixture.wrong_operation',true)='yes' THEN
  RETURN jsonb_build_object('status','ok','operation_id','00000000-0000-0000-0000-000000000020');
 END IF;
 RETURN jsonb_build_object('status','ok','operation_id',op);
END $$;
INSERT INTO public.mwd_wallets VALUES
 ('00000000-0000-0000-0000-000000000001','A',1000),
 ('00000000-0000-0000-0000-000000000002','B',1000),
 ('00000000-0000-0000-0000-000000000003','C',1000);
INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents,currency_code,status) VALUES
 ('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000002',100,'MWD','paid');
""")
sql("""
INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents,currency_code,status) VALUES
 ('00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000002',100,'MWD','pending');
INSERT INTO public.mwd_operations(id,actor_id,request_id,kind,source_user_id,destination_user_id,amount_cents,created_at) VALUES
 ('00000000-0000-0000-0000-000000000020','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000010','transfer','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002',100,clock_timestamp()),
 ('00000000-0000-0000-0000-000000000021','00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000010','transfer','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002',100,clock_timestamp());
""")
# Fixture-only reversal rehearsal: capture exact pre-install definitions and rows.
# Never use this dynamic capture as a hosted rollback artifact.
sql("""
CREATE SCHEMA fixture_rollback;
REVOKE ALL ON SCHEMA fixture_rollback FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE fixture_rollback.baseline AS
 SELECT oid,(CASE WHEN p.prokind='f' THEN pg_get_functiondef(oid) END) AS definition,to_jsonb(p)-'prosrc' AS metadata
 FROM pg_proc p WHERE oid IN (to_regprocedure('public.mwd_pay_merchant_demo(uuid)'),
                              to_regprocedure('public.mwd_history_demo()'));
CREATE TABLE fixture_rollback.rows_before AS
 SELECT (SELECT jsonb_agg(to_jsonb(p) ORDER BY id) FROM public.mwd_payment_requests p) AS requests,
 (SELECT jsonb_agg(to_jsonb(o) ORDER BY id) FROM public.mwd_operations o) AS operations,
 (SELECT jsonb_agg(to_jsonb(w) ORDER BY user_id) FROM public.mwd_wallets w) AS wallets;
""")
sql("BEGIN;\n" + candidate + "\nCOMMIT;")
sql("""
CREATE TABLE fixture_rollback.installed AS
 SELECT oid,(CASE WHEN p.prokind='f' THEN pg_get_functiondef(oid) END) AS definition,to_jsonb(p)-'prosrc' AS metadata
 FROM pg_proc p WHERE oid IN (to_regprocedure('public.mwd_pay_merchant_demo(uuid)'),
 to_regprocedure('public.mwd_history_demo()'),to_regprocedure('public.mwd_history_receipts_v2_demo()'));
""")
rollback = """
BEGIN;
SET LOCAL lock_timeout='2s';
DO $rollback$
DECLARE baseline_row record;
BEGIN
 IF current_database()<>'mwd_merchant_session_fixture' OR
 (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database())
 IS DISTINCT FROM 'MWD_DISPOSABLE_MERCHANT_SESSION_20261130'
 THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
 LOCK TABLE public.mwd_payment_requests IN SHARE ROW EXCLUSIVE MODE;
 LOCK TABLE mwd_finance_private.demo_merchant_settlements IN ACCESS EXCLUSIVE MODE;
 LOCK TABLE mwd_finance_private.demo_merchant_legacy_unverified IN ACCESS EXCLUSIVE MODE;
 IF EXISTS(SELECT 1 FROM mwd_finance_private.demo_merchant_settlements)
 THEN RAISE EXCEPTION 'ROLLBACK_WOULD_LOSE_VERIFIED_RECEIPTS'; END IF;
 IF EXISTS(SELECT id FROM public.mwd_payment_requests WHERE status='paid'
 EXCEPT SELECT payment_id FROM mwd_finance_private.demo_merchant_legacy_unverified)
 OR EXISTS(SELECT payment_id FROM mwd_finance_private.demo_merchant_legacy_unverified
 EXCEPT SELECT id FROM public.mwd_payment_requests WHERE status='paid')
 THEN RAISE EXCEPTION 'ROLLBACK_LEGACY_SET_CHANGED'; END IF;
 IF (SELECT count(*) FROM fixture_rollback.installed i JOIN pg_proc p USING(oid)
 WHERE i.definition=(CASE WHEN p.prokind='f' THEN pg_get_functiondef(p.oid) END) AND i.metadata=to_jsonb(p)-'prosrc')<>3
 THEN RAISE EXCEPTION 'ROLLBACK_CANDIDATE_DRIFT'; END IF;
 FOR baseline_row IN SELECT * FROM fixture_rollback.baseline LOOP
  EXECUTE baseline_row.definition;
 END LOOP;
 IF (SELECT count(*) FROM fixture_rollback.baseline b JOIN pg_proc p USING(oid)
 WHERE b.definition=(CASE WHEN p.prokind='f' THEN pg_get_functiondef(p.oid) END) AND b.metadata=to_jsonb(p)-'prosrc')<>2
 THEN RAISE EXCEPTION 'ROLLBACK_BASELINE_MISMATCH'; END IF;
END $rollback$;
DROP FUNCTION public.mwd_history_receipts_v2_demo();
DROP TABLE mwd_finance_private.demo_merchant_settlements;
DROP TABLE mwd_finance_private.demo_merchant_legacy_unverified;
COMMIT;
"""
sql(rollback)
check(sql("SELECT to_regprocedure('public.mwd_history_receipts_v2_demo()') IS NULL AND to_regclass('mwd_finance_private.demo_merchant_settlements') IS NULL;").splitlines()[-1]=="t","Fixture rollback removes only new objects")
check(sql("""SELECT requests IS NOT DISTINCT FROM (SELECT jsonb_agg(to_jsonb(p) ORDER BY id) FROM public.mwd_payment_requests p)
 AND operations IS NOT DISTINCT FROM (SELECT jsonb_agg(to_jsonb(o) ORDER BY id) FROM public.mwd_operations o)
 AND wallets IS NOT DISTINCT FROM (SELECT jsonb_agg(to_jsonb(w) ORDER BY user_id) FROM public.mwd_wallets w)
 FROM fixture_rollback.rows_before;""").splitlines()[-1]=="t","Rollback preserves all fixture business rows")
sql("BEGIN;\n" + candidate + "\nCOMMIT;")
# Refresh installation snapshot only after successful exact fixture restoration.
sql("""TRUNCATE fixture_rollback.installed;
INSERT INTO fixture_rollback.installed
 SELECT oid,(CASE WHEN p.prokind='f' THEN pg_get_functiondef(oid) END),to_jsonb(p)-'prosrc'
 FROM pg_proc p WHERE oid IN (to_regprocedure('public.mwd_pay_merchant_demo(uuid)'),
 to_regprocedure('public.mwd_history_demo()'),to_regprocedure('public.mwd_history_receipts_v2_demo()'));""")

def scalar(query):
    return sql(query).splitlines()[-1].strip('"')
a="SET ROLE authenticated; SET fixture.uid='00000000-0000-0000-0000-000000000001';"
c="SET ROLE authenticated; SET fixture.uid='00000000-0000-0000-0000-000000000003';"
active=a+"SET fixture.live='true';"
old="public.mwd_pay_merchant_demo('00000000-0000-0000-0000-000000000010')"
new="public.mwd_pay_merchant_demo('00000000-0000-0000-0000-000000000011')"
for live in ("false",""):
    prefix=a+"SET fixture.live='"+live+"';"
    for call in (new,"public.mwd_history_demo()","public.mwd_history_receipts_v2_demo()"):
        sql(prefix+"SELECT "+call+";","Inicia" if "history" in call else "Debes iniciar sesion")
sql("SET ROLE anon; SELECT public.mwd_history_receipts_v2_demo();","permission denied")
for table in ("demo_merchant_legacy_unverified","demo_merchant_settlements"):
    sql("SET ROLE authenticated; SELECT * FROM mwd_finance_private."+table+";","permission denied")
check(scalar("SELECT count(*) FROM mwd_finance_private.demo_merchant_legacy_unverified;")=="1","Legacy marker only")
check(scalar("SELECT count(*) FROM mwd_finance_private.demo_merchant_settlements;")=="0","No inferred link")
sql(active+"SELECT "+old+";","Solicitud ya pagada")
check(scalar(active+"SELECT e->>'receipt_status' FROM jsonb_array_elements(public.mwd_history_receipts_v2_demo()) e WHERE e->>'id'='00000000-0000-0000-0000-000000000020';")=="legacy_unverified","Historical receipt uncertain")
check(scalar(active+"SELECT e->>'receipt_status' FROM jsonb_array_elements(public.mwd_history_receipts_v2_demo()) e WHERE e->>'id'='00000000-0000-0000-0000-000000000021';")=="ordinary","Reject actor mismatch")
check(scalar(active+"SELECT "+new+"->>'status';")=="ok","New payment")
check(scalar(active+"SELECT "+new+"->>'status';")=="already_processed","Retry")
sql(c+"SET fixture.live='true'; SELECT "+new+";","Solicitud ya pagada")
check(scalar(active+"SELECT count(*) FROM jsonb_array_elements(public.mwd_history_receipts_v2_demo()) e WHERE e->>'receipt_status'='merchant_verified';")=="1","Verified new receipt")
check(scalar(c+"SET fixture.live='true'; SELECT jsonb_array_length(public.mwd_history_receipts_v2_demo());")=="0","Third-party privacy")
check(scalar("SELECT count(*) FROM public.mwd_operations;")=="3","Only one new operation")
check(scalar("SELECT count(*) FROM mwd_finance_private.demo_merchant_settlements;")=="1","Only one verified link")
check(scalar("SELECT string_agg(balance::text,',' ORDER BY account_code) FROM public.mwd_wallets;")=="900,1100,1000","No extra debit")
print("PASS legacy preserved without links, false/null session denied, conservative receipt matching, new verified payment and single debit")

# Fault injection: the simulated transfer writes but returns another operation.
# The merchant RPC must reject and roll back every write in the same statement.
sql("INSERT INTO public.mwd_payment_requests(id,merchant_user_id,amount_cents,currency_code,status) VALUES ('00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000002',100,'MWD','pending');")
third="public.mwd_pay_merchant_demo('00000000-0000-0000-0000-000000000012')"
sql(active+"SET fixture.wrong_operation='yes'; SELECT "+third+";","MERCHANT_SETTLEMENT_OPERATION_MISMATCH")
check(scalar("SELECT status FROM public.mwd_payment_requests WHERE id='00000000-0000-0000-0000-000000000012';")=="pending","Failed payment remains pending")
check(scalar("SELECT count(*) FROM public.mwd_operations;")=="3","Fault rolls back transfer")
check(scalar("SELECT count(*) FROM mwd_finance_private.demo_merchant_settlements;")=="1","No false receipt")
check(scalar("SELECT string_agg(balance::text,',' ORDER BY account_code) FROM public.mwd_wallets;")=="900,1100,1000","Fault rolls back balances")
# Equal timestamps across the page boundary: deterministic UUID tie-break.
sql("""INSERT INTO public.mwd_operations(id,actor_id,request_id,kind,source_user_id,destination_user_id,amount_cents,created_at)
 SELECT ('10000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,'00000000-0000-0000-0000-000000000001',gen_random_uuid(),'transfer','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002',100,'2030-01-01T00:00:00Z'::timestamptz FROM generate_series(1,51) n;""")
check(scalar(active+"SELECT jsonb_array_length(public.mwd_history_receipts_v2_demo());")=="50","History cap")
check(scalar(active+"SELECT public.mwd_history_receipts_v2_demo()->0->>'id';")=="10000000-0000-0000-0000-000000000051","Tie newest first")
check(scalar(active+"SELECT public.mwd_history_receipts_v2_demo()->49->>'id';")=="10000000-0000-0000-0000-000000000002","Stable page boundary")
print("PASS wrong operation rollback and stable 50-row history boundary")

# Once a verified receipt exists, reversal is unsafe and must not delete its link.
sql(rollback,"ROLLBACK_WOULD_LOSE_VERIFIED_RECEIPTS")
check(scalar("SELECT count(*) FROM mwd_finance_private.demo_merchant_settlements;")=="1","Verified receipt preserved")
check(scalar(active+"SELECT count(*) FROM jsonb_array_elements(public.mwd_history_demo()) e;")=="50","History remains callable after rejected rollback")
check(scalar("SELECT string_agg(balance::text,',' ORDER BY account_code) FROM public.mwd_wallets;")=="900,1100,1000","Rejected rollback preserves balances")
print("PASS pre-payment committed rollback and reapply; post-payment rollback refused without deleting receipt")
