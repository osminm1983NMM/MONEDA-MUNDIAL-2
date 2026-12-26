#!/usr/bin/env python3
"""Verify exact hosted authorization helpers with synthetic identities in disposable PG17."""
import hashlib
import json
import os
import re
import subprocess
from pathlib import Path

if os.environ.get("GITHUB_ACTIONS") != "true":
    raise SystemExit("Disposable CI only")
container=os.environ.get("FIXTURE_CONTAINER","")
if not re.fullmatch(r"[a-f0-9]{64}",container):
    raise SystemExit("Invalid fixture container")
root=Path(__file__).resolve().parents[2]
schema="mwd_remittance_demo_private"
candidate=(root/"scripts/proposals/demo-pickup-expiry-clock-rehearsal.sql").read_text()
fixture=(root/"tests/financial/pickup-expiry-fixture.sql").read_text()
guard=(root/"scripts/proposals/demo-reservation-session-guard.sql").read_text()

def sql(query,error=None):
    p=subprocess.run(["docker","exec","-i",container,"psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","postgres","-d","mwd_pickup_expiry_fixture"],input=query,text=True,capture_output=True,timeout=30)
    if error:
        if p.returncode==0 or error not in p.stderr:
            raise AssertionError("Expected rejection: "+error)
    elif p.returncode:
        raise RuntimeError(p.stderr)
    return p.stdout.strip()

def check(condition,message):
    if not condition:
        raise AssertionError(message)

check(sql("SELECT current_database()='mwd_pickup_expiry_fixture' AND current_setting('server_version_num')::int/10000=17;")=="t","Dedicated PG17")
sql("COMMENT ON DATABASE mwd_pickup_expiry_fixture IS 'MWD_DISPOSABLE_PICKUP_EXPIRY_20261130';")
sql(fixture)
sql("""
CREATE SCHEMA auth;
CREATE SCHEMA mwd_pickup_private;
CREATE TABLE auth.users(id uuid PRIMARY KEY,is_anonymous boolean NOT NULL DEFAULT false,deleted_at timestamptz,banned_until timestamptz);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users(id),not_after timestamptz);
CREATE TABLE public.mwd_admin_roles(user_id uuid,role text,PRIMARY KEY(user_id,role));
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('fixture.user_id',true),'')::uuid $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('fixture.jwt',true),'')::jsonb,'{}'::jsonb) $$;
REVOKE ALL ON SCHEMA auth,mwd_pickup_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA auth FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.mwd_admin_roles FROM PUBLIC,anon,authenticated;
""")
sql(guard)
# Replace the deliberately simplified fixture helper with the exact observed body.
sql("""
CREATE OR REPLACE FUNCTION mwd_remittance_demo_private.assert_owner()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid := auth.uid();
begin
  if v_actor is null or not mwd_pickup_private.has_live_reservation_session_v1() or not exists (
    select 1 from public.mwd_admin_roles r
    where r.user_id=v_actor and r.role='owner'
  ) then
    raise exception 'Acceso exclusivo del propietario a remesas ficticias'
      using errcode='42501';
  end if;
  return v_actor;
end; $function$;
""")
for sig,pin in [
 ("mwd_remittance_demo_private.assert_owner()","424cb87d668a9c4f346b435997c92431"),
 ("mwd_pickup_private.has_live_reservation_session_v1()","444c0074c04712edb97ae03cefafeb02")]:
    check(sql(f"SELECT md5(pg_get_functiondef('{sig}'::regprocedure));")==pin,"Exact hosted helper: "+sig)
    check(sql(f"SELECT NOT has_function_privilege('anon','{sig}','EXECUTE') AND NOT has_function_privilege('authenticated','{sig}','EXECUTE');")=="t","Restricted helper")
defs=re.findall(r"CREATE OR REPLACE FUNCTION public\..*?\$function\$;",candidate,re.S)
pins=re.findall(r"\('(public\.mwd_owner_[^']+)','([0-9a-f]{32})'\)",candidate)
check(len(defs)==len(pins)==4,"Four functions")
sql("\n".join(d.replace("clock_timestamp()","now()") for d in defs))
for sig,pin in pins:
    sql("REVOKE ALL ON FUNCTION "+sig+" FROM PUBLIC; GRANT EXECUTE ON FUNCTION "+sig+" TO authenticated;")
    check(sql(f"SELECT md5(pg_get_functiondef('{sig}'::regprocedure));")==pin,"Original pin")
sql(candidate)

def uid(n):
    return "00000000-0000-4000-8000-"+str(n).zfill(12)

owner,other,session,other_session,order,assignment=[uid(i) for i in range(1,7)]
sql(f"INSERT INTO auth.users(id) VALUES('{owner}'),('{other}'); INSERT INTO auth.sessions VALUES('{session}','{owner}',NULL),('{other_session}','{other}',NULL); INSERT INTO public.mwd_admin_roles VALUES('{owner}','owner'); INSERT INTO {schema}.orders VALUES('{order}','simulated'); INSERT INTO {schema}.payout_assignments VALUES('{assignment}','{order}','planned');")

def claims(sid=session,role="authenticated",anonymous=False):
    return {"role":role,"is_anonymous":anonymous,"session_id":sid}

def invoke(expr,user=owner,jwt=None,role="authenticated",error=None):
    j=json.dumps(claims() if jwt is None else jwt)
    return sql(f"SET ROLE {role}; SET fixture.user_id='{user}'; SET fixture.jwt='{j}'; SELECT {expr};",error)

def digest():
    h=hashlib.sha256()
    for t in ("orders","payout_assignments","pickup_code_samples","pickup_code_events","pickup_code_attempts"):
        h.update(sql(f"SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)::text),'[]'::jsonb) FROM {schema}.{t} r;").encode())
    h.update(sql(f"SELECT last_value,is_called FROM {schema}.pickup_code_events_id_seq;").encode())
    return h.hexdigest()

issue=f"public.mwd_owner_issue_pickup_code_demo('{order}','{uid(10)}')"
issued=json.loads(invoke(issue))
check(issued["status"]=="active" and issued["redeemable"] is False,"Valid owner issues")
code=issued["demo_code_once"]
calls=[issue,f"public.mwd_owner_cancel_pickup_code_demo('{order}')",f"public.mwd_owner_mock_beneficiary_check_demo('{order}','{uid(11)}')",f"public.mwd_owner_try_pickup_code_demo('{order}','{code}','{uid(12)}')"]
before=digest()
denied="Acceso exclusivo del propietario"
def reject_all(user=owner,jwt=None,role="authenticated",error=denied):
    for expr in calls:
        invoke(expr,user,jwt,role,error)
    check(digest()==before,"Rejected calls did not mutate data or sequence")

reject_all(role="anon",error="permission denied")
reject_all(user=other,jwt=claims(other_session))
reject_all(jwt=claims(other_session))
reject_all(jwt=claims(None))
reject_all(jwt=claims("invalid"))
reject_all(jwt=claims(anonymous=True))
reject_all(jwt=claims(role="service_role"))
sql(f"UPDATE auth.sessions SET not_after=clock_timestamp()-interval '1 hour' WHERE id='{session}';")
reject_all()
sql(f"UPDATE auth.sessions SET not_after=NULL WHERE id='{session}'; UPDATE auth.users SET banned_until=clock_timestamp()+interval '1 hour' WHERE id='{owner}';")
reject_all()
sql(f"UPDATE auth.users SET banned_until=NULL,deleted_at=clock_timestamp() WHERE id='{owner}';")
reject_all()
sql(f"UPDATE auth.users SET deleted_at=NULL,is_anonymous=true WHERE id='{owner}';")
reject_all()
sql(f"UPDATE auth.users SET is_anonymous=false WHERE id='{owner}'; DELETE FROM public.mwd_admin_roles WHERE user_id='{owner}';")
reject_all()
sql(f"INSERT INTO public.mwd_admin_roles VALUES('{owner}','owner'); DELETE FROM auth.sessions WHERE id='{session}';")
reject_all()
sql(f"INSERT INTO auth.sessions VALUES('{session}','{owner}',NULL);")
check(json.loads(invoke(calls[2]))["identity_check_simulated"] is True,"Restored valid owner identity")
result=json.loads(invoke(calls[3]))
check(result["accepted"] is True and result["money_paid"] is False and result["redeemable"] is False,"Valid fictitious consumption")
print("PASS: exact authorization helpers, 13 negative contexts across four endpoints, no rejected writes, valid owner flow")
