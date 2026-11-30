"""Partner concurrency differential, fresh disposable PostgreSQL container only."""
import json, os, re, subprocess, time, uuid
from pathlib import Path
DB="mwd_partner_concurrency_fixture"
C=os.environ["MWD_DISPOSABLE_PG_CONTAINER"]
assert re.fullmatch(r"[a-f0-9]{12,64}",C)
def cmd(db=DB,tag="partner-fixture"):
    return ["docker","exec","-i","-e","PGAPPNAME="+tag,C,"psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","postgres","-d",db]
def sql(s,db=DB):
    p=subprocess.run(cmd(db),input=s,text=True,capture_output=True,timeout=20)
    if p.returncode: raise RuntimeError(p.stderr)
    return p.stdout.strip()
def check(ok,msg):
    if not ok: raise AssertionError(msg)
    print("PASS:",msg,flush=True)
def uid(): return str(uuid.uuid4())
P="mwd_partners_private."
A="mwd_agents_private."
R="mwd_remittance_demo_private."
OWNER="00000000-0000-4000-8000-000000000001"
SET="SET mwd.fixture_owner='yes'; "
candidate=Path("scripts/proposals/demo-partner-concurrency-rehearsal.sql").read_text()
defs=re.findall(r"CREATE OR REPLACE FUNCTION public\.mwd_owner_.*?\$function\$;",candidate,re.S)
check(len(defs)==3,"three definitions")
sql("CREATE DATABASE "+DB+";","postgres")
sql("""
COMMENT ON DATABASE mwd_partner_concurrency_fixture IS 'MWD_DISPOSABLE_PARTNER_CONCURRENCY_20261130';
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
CREATE FUNCTION mwd_partners_private.assert_owner() RETURNS uuid LANGUAGE plpgsql AS $$
BEGIN
 IF current_setting('mwd.fixture_owner',true) IS DISTINCT FROM 'yes' THEN RAISE EXCEPTION 'owner required' USING ERRCODE='42501'; END IF;
 RETURN '00000000-0000-4000-8000-000000000001'::uuid;
END $$;
CREATE FUNCTION mwd_remittance_demo_private.assert_owner() RETURNS uuid LANGUAGE sql AS $$ SELECT mwd_partners_private.assert_owner() $$;
""")
for d in defs:
    d=d.replace("-- Serialize with archive, location edits and initial agent grants.\n perform 1 from mwd_partners_private.partners p\n   where p.id=p_partner_id and p.review_status<>'archived' for update;\n if not found then","if not exists(select 1 from mwd_partners_private.partners p\n   where p.id=p_partner_id and p.review_status<>'archived') then")
    d=d.replace("where id=p_partner_id for share;","where id=p_partner_id;").replace("where id=p_location_id for share;","where id=p_location_id;").replace("if p_new_status is null or not (","if not (")
    sql(d)
for sig in re.findall(r"'(public\.mwd_owner_[^']+)'\s*,\s*'[0-9a-f]{32}'",candidate):
    sql(f"REVOKE ALL ON FUNCTION {sig} FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION {sig} TO authenticated,service_role;")
def seed():
    p,l,o,u=[uid() for _ in range(4)]
    sql(f"INSERT INTO auth.users VALUES ('{u}'); INSERT INTO {P}partners(id,review_status,country_code) VALUES ('{p}','documented','HN'); INSERT INTO {P}locations VALUES ('{l}','{p}','draft','HNL'); INSERT INTO {R}orders VALUES ('{o}','review','HN');")
    return p,l,o,u
def grant(p,u,action="enable"):
    return f"public.mwd_owner_agent_access_demo('{u}','{p}','{action}','fixture reason',14)"
def assign(p,l,o,req):
    return f"public.mwd_owner_assign_payout_design_demo('{o}','{p}','{l}','{req}')"
def status(p,value):
    return f"public.mwd_owner_partner_set_status_demo('{p}',{value})"
def race(a_stmt,b_stmt,expect_wait):
    a=subprocess.Popen(cmd(),stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
    b=None
    try:
        a.stdin.write(SET+"BEGIN; SET LOCAL statement_timeout='15s'; "+a_stmt+"; SELECT 'READY';\n");a.stdin.flush()
        while True:
            line=a.stdout.readline()
            if not line: raise RuntimeError(a.stderr.read())
            if line.strip()=="READY": break
        tag="partner-wait-"+uid()
        b=subprocess.Popen(cmd(tag=tag),stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
        b.stdin.write(SET+"SET statement_timeout='15s'; "+b_stmt+";\n");b.stdin.close();b.stdin=None
        waited=False
        deadline=time.monotonic()+3
        while time.monotonic()<deadline:
            if sql(f"SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='{tag}' AND wait_event_type='Lock');")=="t":
                waited=True; break
            if b.poll() is not None: break
            time.sleep(.08)
        if expect_wait: check(waited,"observed competing transaction lock")
        a.stdin.write("COMMIT;\n\\q\n");a.stdin.flush();a.communicate(timeout=10)
        out,err=b.communicate(timeout=20)
        check(a.returncode==0,"first transaction committed")
        return b.returncode,out.strip(),err
    finally:
        for proc in [a,b]:
            if proc is not None and proc.poll() is None: proc.kill();proc.wait()
def count(table,condition):
    return int(sql(f"SELECT count(*) FROM {table} WHERE {condition};"))
def cases(corrected):
    p,l,o,u=seed()
    rc,out,err=race(f"SELECT {status(p,chr(39)+'archived'+chr(39))}",f"SELECT {grant(p,u)}",corrected)
    if corrected:
        check(rc!=0 and "Institución candidata no disponible" in err,"agent rejected after concurrent archive")
        check(count(A+"demo_assignments",f"partner_id='{p}'")==0,"no late agent grant")
    else:
        check(rc==0 and count(A+"demo_assignments",f"partner_id='{p}'")==1,"original accepts stale partner state")
    p,l,o,u=seed()
    rc,out,err=race(f"SELECT {grant(p,u)}",f"SELECT {grant(p,u)}",True)
    check(count(A+"demo_assignments",f"partner_id='{p}'")==1,"one agent row")
    if corrected:
        check(rc==0,"two valid grants serialized")
        check(count(A+"demo_assignment_audit",f"assignment_id IN (SELECT id FROM {A}demo_assignments WHERE partner_id='{p}')")==2,"two coherent audit events")
        check(json.loads(sql(SET+f"SELECT {grant(p,u,'suspend')};"))["status"]=="suspended","subsequent suspension preserved")
    else: check(rc!=0 and "duplicate key" in err,"original concurrent initial grant conflicts")
    p,l,o,u=seed()
    req=uid()
    rc,out,err=race(f"SELECT {status(p,chr(39)+'archived'+chr(39))}",f"SELECT {assign(p,l,o,req)}",corrected)
    if corrected:
        check(rc!=0 and "requiere revisión documental" in err,"assignment rejects archived partner")
        check(count(R+"payout_assignments",f"order_id='{o}'")==0,"no stale payout assignment")
    else: check(rc==0,"original accepts archived partner snapshot")
    p,l,o,u=seed()
    req=uid()
    rc,out,err=race(f"UPDATE {P}partners SET updated_at=now() WHERE id='{p}'; UPDATE {P}locations SET currency_code='USD' WHERE id='{l}'",f"SELECT {assign(p,l,o,req)}",corrected)
    check(rc==0,"assignment completes after location edit")
    check(sql(f"SELECT currency_code FROM {R}payout_assignments WHERE order_id='{o}';")==("USD" if corrected else "HNL"),"assignment currency matches expected snapshot")
    if corrected:
        replay=json.loads(sql(SET+f"SELECT {assign(p,l,o,req)};"))
        check(replay["already_processed"] is True and replay["real_payments_enabled"] is False,"historical retry remains synthetic")
        check(count(R+"payout_events",f"assignment_id IN (SELECT id FROM {R}payout_assignments WHERE order_id='{o}')")==1,"one assignment audit event")
    p,l,o,u=seed()
    try: sql(SET+f"SELECT {status(p,'NULL')};")
    except RuntimeError as e: check(("Transición de revisión no permitida" if corrected else "null value") in str(e),"null state rejected")
    else: raise AssertionError("null state accepted")
    check(sql(f"SELECT review_status FROM {P}partners WHERE id='{p}';")=="documented","null request did not mutate state")
    if corrected:
        try: sql(f"SELECT {grant(p,u)};")
        except RuntimeError as e: check("owner required" in str(e),"synthetic unauthorized user denied")
        else: raise AssertionError("authorization bypass")
cases(False)
sql(candidate)
cases(True)
print("PASS: partner differential complete, no hosted access",flush=True)
