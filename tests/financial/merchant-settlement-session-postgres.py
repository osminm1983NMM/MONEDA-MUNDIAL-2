#!/usr/bin/env python3
"""Isolated merchant candidate integration; simulated Auth and transfer dependency."""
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
candidate = (root / "database/replay/merchant-settlement-session-combined-candidate.sql").read_text()

def sql(query, error=None):
    result = subprocess.run(["docker", "exec", "-i", container, "psql", "-X", "-q",
        "--csv", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "mwd_demo_isolated"],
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
COMMENT ON DATABASE mwd_demo_isolated IS 'MWD_DISPOSABLE_CONCURRENCY_TEST_ONLY';
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA mwd_pickup_private;
CREATE SCHEMA mwd_finance_private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
 $$ SELECT nullif(current_setting('fixture.uid',true),'')::uuid $$;
CREATE FUNCTION mwd_pickup_private.has_live_reservation_session_v1() RETURNS boolean
 LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.live',true),'')::boolean $$;
CREATE TABLE mwd_finance_private.demo_fee_routes(real_payments_enabled boolean NOT NULL);
INSERT INTO mwd_finance_private.demo_fee_routes VALUES(false);
CREATE TABLE public.mwd_payment_requests(id uuid PRIMARY KEY,merchant_user_id uuid NOT NULL,
 amount_cents bigint NOT NULL,currency_code text NOT NULL,status text NOT NULL);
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
 RETURN jsonb_build_object('status','ok','operation_id',op);
END $$;
INSERT INTO public.mwd_wallets VALUES
 ('00000000-0000-0000-0000-000000000001','A',1000),
 ('00000000-0000-0000-0000-000000000002','B',1000),
 ('00000000-0000-0000-0000-000000000003','C',1000);
INSERT INTO public.mwd_payment_requests VALUES
 ('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000002',100,'MWD','paid');
""")
sql("BEGIN;\n" + candidate + "\nCOMMIT;", "LEGACY_MERCHANT_SETTLEMENT_RECONCILIATION_REQUIRED")
check(sql("SELECT to_regclass('mwd_finance_private.demo_merchant_settlements') IS NULL;").splitlines()[-1] == "t", "No partial installation")
sql("UPDATE public.mwd_payment_requests SET status='pending';")
sql("BEGIN;\n" + candidate + "\nCOMMIT;")
pay = "public.mwd_pay_merchant_demo('00000000-0000-0000-0000-000000000010')"
a = "SET ROLE authenticated; SET fixture.uid='00000000-0000-0000-0000-000000000001';"
c = "SET ROLE authenticated; SET fixture.uid='00000000-0000-0000-0000-000000000003';"
for live in ("false", ""):
    prefix = a + "SET fixture.live='" + live + "';"
    sql(prefix + "SELECT " + pay + ";", "Debes iniciar sesion")
    sql(prefix + "SELECT public.mwd_history_demo();", "Debes iniciar sesion")
sql("SET ROLE anon; SELECT public.mwd_history_demo();", "permission denied")
sql("SET ROLE authenticated; SELECT * FROM mwd_finance_private.demo_merchant_settlements;", "permission denied")
active = a + "SET fixture.live='true';"
check(sql(active + "SELECT " + pay + "->>'status';").splitlines()[-1] == "ok", "First payment")
check(sql(active + "SELECT " + pay + "->>'status';").splitlines()[-1] == "already_processed", "Idempotent retry")
sql(c + "SET fixture.live='true'; SELECT " + pay + ";", "Solicitud ya pagada")
check(sql(active + "SELECT public.mwd_history_demo()->0->>'is_merchant_payment';").splitlines()[-1] == "true", "Linked history")
check(sql(c + "SET fixture.live='true'; SELECT jsonb_array_length(public.mwd_history_demo());").splitlines()[-1] == "0", "Third-party history isolated")
check(sql("SELECT count(*) FROM public.mwd_operations;").splitlines()[-1] == "1", "No duplicate operation")
check(sql("SELECT count(*) FROM mwd_finance_private.demo_merchant_settlements;").splitlines()[-1] == "1", "Exactly one link")
check(sql("SELECT string_agg(balance::text,',' ORDER BY account_code) FROM public.mwd_wallets;").splitlines()[-1].strip('"') == "900,1100,1000", "Fixture balances conserved")
print("PASS: legacy gate, session false/null, anonymous and direct access denial, single payment, retry, history isolation and fixture balance conservation")
