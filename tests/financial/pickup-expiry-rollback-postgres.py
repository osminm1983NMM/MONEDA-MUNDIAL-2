#!/usr/bin/env python3
"""Rehearse rollback in CI without repeating the approved timing cases."""
import hashlib
import os
import re
import subprocess
from pathlib import Path

if os.environ.get("GITHUB_ACTIONS") != "true":
    raise SystemExit("Disposable CI only")
container = os.environ.get("FIXTURE_CONTAINER","")
if not re.fullmatch(r"[a-f0-9]{64}",container):
    raise SystemExit("Invalid container")
root=Path(__file__).resolve().parents[2]
proposal=root/"scripts/proposals"
candidate=(proposal/"demo-pickup-expiry-clock-rehearsal.sql").read_text()
rollback=(proposal/"demo-pickup-expiry-rollback-rehearsal.sql").read_text()
fixture=(root/"tests/financial/pickup-expiry-fixture.sql").read_text()
schema="mwd_remittance_demo_private"

def sql(query, error=None):
    p=subprocess.run(["docker","exec","-i",container,"psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","postgres","-d","mwd_pickup_expiry_fixture"],input=query,text=True,capture_output=True,timeout=30)
    if error:
        if p.returncode==0 or error not in p.stderr:
            raise AssertionError("Expected rejection: "+error)
    elif p.returncode:
        raise RuntimeError(p.stderr)
    return p.stdout.strip()

def check(test,message):
    if not test:
        raise AssertionError(message)

marker="COMMENT ON DATABASE mwd_pickup_expiry_fixture IS 'MWD_DISPOSABLE_PICKUP_EXPIRY_20261130';"
check(sql("SELECT current_database()='mwd_pickup_expiry_fixture' AND current_setting('server_version_num')::int/10000=17;")=="t","Dedicated PG17")
sql(marker)
sql(fixture)
defs=re.findall(r"CREATE OR REPLACE FUNCTION public\..*?\$function\$;",candidate,re.S)
pins=re.findall(r"\('(public\.mwd_owner_[^']+)','([0-9a-f]{32})'\)",candidate)
check(len(defs)==len(pins)==4,"Exact function set")
check(re.findall(r"CREATE OR REPLACE FUNCTION public\..*?\$function\$;",rollback,re.S)==[d.replace("clock_timestamp()","now()") for d in defs],"Exact inverse source")
sql("\n".join(d.replace("clock_timestamp()","now()") for d in defs))
for sig,pin in pins:
    sql("REVOKE ALL ON FUNCTION "+sig+" FROM PUBLIC; GRANT EXECUTE ON FUNCTION "+sig+" TO authenticated;")
    check(sql(f"SELECT md5(pg_get_functiondef('{sig}'::regprocedure));")==pin,"Original pin")

def catalog():
    names=",".join("'"+sig+"'::regprocedure" for sig,_ in pins)
    return sql(f"SELECT jsonb_agg(to_jsonb(p) ORDER BY p.oid) FROM pg_proc p WHERE oid IN ({names});")

def rows_digest():
    digest=hashlib.sha256()
    for table in ("orders","payout_assignments","pickup_code_samples","pickup_code_events","pickup_code_attempts"):
        digest.update(sql(f"SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb) FROM {schema}.{table} t;").encode())
    digest.update(sql(f"SELECT last_value,is_called FROM {schema}.pickup_code_events_id_seq;").encode())
    return digest.hexdigest()

o="00000000-0000-4000-8000-000000000001"
a="00000000-0000-4000-8000-000000000002"
req="00000000-0000-4000-8000-000000000003"
sql(f"INSERT INTO {schema}.orders VALUES('{o}','simulated'); INSERT INTO {schema}.payout_assignments VALUES('{a}','{o}','planned');")
sql(f"SET ROLE authenticated; SET fixture.owner='true'; SELECT public.mwd_owner_issue_pickup_code_demo('{o}','{req}');")
sql(f"SET ROLE authenticated; SET fixture.owner='true'; SELECT public.mwd_owner_try_pickup_code_demo('{o}','wrong','{a}');")
original=catalog()
data=rows_digest()
sql(rollback,"PICKUP_EXPIRY_BASELINE_MISMATCH")
check(catalog()==original and rows_digest()==data,"Reject rollback of original atomically")
sql(candidate)
corrected=catalog()
check(corrected!=original and rows_digest()==data,"Apply correction without data mutation")
sql("COMMENT ON DATABASE mwd_pickup_expiry_fixture IS NULL;")
sql(rollback,"DISPOSABLE_PICKUP_EXPIRY_FIXTURE_REQUIRED")
check(catalog()==corrected and rows_digest()==data,"Wrong marker rejected atomically")
sql(marker)
sig=pins[0][0]
sql("GRANT EXECUTE ON FUNCTION "+sig+" TO anon;")
drifted=catalog()
sql(rollback,"PICKUP_EXPIRY_BASELINE_MISMATCH")
check(catalog()==drifted and rows_digest()==data,"ACL drift rejected atomically")
sql("REVOKE EXECUTE ON FUNCTION "+sig+" FROM anon;")
# ACL ordering may differ after GRANT/REVOKE; capture the corrected state.
corrected=catalog()
sql(rollback)
# Compare all original normalized definitions and attributes except ACL array order.
for sig,pin in pins:
    check(sql(f"SELECT md5(pg_get_functiondef('{sig}'::regprocedure));")==pin,"Restored original pin")
check(rows_digest()==data,"All five relations and event sequence preserved")
sql(candidate)
check(catalog()==corrected and rows_digest()==data,"Reapply corrected definitions exactly")
print("PASS: guarded rollback, refusal on wrong state/marker/ACL, unchanged fixture data, reapply")
