#!/usr/bin/env python3
"""Disposable PG17 regression: expiry during pool or wallet lock wait."""
import json
import os
import re
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

if os.environ.get("GITHUB_ACTIONS") != "true":
    raise SystemExit("Disposable CI only")
container=os.environ.get("FIXTURE_CONTAINER","")
if not re.fullmatch(r"[a-f0-9]{64}",container):
    raise SystemExit("Invalid fixture container")
root=Path(__file__).resolve().parents[2]
db="mwd_conversion_final_expiry_fixture"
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

check(sql(f"SELECT current_database()='{db}' AND current_setting('server_version_num')::int/10000=17;")=="t","PG17 dedicated database")
sql(f"COMMENT ON DATABASE {db} IS 'MWD_DISPOSABLE_CONVERSION_FINAL_EXPIRY_20261203';")
sql("""
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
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
sql((root/"tests/financial/conversion-final-expiry-baseline.sql").read_text())
sig="public.mwd_conversion_confirm_demo(uuid)"
sql(f"REVOKE ALL ON FUNCTION {sig} FROM PUBLIC; GRANT EXECUTE ON FUNCTION {sig} TO authenticated;")
check(sql(f"SELECT md5(pg_get_functiondef('{sig}'::regprocedure));")=="e366f92dbf9487037fb40dba122f44ec","Exact original definition")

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

late(10,"pool",False)
late(11,"wallet",False)
sql((root/"scripts/proposals/demo-conversion-final-expiry-rehearsal.sql").read_text())
late(12,"pool",True)
late(13,"wallet",True)
q=seed(14,60)
before=snapshot()
confirm(q,error="Cotización no disponible",user=other,sid=other_session)
check(snapshot()==before,"Foreign user denied without mutation")
result=json.loads(confirm(q))
check(result["status"]=="ok" and result["realPaymentsEnabled"] is False and journal_ok(q),"Valid simulated conversion")
sql(f"UPDATE {schema}.demo_quotes SET expires_at=clock_timestamp()-interval '1 second' WHERE id='{q}';")
before=snapshot()
retry=json.loads(confirm(q))
check(retry["status"]=="already_processed" and retry["conversionId"]==result["conversionId"] and snapshot()==before,"Replay after expiry returns same conversion without writes")
print("PASS: final expiry differential, valid conversion, foreign account denial and idempotent replay; synthetic auth and balances only")


# Targeted committed reversal checks: do not exercise vulnerable late expiry again.
rollback=(root/"scripts/proposals/demo-conversion-final-expiry-rollback-rehearsal.sql").read_text()
before=snapshot()
metadata_query=f"SELECT (to_jsonb(p)-'prosrc')::text FROM pg_proc p WHERE p.oid='{sig}'::regprocedure;"
metadata=sql(metadata_query)
candidate_body=sql(f"SELECT pg_get_functiondef('{sig}'::regprocedure);")
candidate_digest=sql(f"SELECT md5(pg_get_functiondef('{sig}'::regprocedure));")
check(candidate_digest!="e366f92dbf9487037fb40dba122f44ec","Candidate installed")
# Refuse drift in function attributes without changing the function body.
sql(f"ALTER FUNCTION {sig} STABLE;")
sql(rollback,error="CONFIRMATION_BASELINE_MISMATCH")
check(sql(f"SELECT provolatile FROM pg_proc WHERE oid='{sig}'::regprocedure;")=="s","Rejected rollback preserves drift")
check(snapshot()==before,"Rejected rollback leaves financial data unchanged")
sql(f"ALTER FUNCTION {sig} VOLATILE;")
# Refuse unexpected body with unchanged attributes; then recover exact candidate.
sql(candidate_body.replace("  v_locked integer;", "  v_locked integer; -- synthetic drift") + ";")
check(sql(f"SELECT md5(pg_get_functiondef('{sig}'::regprocedure));")!=candidate_digest,"Body drift established")
sql(rollback,error="CONFIRMATION_BASELINE_MISMATCH")
check(snapshot()==before,"Rejected body drift leaves data unchanged")
sql(candidate_body+";")
check(sql(metadata_query)==metadata,"Candidate metadata restored")
sql(rollback)
check(sql(f"SELECT md5(pg_get_functiondef('{sig}'::regprocedure));")=="e366f92dbf9487037fb40dba122f44ec","Exact original definition restored after commit")
check(sql(metadata_query)==metadata,"Rollback preserves metadata and ACL")
check(snapshot()==before,"Rollback preserves all five financial tables")
sql(rollback,error="CONFIRMATION_BASELINE_MISMATCH")
check(snapshot()==before,"Repeated rollback rejected without mutation")
# Leave the disposable fixture with the safer candidate installed.
sql((root/"scripts/proposals/demo-conversion-final-expiry-rehearsal.sql").read_text())
check(sql(f"SELECT md5(pg_get_functiondef('{sig}'::regprocedure));")==candidate_digest,"Exact candidate reapplied")
check(sql(metadata_query)==metadata and snapshot()==before,"Reapply preserves metadata and data")
print("PASS: committed reversal, drift refusal, exact metadata and five-table preservation, reapply")


# Use the exact hosted provisioning helper for a separate disposable regression.
# Existing auth functions, rows and all other table definitions remain synthetic.
sql("""
DROP FUNCTION mwd_swap_private.ensure_demo_balances(uuid);
ALTER TABLE mwd_swap_private.demo_balances ALTER COLUMN updated_at SET DEFAULT now();
CREATE OR REPLACE FUNCTION mwd_swap_private.ensure_demo_balances(p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if p_user is null then raise exception 'Sesión requerida' using errcode='42501'; end if;
  -- Bono ficticio concedido una sola vez a cada usuario de prueba.
  insert into mwd_swap_private.demo_balances(user_id,asset_code,balance_micro)
  values (p_user,'COIN',100000000),(p_user,'STABLE',1000000000)
  on conflict (user_id,asset_code) do nothing;
end; $function$;
REVOKE ALL ON FUNCTION mwd_swap_private.ensure_demo_balances(uuid) FROM PUBLIC,anon,authenticated;
""")
check(sql("SELECT md5(pg_get_functiondef('mwd_swap_private.ensure_demo_balances(uuid)'::regprocedure));")=="3ffe36ccebb68e4bd87cbe4eb5d17366","Exact hosted provisioning definition")
fresh,fresh_session,partial,partial_session=map(uid,range(20,24))
sql(f"INSERT INTO auth.users(id) VALUES('{fresh}'),('{partial}'); INSERT INTO auth.sessions VALUES('{fresh_session}','{fresh}',NULL),('{partial_session}','{partial}',NULL);")
def provision_quote(n,user,seconds):
    q=uid(n)
    sql(f"INSERT INTO {schema}.demo_quotes(id,user_id,status,from_asset,to_asset,amount_in_micro,amount_out_micro,fee_out_micro,stable_per_coin,expires_at) VALUES('{q}','{user}','quoted','COIN','STABLE',1000000,2000000,0,2,clock_timestamp()+interval '{seconds} seconds');")
    return q

def balances(user):
    return json.loads(sql(f"SELECT coalesce(jsonb_object_agg(asset_code,balance_micro),'{{}}'::jsonb) FROM {schema}.demo_balances WHERE user_id='{user}';"))

q=provision_quote(24,fresh,5)
before=snapshot()
check(balances(fresh)=={},"Fresh account has no provisioned balances")
with ThreadPoolExecutor(max_workers=2) as executor:
    holder=executor.submit(sql,f"BEGIN; SELECT asset_code FROM {schema}.demo_pool WHERE asset_code='COIN' FOR UPDATE; SELECT pg_sleep(7); COMMIT;","provision_holder")
    wait_for("SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='provision_holder' AND wait_event='PgSleep');")
    attempt=executor.submit(confirm,q,"provision_waiter","Cotización vencida",fresh,fresh_session)
    wait_for(f"""SELECT EXISTS(SELECT 1 FROM pg_stat_activity a JOIN pg_stat_activity h ON h.pid=ANY(pg_blocking_pids(a.pid))
      WHERE a.application_name='provision_waiter' AND h.application_name='provision_holder' AND a.wait_event_type='Lock')
      AND EXISTS(SELECT 1 FROM {schema}.demo_quotes WHERE id='{q}' AND clock_timestamp()<expires_at);""",4)
    holder.result()
    attempt.result()
check(snapshot()==before and balances(fresh)=={},"Expired conversion rolls back newly provisioned bonus and all financial changes")
q=provision_quote(25,fresh,60)
result=json.loads(confirm(q,user=fresh,sid=fresh_session))
check(result["status"]=="ok" and result["realPaymentsEnabled"] is False and journal_ok(q),"Fresh account conversion balances journal")
check(balances(fresh)=={"COIN":99000000,"STABLE":1002000000},"One-time simulated bonus and conversion amounts")
before=snapshot()
retry=json.loads(confirm(q,user=fresh,sid=fresh_session))
check(retry["status"]=="already_processed" and retry["conversionId"]==result["conversionId"] and snapshot()==before,"Replay does not credit another bonus")
# Missing one balance must not reset the existing balance.
sql(f"INSERT INTO {schema}.demo_balances(user_id,asset_code,balance_micro) VALUES('{partial}','COIN',3000000);")
q=provision_quote(26,partial,60)
result=json.loads(confirm(q,user=partial,sid=partial_session))
check(result["status"]=="ok" and journal_ok(q),"Partial account conversion balances journal")
check(balances(partial)=={"COIN":2000000,"STABLE":1002000000},"Existing balance preserved, missing asset initialized")
print("PASS: exact provisioning helper; expired bonus rollback, fresh and partial accounts, no duplicate bonus")
