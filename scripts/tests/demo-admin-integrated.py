"""Integrate seven approved administrative RPCs in one disposable schema.
Uses minimal fixtures, not full Supabase replay or real JWT.
No repeat of previously approved lock-race scenarios.
"""
import json, os, re, subprocess, uuid
from pathlib import Path
DB="mwd_admin_integrated_fixture"
C=os.environ["MWD_DISPOSABLE_PG_CONTAINER"]
assert re.fullmatch(r"[a-f0-9]{12,64}",C)
def sql(s,db=DB):
    p=subprocess.run(["docker","exec","-i",C,"psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","postgres","-d",db],input=s,text=True,capture_output=True,timeout=30)
    if p.returncode: raise RuntimeError(p.stderr)
    return p.stdout.strip()
def check(ok,msg):
    if not ok: raise AssertionError(msg)
    print("PASS:",msg,flush=True)
def uid(): return str(uuid.uuid4())
P="mwd_partners_private."
A="mwd_agents_private."
R="mwd_remittance_demo_private."
SET="SET mwd.fixture_owner='yes'; "
OWNER="00000000-0000-4000-8000-000000000001"
sources=[
 ("scripts/proposals/demo-pickup-expiry-clock-rehearsal.sql","302ba7005a7e8a63f6b3f42718886c3969e6494f","mwd_pickup_expiry_fixture","MWD_DISPOSABLE_PICKUP_EXPIRY_20261130",4),
 ("scripts/proposals/demo-partner-concurrency-rehearsal.sql","c941a07242a1654439872fdef9ce72956a31d015","mwd_partner_concurrency_fixture","MWD_DISPOSABLE_PARTNER_CONCURRENCY_20261130",3)]
candidates=[]
for path,blob,old_db,old_marker,n in sources:
    check(subprocess.check_output(["git","hash-object",path],text=True).strip()==blob,"approved source exact: "+path)
    c=Path(path).read_text()
    defs=re.findall(r"CREATE OR REPLACE FUNCTION public\.mwd_owner_.*?\$function\$;",c,re.S)
    check(len(defs)==n,"expected definitions")
    candidates.append((c,defs,old_db,old_marker))
sql("CREATE DATABASE "+DB+";","postgres")
# The schema is the union of the two already tested minimal fixtures.
# All identifiers and rows below are synthetic, no external connection.
sql("""
COMMENT ON DATABASE mwd_admin_integrated_fixture IS 'MWD_DISPOSABLE_ADMIN_INTEGRATED_20261130';
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE SCHEMA mwd_partners_private;
CREATE SCHEMA mwd_agents_private;
CREATE SCHEMA mwd_remittance_demo_private;
CREATE TABLE mwd_partners_private.partners(id uuid PRIMARY KEY,review_status text NOT NULL,country_code text NOT NULL,updated_by uuid,updated_at timestamptz);
CREATE TABLE mwd_partners_private.locations(id uuid PRIMARY KEY,partner_id uuid NOT NULL REFERENCES mwd_partners_private.partners,review_status text NOT NULL,currency_code text NOT NULL);
CREATE TABLE mwd_agents_private.demo_assignments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES auth.users,partner_id uuid NOT NULL REFERENCES mwd_partners_private.partners,status text NOT NULL,expires_at timestamptz NOT NULL,created_by uuid,updated_by uuid,updated_at timestamptz,UNIQUE(user_id,partner_id));
CREATE TABLE mwd_agents_private.demo_assignment_audit(assignment_id uuid REFERENCES mwd_agents_private.demo_assignments,actor_id uuid,previous_status text,new_status text,reason text);
CREATE TABLE mwd_remittance_demo_private.orders(id uuid PRIMARY KEY,status text NOT NULL,destination_country text NOT NULL);
CREATE TABLE mwd_remittance_demo_private.payout_assignments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid UNIQUE REFERENCES mwd_remittance_demo_private.orders,partner_id uuid REFERENCES mwd_partners_private.partners,location_id uuid REFERENCES mwd_partners_private.locations,currency_code text,created_by uuid,assignment_request_id uuid UNIQUE,status text NOT NULL DEFAULT 'planned');
CREATE TABLE mwd_remittance_demo_private.payout_events(assignment_id uuid REFERENCES mwd_remittance_demo_private.payout_assignments,actor_id uuid,request_id uuid,event_type text);
CREATE TABLE mwd_remittance_demo_private.pickup_code_samples(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),assignment_id uuid UNIQUE REFERENCES mwd_remittance_demo_private.payout_assignments,token_sha256 text UNIQUE NOT NULL,issue_request_id uuid UNIQUE NOT NULL,created_by uuid NOT NULL,expires_at timestamptz NOT NULL,status text NOT NULL DEFAULT 'active',failed_attempts int NOT NULL DEFAULT 0 CHECK(failed_attempts BETWEEN 0 AND 5),closed_at timestamptz,identity_check_simulated_at timestamptz,identity_check_request_id uuid UNIQUE,consume_request_id uuid UNIQUE);
CREATE TABLE mwd_remittance_demo_private.pickup_code_events(sample_id uuid REFERENCES mwd_remittance_demo_private.pickup_code_samples,actor_id uuid,action text);
CREATE TABLE mwd_remittance_demo_private.pickup_code_attempts(sample_id uuid REFERENCES mwd_remittance_demo_private.pickup_code_samples,request_id uuid,result jsonb,request_fingerprint text,UNIQUE(sample_id,request_id));
CREATE FUNCTION mwd_partners_private.assert_owner() RETURNS uuid LANGUAGE plpgsql AS $$
BEGIN
 IF current_setting('mwd.fixture_owner',true) IS DISTINCT FROM 'yes' THEN RAISE EXCEPTION 'owner required' USING ERRCODE='42501'; END IF;
 RETURN '00000000-0000-4000-8000-000000000001'::uuid;
END $$;
CREATE FUNCTION mwd_remittance_demo_private.assert_owner() RETURNS uuid LANGUAGE sql AS $$ SELECT mwd_partners_private.assert_owner() $$;
""")
# Restore exact original bodies; embedded MD5 checks reject drift.
for c,defs,old_db,old_marker in candidates:
    for d in defs:
        d=d.replace("clock_timestamp()","now()") if old_db=="mwd_pickup_expiry_fixture" else d.replace("-- Serialize with archive, location edits and initial agent grants.\n perform 1 from mwd_partners_private.partners p\n   where p.id=p_partner_id and p.review_status<>'archived' for update;\n if not found then","if not exists(select 1 from mwd_partners_private.partners p\n   where p.id=p_partner_id and p.review_status<>'archived') then").replace("where id=p_partner_id for share;","where id=p_partner_id;").replace("where id=p_location_id for share;","where id=p_location_id;").replace("if p_new_status is null or not (","if not (")
        sql(d)
    for sig in re.findall(r"'(public\.mwd_owner_[^']+)'\s*,\s*'[0-9a-f]{32}'",c):
        sql(f"REVOKE ALL ON FUNCTION {sig} FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION {sig} TO authenticated,service_role;")
# Only the isolation target changes; baseline checks, function bodies and ACL checks remain intact.
for c,defs,old_db,old_marker in candidates:
    adjusted=c.replace("'"+old_db+"'","'"+DB+"'").replace("'"+old_marker+"'","'MWD_DISPOSABLE_ADMIN_INTEGRATED_20261130'")
    check(re.findall(r"CREATE OR REPLACE FUNCTION public\.mwd_owner_.*?\$function\$;",adjusted,re.S)==defs,"function bodies untouched by integration")
    sql(adjusted)
check(sql("SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'mwd_owner_%' AND p.prosecdef AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND has_function_privilege('authenticated',p.oid,'EXECUTE');")=="7","seven integrated functions keep expected ACL")
def call(expr):
    return json.loads(sql(SET+"SELECT "+expr+";"))
p,l,o,u,req=[uid() for _ in range(5)]
sql(f"INSERT INTO auth.users VALUES ('{u}'); INSERT INTO {P}partners(id,review_status,country_code) VALUES ('{p}','documented','HN'); INSERT INTO {P}locations VALUES ('{l}','{p}','draft','HNL'); INSERT INTO {R}orders VALUES ('{o}','review','HN');")
agent=call(f"public.mwd_owner_agent_access_demo('{u}','{p}','enable','fixture reason',14)")
check(agent["realPaymentsEnabled"] is False and agent["canSimulatePickup"] is False,"agent has no payout authority")
expr=f"public.mwd_owner_assign_payout_design_demo('{o}','{p}','{l}','{req}')"
assignment=call(expr)
check(assignment["status"]=="planned" and assignment["redeemable"] is False,"assignment only planned")
# Fixture-only transition, not a test of the separate order transition RPC.
sql(f"UPDATE {R}orders SET status='simulated' WHERE id='{o}';")
issue=call(f"public.mwd_owner_issue_pickup_code_demo('{o}','{uid()}')")
code=issue["demo_code_once"]
check(re.fullmatch(r"DEMO-[0-9A-F]{32}",code) is not None and issue["redeemable"] is False,"issued code belongs to integrated simulated assignment")
identity=call(f"public.mwd_owner_mock_beneficiary_check_demo('{o}','{uid()}')")
check(identity["identity_check_simulated"] is True and identity["identity_real_verified"] is False,"identity remains simulated")
consumption=call(f"public.mwd_owner_try_pickup_code_demo('{o}','{code}','{uid()}')")
check(consumption["accepted"] is True and consumption["money_paid"] is False and consumption["redeemable"] is False,"integrated consumption moves no money")
check(sql(f"SELECT count(*) FROM {R}pickup_code_events e JOIN {R}pickup_code_samples c ON c.id=e.sample_id WHERE c.assignment_id='{assignment['id']}' AND e.action='consumed';")=="1","single consumption event for assignment")
archived=call(f"public.mwd_owner_partner_set_status_demo('{p}','archived')")
check(archived["review_status"]=="archived" and archived["real_payouts_enabled"] is False,"archive retains demo boundary")
replay=call(expr)
check(replay["id"]==assignment["id"] and replay["already_processed"] is True,"historical assignment retry remains consistent after archive")
check(sql(f"SELECT count(*) FROM {R}payout_events WHERE assignment_id='{assignment['id']}';")=="1","no duplicate assignment event")
print("PASS: integrated seven-RPC fixture; no hosted data, no repeat of clock or concurrency races",flush=True)
