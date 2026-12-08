#!/usr/bin/env python3
"""Read-only readiness gate for a fresh private DEMO recovery destination."""
import json
import os
import subprocess
import sys

SERVICES = ("mwd_demo_source", "mwd_demo_isolated_restore")
REQUIRED = {
    "plpgsql": ["1.0", "pg_catalog"],
    "supabase_vault": ["0.3.1", "vault"],
    "pg_stat_statements": ["1.11", "extensions"],
    "pgcrypto": ["1.3", "extensions"],
    "uuid-ossp": ["1.1", "extensions"],
}
SQL = """BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='15s';
SET LOCAL search_path=pg_catalog;
SET LOCAL row_security=off;
SELECT json_build_object(
 'cluster',system_identifier::text,
 'major',current_setting('server_version_num')::int/10000,
 'read_only',current_setting('transaction_read_only')='on',
 'extensions',(SELECT json_object_agg(e.extname,json_build_array(e.extversion,n.nspname))
               FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace),
 'app_tables',(SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
               WHERE (left(n.nspname,4)='mwd_' OR n.nspname='public')
                 AND c.relkind IN ('r','p','f')
                 AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid='pg_class'::regclass
                     AND d.objid=c.oid AND d.deptype='e')),
 'mwd_schemas',(SELECT count(*) FROM pg_namespace WHERE left(nspname,4)='mwd_'),
 'public_objects',(SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
                  WHERE n.nspname='public' AND c.relkind IN ('r','p','f','v','m','S')
                    AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid='pg_class'::regclass
                         AND d.objid=c.oid AND d.deptype='e')),
 'public_routines',(SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
                   WHERE n.nspname='public' AND NOT EXISTS
                   (SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e')),
 'auth_has_users',EXISTS(SELECT 1 FROM auth.users),
 'auth_has_identities',EXISTS(SELECT 1 FROM auth.identities),
 'auth_has_sessions',EXISTS(SELECT 1 FROM auth.sessions),
 'storage_has_buckets',EXISTS(SELECT 1 FROM storage.buckets),
 'storage_has_objects',EXISTS(SELECT 1 FROM storage.objects),
 'vault_has_secrets',EXISTS(SELECT 1 FROM vault.secrets)
) FROM pg_control_system();
COMMIT;
"""

COUNTS = ("app_tables","mwd_schemas","public_objects","public_routines")
FLAGS = ("auth_has_users","auth_has_identities","auth_has_sessions",
         "storage_has_buckets","storage_has_objects","vault_has_secrets")

def validate_observation(x):
    if not isinstance(x,dict) or type(x.get("major")) is not int or x.get("major") != 17 or x.get("read_only") is not True:
        raise ValueError("PostgreSQL 17 read-only observation required")
    identity=x.get("cluster")
    if not isinstance(identity,str) or not identity.isascii() or not identity.isdecimal() or len(identity)>19 or identity.startswith("0") or not 0<int(identity)<=2**63-1:
        raise ValueError("Invalid cluster identity")
    if not isinstance(x.get("extensions"),dict):
        raise ValueError("Missing extensions")
    if any(type(x.get(k)) is not int or x[k]<0 for k in COUNTS):
        raise ValueError("Invalid inventory")
    if any(type(x.get(k)) is not bool for k in FLAGS):
        raise ValueError("Missing managed service baseline")

def validate_pair(source,target):
    for x in (source,target):
        validate_observation(x)
    if int(source["cluster"])==int(target["cluster"]):
        raise ValueError("Same cluster")
    if source["app_tables"]!=42 or source["extensions"]!=REQUIRED:
        raise ValueError("Source baseline changed; review inventory")
    if any(target["extensions"].get(k)!=v for k,v in REQUIRED.items()):
        raise ValueError("Destination extension missing or incompatible")
    if any(target[k] for k in COUNTS+FLAGS):
        raise ValueError("Destination is not a fresh application and managed-data environment")
    if source["vault_has_secrets"]:
        raise ValueError("Source Vault no longer empty; review secret recovery privately")
    return True

def inspect(service):
    if service not in SERVICES:
        raise ValueError("Unknown service")
    result=subprocess.run(
        ["psql","-X","-qAt","--no-password","-v","ON_ERROR_STOP=1","--dbname=service="+service],
        input=SQL,text=True,capture_output=True,timeout=35,check=True)
    if len(result.stdout)>65536:
        raise ValueError("Unexpected result size")
    return json.loads(result.stdout)

def check():
    if os.environ.get("CODESPACES")=="true" or os.environ.get("GITHUB_ACTIONS")=="true":
        raise ValueError("Private recovery prohibited in detected cloud")
    return validate_pair(*(inspect(s) for s in SERVICES))

def self_test():
    import copy
    from unittest.mock import patch
    source=dict(cluster="100",major=17,read_only=True,extensions=copy.deepcopy(REQUIRED),
                app_tables=42,mwd_schemas=8,public_objects=6,public_routines=1,
                **dict.fromkeys(FLAGS,False))
    target=dict(cluster="200",major=17,read_only=True,extensions=copy.deepcopy(REQUIRED),
                **dict.fromkeys(COUNTS,0),**dict.fromkeys(FLAGS,False))
    checks=0
    def require(ok):
        nonlocal checks
        if not ok: raise AssertionError("Synthetic readiness test failed")
        checks+=1
    def reject(a,b):
        try: validate_pair(a,b)
        except ValueError: return True
        return False
    require(validate_pair(source,target))
    for key in COUNTS+FLAGS:
        bad=dict(target);bad[key]=True if key in FLAGS else 1
        require(reject(source,bad))
    for key in REQUIRED:
        bad=copy.deepcopy(target);del bad["extensions"][key]
        require(reject(source,bad))
    bad=copy.deepcopy(target);bad["extensions"]["supabase_vault"][0]="0.0.0"
    require(reject(source,bad))
    for key,value in (("cluster","100"),("cluster","0200"),("cluster","9223372036854775808"),("major",18),("major",17.0),("read_only",False),("app_tables",False)):
        require(reject(source,dict(target,**{key:value})))
    require(reject(dict(source,app_tables=43),target))
    require(reject(dict(source,vault_has_secrets=True),target))
    require(reject(dict(source,extensions={}),target))
    for flag in ("CODESPACES","GITHUB_ACTIONS"):
        with patch.dict(os.environ,{flag:"true"}),patch(__name__+".inspect") as connection:
            try: check()
            except ValueError: require(not connection.called)
            else: raise AssertionError("Cloud guard failed")
    print(f"PASS: {checks} synthetic readiness controls; no database connections.")

def main():
    if sys.argv[1:]==["--self-test"]:
        self_test()
        return 0
    if len(sys.argv)!=1:
        print("Usage: python3 scripts/check-demo-recovery-destination.py",file=sys.stderr)
        return 2
    try: check()
    except (ValueError,OSError,subprocess.SubprocessError,TypeError):
        print("BLOCKED: destination readiness not established; inspect privately.",file=sys.stderr)
        return 1
    print("PASS: distinct PostgreSQL 17 clusters, reviewed extensions and fresh destination baseline.")
    print("LIMIT: not proof of host isolation, service configuration, complete recovery or authorization.")
    return 0

if __name__=="__main__":
    sys.exit(main())
