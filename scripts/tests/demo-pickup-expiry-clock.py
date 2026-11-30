"""Disposable PostgreSQL 17 pickup clock regression, no hosted credentials."""
import json, os, re, subprocess, time, uuid
from pathlib import Path

DB = "mwd_pickup_expiry_fixture"
container = os.environ["MWD_DISPOSABLE_PG_CONTAINER"]
assert re.fullmatch(r"[a-f0-9]{12,64}", container), "Unexpected container ID"
def cmd(db=DB, app="pickup-fixture"):
    return ["docker","exec","-i","-e","PGAPPNAME="+app,container,
            "psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","postgres","-d",db]
def sql(s, db=DB):
    p=subprocess.run(cmd(db),input=s,text=True,capture_output=True,timeout=30)
    if p.returncode: raise RuntimeError(p.stderr.strip())
    return p.stdout.strip()
def uid(): return str(uuid.uuid4())
def check(ok, label):
    if not ok: raise AssertionError(label)
    print("PASS:",label,flush=True)

candidate=Path("scripts/proposals/demo-pickup-expiry-clock-rehearsal.sql").read_text()
defs=re.findall(r"CREATE OR REPLACE FUNCTION public\.mwd_owner_.*?\$function\$;",candidate,re.S)
check(len(defs)==4,"four candidate definitions")
sql("CREATE DATABASE "+DB+";", "postgres")
sql("""
COMMENT ON DATABASE mwd_pickup_expiry_fixture IS 'MWD_DISPOSABLE_PICKUP_EXPIRY_20261130';
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA mwd_remittance_demo_private;
CREATE TABLE mwd_remittance_demo_private.orders(id uuid PRIMARY KEY,status text NOT NULL);
CREATE TABLE mwd_remittance_demo_private.payout_assignments(id uuid PRIMARY KEY,order_id uuid UNIQUE REFERENCES mwd_remittance_demo_private.orders,status text NOT NULL);
CREATE TABLE mwd_remittance_demo_private.pickup_code_samples(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),assignment_id uuid UNIQUE REFERENCES mwd_remittance_demo_private.payout_assignments,
 token_sha256 text NOT NULL,issue_request_id uuid UNIQUE NOT NULL,created_by uuid NOT NULL,
 expires_at timestamptz NOT NULL,status text NOT NULL DEFAULT 'active',failed_attempts int NOT NULL DEFAULT 0 CHECK(failed_attempts BETWEEN 0 AND 5),
 closed_at timestamptz,identity_check_simulated_at timestamptz,identity_check_request_id uuid UNIQUE,consume_request_id uuid UNIQUE);
CREATE TABLE mwd_remittance_demo_private.pickup_code_events(sample_id uuid,actor_id uuid,action text);
CREATE TABLE mwd_remittance_demo_private.pickup_code_attempts(sample_id uuid,request_id uuid,result jsonb,request_fingerprint text,UNIQUE(sample_id,request_id));
-- Synthetic authorization only, not Supabase JWT acceptance.
CREATE FUNCTION mwd_remittance_demo_private.assert_owner() RETURNS uuid LANGUAGE plpgsql AS $$
BEGIN
 IF current_setting('mwd.fixture_owner',true) IS DISTINCT FROM 'yes' THEN RAISE EXCEPTION 'owner required' USING ERRCODE='42501'; END IF;
 RETURN '00000000-0000-4000-8000-000000000001'::uuid;
END $$;
""")
for d in defs:
    original=d.replace("clock_timestamp()","now()")
    sql(original)
for sig in re.findall(r"'(public\.mwd_owner_[^']+)'\s*,\s*'[0-9a-f]{32}'",candidate):
    sql(f"REVOKE ALL ON FUNCTION {sig} FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION {sig} TO authenticated,service_role;")

schema="mwd_remittance_demo_private."
code="DEMO-"+"A"*32
owner="SET mwd.fixture_owner='yes'; "
def seed(kind, seconds):
    order,assignment,sample,request=uid(),uid(),uid(),uid()
    sql(f"INSERT INTO {schema}orders VALUES ('{order}','simulated'); INSERT INTO {schema}payout_assignments VALUES ('{assignment}','{order}','planned');")
    if kind!="issue":
        identity="clock_timestamp()" if kind=="consume" else "NULL"
        sql(f"""INSERT INTO {schema}pickup_code_samples(id,assignment_id,token_sha256,issue_request_id,created_by,expires_at,identity_check_simulated_at)
        VALUES ('{sample}','{assignment}',encode(sha256(convert_to('mwd-pickup-demo-v1:{code}','UTF8')),'hex'),'{uid()}','00000000-0000-4000-8000-000000000001',clock_timestamp()+interval '{seconds} seconds',{identity});""")
    return order,sample,request
def call(kind, order, request):
    if kind=="consume": return f"public.mwd_owner_try_pickup_code_demo('{order}','{code}','{request}')"
    if kind=="identity": return f"public.mwd_owner_mock_beneficiary_check_demo('{order}','{request}')"
    if kind=="cancel": return f"public.mwd_owner_cancel_pickup_code_demo('{order}')"
    return f"public.mwd_owner_issue_pickup_code_demo('{order}','{request}')"
def race(kind, corrected):
    order,sample,request=seed(kind,5)
    tag="pickup-wait-"+uid()
    table="orders" if kind=="issue" else "pickup_code_samples"
    row=order if kind=="issue" else sample
    a=subprocess.Popen(cmd(),stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
    b=None
    try:
        a.stdin.write(f"BEGIN; SELECT id FROM {schema}{table} WHERE id='{row}' FOR UPDATE;\n");a.stdin.flush()
        check(a.stdout.readline().strip()==row,"lock acquired: "+kind)
        b=subprocess.Popen(cmd(app=tag),stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
        b.stdin.write(owner+f"SET statement_timeout='15s'; SELECT {call(kind,order,request)};\n");b.stdin.close();b.stdin=None
        deadline=time.monotonic()+3
        while time.monotonic()<deadline:
            if sql(f"SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='{tag}' AND wait_event_type='Lock');")=="t": break
            time.sleep(.1)
        else: raise AssertionError("No observed lock wait")
        if kind!="issue":
            check(sql(f"SELECT clock_timestamp()<expires_at FROM {schema}pickup_code_samples WHERE id='{sample}';")=="t","request waiting before expiration")
            sql(f"SELECT pg_sleep(GREATEST(0,extract(epoch FROM (expires_at-clock_timestamp())))+0.25) FROM {schema}pickup_code_samples WHERE id='{sample}';")
        else: time.sleep(3)
        a.stdin.write("COMMIT;\\q\n");a.stdin.flush();a.communicate(timeout=10)
        out,err=b.communicate(timeout=20)
        if kind=="identity" and corrected:
            check(b.returncode!=0 and "Código ficticio vencido" in err,"late identity rejected")
            check(sql(f"SELECT identity_check_simulated_at IS NULL FROM {schema}pickup_code_samples WHERE id='{sample}';")=="t","no late identity mutation")
            return
        check(b.returncode==0,"RPC completed: "+kind)
        data=json.loads(out)
        if kind=="issue":
            remaining=float(sql(f"SELECT extract(epoch FROM (c.expires_at-clock_timestamp())) FROM {schema}pickup_code_samples c JOIN {schema}payout_assignments a ON a.id=c.assignment_id WHERE a.order_id='{order}';"))
            check(remaining>1798 if corrected else remaining<1798,"issue uses expected clock")
            repeat=json.loads(sql(owner+f"SELECT {call(kind,order,request)};"))
            check(repeat.get("code")=="NOT_REISSUED" and "demo_code_once" not in repeat,"issue replay hides secret")
        elif corrected:
            check(data.get("status")=="expired" and data.get("accepted") is False,"late "+kind+" rejected")
            check(sql(f"SELECT count(*) FROM {schema}pickup_code_events WHERE sample_id='{sample}' AND action='expired';")=="1","exactly one expiry event")
            check(sql(f"SELECT consume_request_id IS NULL FROM {schema}pickup_code_samples WHERE id='{sample}';")=="t","no late consumption")
        else:
            check(data.get("status")=={"consume":"consumed","identity":"active","cancel":"cancelled"}[kind],"original reproduces late "+kind)
    finally:
        for p in [a,b]:
            if p is not None and p.poll() is None: p.kill();p.wait()

for kind in ("consume","identity","cancel","issue"): race(kind,False)
sql(candidate)
for kind in ("consume","identity","cancel","issue"): race(kind,True)
order,sample,request=seed("consume",60)
data=json.loads(sql(owner+f"SELECT {call('consume',order,request)};"))
check(data.get("accepted") is True and data.get("money_paid") is False,"valid code accepted only as demo")
repeat=json.loads(sql(owner+f"SELECT {call('consume',order,request)};"))
check(repeat.get("already_processed") is True,"same reference replay")
check(sql(f"SELECT count(*) FROM {schema}pickup_code_events WHERE sample_id='{sample}' AND action='consumed';")=="1","one consumption event")
try: sql(f"SELECT {call('consume',order,uid())};")
except RuntimeError as e: check("owner required" in str(e),"synthetic non-owner rejected")
else: raise AssertionError("missing owner rejection")
print("PASS: isolated differential clock regression; no hosted access",flush=True)
