#!/usr/bin/env python3
"""Run exact pickup candidate against its reconstructed baseline on disposable PG17."""
import json
import os
import re
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

if os.environ.get("GITHUB_ACTIONS") != "true":
    raise SystemExit("Disposable CI only")
container = os.environ.get("FIXTURE_CONTAINER", "")
if not re.fullmatch(r"[a-f0-9]{64}", container):
    raise SystemExit("Invalid fixture container")
root = Path(__file__).resolve().parents[2]
candidate = (root / "scripts/proposals/demo-pickup-expiry-clock-rehearsal.sql").read_text()
fixture = (root / "tests/financial/pickup-expiry-fixture.sql").read_text()
schema = "mwd_remittance_demo_private"
db = "mwd_pickup_expiry_fixture"

def sql(query, label="fixture", error=None):
    p = subprocess.run(["docker","exec","-i","-e","PGAPPNAME="+label,container,
                        "psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","postgres","-d",db],
                        input=query, text=True, capture_output=True, timeout=30)
    if error:
        if p.returncode == 0 or error not in p.stderr:
            raise AssertionError("Expected rejection: " + error)
    elif p.returncode:
        raise RuntimeError(p.stderr)
    return p.stdout.strip()

def check(condition, message):
    if not condition:
        raise AssertionError(message)

def wait_for(query, deadline=6):
    end = time.monotonic()+deadline
    while time.monotonic()<end:
        if sql(query)=="t":
            return
        time.sleep(0.05)
    raise AssertionError("Required observed database state not reached")

check(sql("SELECT current_database()='mwd_pickup_expiry_fixture' AND current_setting('server_version_num')::int / 10000=17;")=="t","Dedicated PG17")
sql("COMMENT ON DATABASE mwd_pickup_expiry_fixture IS 'MWD_DISPOSABLE_PICKUP_EXPIRY_20261130';")
sql(fixture)
definitions = re.findall(r"CREATE OR REPLACE FUNCTION public\..*?\$function\$;",candidate,re.S)
check(len(definitions)==4,"Four exact candidate definitions")
check(sum(d.count("clock_timestamp()") for d in definitions)==11,"Eleven clock changes only")
# Restore the original source text from the documented reversible transformation.
# The candidate itself checks the pinned MD5 of all four normalized definitions
# and their catalog attributes before replacing anything; never bypass this gate.
sql("\n".join(d.replace("clock_timestamp()","now()") for d in definitions))
signatures = re.findall(r"\('(public\.mwd_owner_[^']+)','[0-9a-f]{32}'\)",candidate)
check(len(signatures)==4,"Four signatures")
for sig in signatures:
    sql("REVOKE ALL ON FUNCTION "+sig+" FROM PUBLIC; GRANT EXECUTE ON FUNCTION "+sig+" TO authenticated;")

def uid(n):
    return "00000000-0000-4000-8000-"+str(n).zfill(12)

def owner_call(expr,label="fixture",error=None):
    return sql("SET ROLE authenticated; SET fixture.owner='true'; SELECT "+expr+";",label,error)

def seed(n):
    o,a=uid(n),uid(n+100)
    sql(f"INSERT INTO {schema}.orders VALUES('{o}','simulated'); INSERT INTO {schema}.payout_assignments VALUES('{a}','{o}','planned');")
    r=json.loads(owner_call(f"public.mwd_owner_issue_pickup_code_demo('{o}','{uid(n+200)}')"))
    check(r["status"]=="active" and r["redeemable"] is False and r["real_payments_enabled"] is False,"Issue synthetic code")
    return o,r["id"],r["demo_code_once"]

def delayed_attempt(n, expected):
    order,sample,code=seed(n)
    owner_call(f"public.mwd_owner_mock_beneficiary_check_demo('{order}','{uid(n+300)}')")
    sql(f"UPDATE {schema}.pickup_code_samples SET expires_at=clock_timestamp()+interval '5 seconds' WHERE id='{sample}';")
    with ThreadPoolExecutor(max_workers=2) as pool:
        holder=pool.submit(sql,f"BEGIN; SELECT id FROM {schema}.pickup_code_samples WHERE id='{sample}' FOR UPDATE; SELECT pg_sleep(7); COMMIT;","pickup_holder")
        wait_for("SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='pickup_holder' AND wait_event='PgSleep');")
        attempt=pool.submit(owner_call,f"public.mwd_owner_try_pickup_code_demo('{order}','{code}','{uid(n+400)}')","pickup_waiter")
        wait_for(f"SELECT EXISTS(SELECT 1 FROM pg_stat_activity a, {schema}.pickup_code_samples s WHERE a.application_name='pickup_waiter' AND a.wait_event_type='Lock' AND s.id='{sample}' AND a.xact_start<s.expires_at AND clock_timestamp()<s.expires_at);",4)
        holder.result()
        result=json.loads(attempt.result())
    check(result["status"]==expected,"Expected differential status "+expected)
    check(result["accepted"] is (expected=="consumed"),"Acceptance matches state")
    check(result["real_payments_enabled"] is False and result["redeemable"] is False,"Never real money")
    check(sql(f"SELECT status FROM {schema}.pickup_code_samples WHERE id='{sample}';")==expected,"Persisted state")
    check(sql(f"SELECT count(*) FROM {schema}.pickup_code_events WHERE sample_id='{sample}' AND action='{expected}';")=="1","Exactly one terminal event")

# Pin validation is independent of the candidate commit.
for sig, fingerprint in re.findall(r"\('(public\.mwd_owner_[^']+)','([0-9a-f]{32})'\)",candidate):
    check(sql(f"SELECT md5(pg_get_functiondef('{sig}'::regprocedure));")==fingerprint,"Exact original definition: "+sig)
delayed_attempt(10,"consumed")
sql(candidate)
delayed_attempt(20,"expired")
print("PASS: exact original and candidate compared under observed row lock across expiry; original consumes, candidate rejects")
