#!/usr/bin/env python3
"""DRAFT: verify exact integrated conversion function in a disposable PG17 CI fixture only."""
import json
import os
import re
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

if os.environ.get("GITHUB_ACTIONS") != "true" or os.environ.get("MWD_CONVERSION_TEST_AUTHORIZATION") != "CONVERSION_SYNTHETIC_ONLY":
    raise SystemExit("Disposable CI only")
container=os.environ.get("FIXTURE_CONTAINER","")
if not re.fullmatch(r"[a-f0-9]{64}",container):
    raise SystemExit("Invalid fixture container")
root=Path(__file__).resolve().parents[2]
db="mwd_conversion_integrated_expiry_fixture"
schema="mwd_swap_private"
def sql(query,label="fixture",error=None):
    p=subprocess.run(["docker","exec","-i","-e","PGAPPNAME="+label,container,
                      "psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","postgres","-d",db],
                     input=query,text=True,capture_output=True,timeout=30)
    if error:
        if p.returncode==0 or error not in p.stderr:
            raise AssertionError("Expected rejection: "+error+"; "+p.stderr)
    elif p.returncode:
        raise RuntimeError(p.stderr)
    return p.stdout.strip()

def check(ok,msg):
    if not ok:
        raise AssertionError(msg)

def wait_for(query,timeout=5):
    deadline=time.monotonic()+timeout
    while time.monotonic()<deadline:
        if sql(query)=="t":
            return
        time.sleep(.05)
    raise AssertionError("Required observed lock state not reached")

check(sql(f"""SELECT current_database()='{db}'
 AND current_setting('server_version_num')::int/10000=17
 AND shobj_description((SELECT oid FROM pg_database WHERE datname=current_database()),'pg_database')
     ='MWD_DISPOSABLE_CONVERSION_INTEGRATED_EXPIRY_20261208'
 AND NOT EXISTS(SELECT 1 FROM pg_namespace WHERE nspname IN ('auth','mwd_pickup_private','mwd_swap_private'))
 AND NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role'))
 AND NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public')
 ;""")=="t","Pre-marked empty PG17 fixture required")
sql("""
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA mwd_pickup_private;
CREATE SCHEMA mwd_swap_private;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean NOT NULL DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users(id),not_after timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.user_id',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('fixture.jwt',true),'')::jsonb,'{}'::jsonb) $$;
CREATE TABLE mwd_swap_private.demo_quotes(
 id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id),
 status text NOT NULL CHECK(status IN ('quoted','executed')),
 from_asset text NOT NULL,to_asset text NOT NULL CHECK(to_asset<>from_asset),
 amount_in_micro bigint NOT NULL CHECK(amount_in_micro>0),
 amount_out_micro bigint NOT NULL CHECK(amount_out_micro>0),
 fee_out_micro bigint NOT NULL,stable_per_coin numeric NOT NULL,
 expires_at timestamptz NOT NULL,executed_at timestamptz);
CREATE TABLE mwd_swap_private.demo_conversions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),quote_id uuid UNIQUE NOT NULL REFERENCES mwd_swap_private.demo_quotes(id),
 user_id uuid NOT NULL REFERENCES auth.users(id),from_asset text NOT NULL,to_asset text NOT NULL,
 amount_in_micro bigint NOT NULL,amount_out_micro bigint NOT NULL,fee_out_micro bigint NOT NULL,stable_per_coin numeric NOT NULL);
CREATE TABLE mwd_swap_private.demo_pool(asset_code text PRIMARY KEY,balance_micro bigint NOT NULL CHECK(balance_micro>=0));
CREATE TABLE mwd_swap_private.demo_balances(user_id uuid REFERENCES auth.users(id),asset_code text,balance_micro bigint NOT NULL CHECK(balance_micro>=0),updated_at timestamptz,PRIMARY KEY(user_id,asset_code));
CREATE TABLE mwd_swap_private.demo_journal(conversion_id uuid REFERENCES mwd_swap_private.demo_conversions(id),asset_code text,account_type text,delta_micro bigint,PRIMARY KEY(conversion_id,asset_code,account_type));
-- Synthetic dependency: all account balances are preseeded; no provisioning path tested.
CREATE FUNCTION mwd_swap_private.ensure_demo_balances(u uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF (SELECT count(*) FROM mwd_swap_private.demo_balances WHERE user_id=u)<>2 THEN
  RAISE EXCEPTION 'Fixture balances missing';
 END IF;
END $$;
REVOKE ALL ON SCHEMA auth,mwd_pickup_private,mwd_swap_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA auth,mwd_swap_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION mwd_swap_private.ensure_demo_balances(uuid) FROM PUBLIC,anon,authenticated;
""")
sql((root/"scripts/proposals/demo-reservation-session-guard.sql").read_text())
# Load only the exact integrated confirmation definition, never the whole proposal.
source=(root/"scripts/proposals/demo-financial-live-session-guard.sql").read_text()
start="CREATE OR REPLACE FUNCTION public.mwd_conversion_confirm_demo(p_quote_id uuid)"
end="CREATE OR REPLACE FUNCTION public.mwd_conversion_quote_demo("
if source.count(start)!=1 or source.count(end)!=1:
    raise AssertionError("Unexpected proposal structure")
candidate=source.split(start,1)[1].split(end,1)[0].strip()
candidate=start+"\n"+candidate
check(candidate.count("v_quote.expires_at<=clock_timestamp()")==2,"Two expiry guards")
check(candidate.count("has_live_reservation_session_v1()")==1,"Original session guard")
check(candidate.count("has_live_conversion_session_now_v1()")==2,"Fresh session rechecks")
helper_start="CREATE FUNCTION mwd_pickup_private.has_live_conversion_session_now_v1()"
if source.count(helper_start)!=1:
    raise AssertionError("Missing exact private helper")
sql(helper_start+source.split(helper_start,1)[1].split(start,1)[0])
check(sql("""SELECT p.provolatile='v' AND NOT p.prosecdef
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE')
 AND NOT has_function_privilege('service_role',p.oid,'EXECUTE')
 FROM pg_proc p WHERE p.oid='mwd_pickup_private.has_live_conversion_session_now_v1()'::regprocedure;""")=="t","Private fresh guard")
sql(candidate)
sig="public.mwd_conversion_confirm_demo(uuid)"
sql(f"REVOKE ALL ON FUNCTION {sig} FROM PUBLIC; GRANT EXECUTE ON FUNCTION {sig} TO authenticated;")
check(sql(f"""SELECT p.prosecdef AND p.provolatile='v'
 AND p.proconfig=ARRAY['search_path=""']::text[]
 AND has_function_privilege('authenticated',p.oid,'EXECUTE')
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 FROM pg_proc p WHERE p.oid='{sig}'::regprocedure;""")=="t","RPC attributes and permissions")

def uid(n):
    return "00000000-0000-4000-8000-"+str(n).zfill(12)

owner,session,other,other_session=map(uid,range(1,5))
sql(f"INSERT INTO auth.users(id) VALUES('{owner}'),('{other}'); INSERT INTO auth.sessions VALUES('{session}','{owner}',NULL),('{other_session}','{other}',NULL); INSERT INTO {schema}.demo_pool VALUES('COIN',50000000),('STABLE',50000000); INSERT INTO {schema}.demo_balances(user_id,asset_code,balance_micro) VALUES('{owner}','COIN',10000000),('{owner}','STABLE',10000000),('{other}','COIN',10000000),('{other}','STABLE',10000000);")

def seed(n,seconds):
    q=uid(n)
    sql(f"INSERT INTO {schema}.demo_quotes(id,user_id,status,from_asset,to_asset,amount_in_micro,amount_out_micro,fee_out_micro,stable_per_coin,expires_at) VALUES('{q}','{owner}','quoted','COIN','STABLE',1000000,2000000,0,2,clock_timestamp()+interval '{seconds} seconds');")
    return q

def confirm(q,label="fixture",error=None,user=owner,sid=session):
    claims=json.dumps({"role":"authenticated","is_anonymous":False,"session_id":sid})
    return sql(f"SET ROLE authenticated; SET fixture.user_id='{user}'; SET fixture.jwt='{claims}'; SELECT public.mwd_conversion_confirm_demo('{q}');",label,error)

def snapshot():
    return tuple(sql(f"SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb) FROM {schema}.{t} t;")
                 for t in ("demo_quotes","demo_pool","demo_balances","demo_conversions","demo_journal"))

def journal_ok(q):
    return sql(f"""SELECT count(*)=4 AND count(DISTINCT j.asset_code)=2 AND
     count(*) FILTER(WHERE j.account_type='user')=2 AND
     sum(j.delta_micro) FILTER(WHERE j.asset_code='COIN')=0 AND
     sum(j.delta_micro) FILTER(WHERE j.asset_code='STABLE')=0
     FROM {schema}.demo_journal j JOIN {schema}.demo_conversions c ON c.id=j.conversion_id WHERE c.quote_id='{q}';""")=="t"

def late(n,kind,corrected):
    q=seed(n,5)
    before=snapshot()
    lock=(f"SELECT asset_code FROM {schema}.demo_pool WHERE asset_code='COIN' FOR UPDATE"
          if kind=="pool" else f"SELECT asset_code FROM {schema}.demo_balances WHERE user_id='{owner}' AND asset_code='COIN' FOR UPDATE")
    with ThreadPoolExecutor(max_workers=2) as executor:
        holder=executor.submit(sql,"BEGIN; "+lock+"; SELECT pg_sleep(7); COMMIT;","expiry_holder")
        wait_for("SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='expiry_holder' AND wait_event='PgSleep');")
        attempt=executor.submit(confirm,q,"expiry_waiter","Cotización vencida" if corrected else None)
        wait_for(f"""SELECT EXISTS(SELECT 1 FROM pg_stat_activity a JOIN pg_stat_activity h ON h.pid=ANY(pg_blocking_pids(a.pid))
          WHERE a.application_name='expiry_waiter' AND h.application_name='expiry_holder' AND a.wait_event_type='Lock')
          AND EXISTS(SELECT 1 FROM {schema}.demo_quotes WHERE id='{q}' AND clock_timestamp()<expires_at);""",4)
        holder.result()
        result=attempt.result()
    check(sql(f"SELECT expires_at<=clock_timestamp() FROM {schema}.demo_quotes WHERE id='{q}';")=="t","Expiry passed")
    if corrected:
        check(snapshot()==before,"No quote, balance, pool, conversion or journal mutation on rejection")
    else:
        check(json.loads(result)["status"]=="ok" and journal_ok(q),"Original late conversion reproduced with four balanced entries")
    print("PASS: "+kind+" wait, "+("corrected rejects without mutation" if corrected else "original accepts late"))

# Only exercise the new integrated revision; historical vulnerable baseline
# and rollback rehearsals remain unchanged and are not repeated.
late(10,"pool",True)
late(11,"wallet",True)
q=seed(12,60)
before=snapshot()
confirm(q,error="Cotización no disponible",user=other,sid=other_session)
check(snapshot()==before,"Foreign owner cannot mutate")
result=json.loads(confirm(q))
check(result["status"]=="ok" and result["realPaymentsEnabled"] is False and journal_ok(q),"Valid conversion")
sql(f"UPDATE {schema}.demo_quotes SET expires_at=clock_timestamp()-interval '1 second' WHERE id='{q}';")
before=snapshot()
retry=json.loads(confirm(q))
check(retry["status"]=="already_processed" and retry["conversionId"]==result["conversionId"] and snapshot()==before,"Same conversion replay")
# Observe lock contention before committing revocation or letting session expire.
def session_during_wait(n,reason):
    q=seed(n,60)
    before=snapshot()
    if reason=="expiry":
        sql(f"UPDATE auth.sessions SET not_after=clock_timestamp()+interval '5 seconds' WHERE id='{session}';")
    with ThreadPoolExecutor(max_workers=2) as executor:
        holder=executor.submit(sql,f"BEGIN; SELECT asset_code FROM {schema}.demo_pool WHERE asset_code='COIN' FOR UPDATE; SELECT pg_sleep(7); COMMIT;","session_holder")
        wait_for("SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='session_holder' AND wait_event='PgSleep');")
        attempt=executor.submit(confirm,q,"session_waiter","Inicia sesión")
        wait_for("""SELECT EXISTS(SELECT 1 FROM pg_stat_activity a JOIN pg_stat_activity h ON h.pid=ANY(pg_blocking_pids(a.pid))
          WHERE a.application_name='session_waiter' AND h.application_name='session_holder' AND a.wait_event_type='Lock');""",4)
        if reason=="revocation":
            sql(f"DELETE FROM auth.sessions WHERE id='{session}';")
        else:
            check(sql(f"SELECT not_after>clock_timestamp() FROM auth.sessions WHERE id='{session}';")=="t","Session live during observed wait")
        holder.result()
        attempt.result()
    check(snapshot()==before,"No financial mutations after "+reason)
    if reason=="expiry":
        check(sql(f"SELECT not_after<=clock_timestamp() FROM auth.sessions WHERE id='{session}';")=="t","Session expired")
        sql(f"UPDATE auth.sessions SET not_after=NULL WHERE id='{session}';")
    else:
        sql(f"INSERT INTO auth.sessions VALUES('{session}','{owner}',NULL);")
    print("PASS: session "+reason+" during observed pool lock")
session_during_wait(13,"expiry")
session_during_wait(14,"revocation")
sql(f"DELETE FROM auth.sessions WHERE id='{session}';")
before=snapshot()
confirm(q,error="Inicia sesión")
check(snapshot()==before,"Previously revoked session cannot replay")
print("PASS: integrated expiry, valid conversion, replay, cross-account denial and previously revoked session")
# No guarantee of atomic revocation after the fresh check or real Supabase Auth behavior.
