#!/usr/bin/env python3
"""Execute exact destination SQL against a disposable PostgreSQL 17 fixture.
Managed schema tables here are placeholders, NOT Supabase or Vault implementations.
Never point this test at a private or shared database.
"""
import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile
from unittest.mock import patch

SCRIPT=Path(__file__).resolve().parents[2]/"scripts/check-demo-recovery-destination.py"
spec=importlib.util.spec_from_file_location("gate",SCRIPT)
gate=importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)

def require(condition):
    if not condition:
        raise AssertionError("Fixture control failed")

def refused(fn):
    try:
        fn()
    except (ValueError,subprocess.CalledProcessError):
        return
    raise AssertionError("Expected refusal")

def sql(text):
    subprocess.run(["psql","-X","-q","--no-password","-v","ON_ERROR_STOP=1",
                    "--dbname=service=mwd_demo_isolated_restore"],
                   input=text,text=True,capture_output=True,check=True,timeout=20)

def main():
    if os.environ.get("GITHUB_ACTIONS")!="true" or os.environ.get("MWD_DESTINATION_FIXTURE")!="local-pg17-disposable":
        raise SystemExit("Disposable CI fixture required")
    env={k:v for k,v in os.environ.items() if not k.startswith("PG")}
    with tempfile.TemporaryDirectory(prefix="mwd-destination-fixture-") as tmp:
        profile=Path(tmp)/"services.conf"
        profile.write_text("[mwd_demo_isolated_restore]\nhost=127.0.0.1\nport=55433\ndbname=mwd_destination_fixture\nuser=postgres\npassword=fixture-only\nsslmode=disable\n",encoding="ascii")
        profile.chmod(0o600)
        env.update(PGSERVICEFILE=str(profile),PGPASSFILE=str(Path(tmp)/"no-password-file"),PGCONNECT_TIMEOUT="4")
        with patch.dict(os.environ,env,clear=True):
            with patch.object(gate,"inspect") as inspect:
                refused(gate.check)
                require(not inspect.called)
            print("PASS private entry blocked in CI")
            sql("""CREATE SCHEMA auth; CREATE SCHEMA storage; CREATE SCHEMA vault;
            CREATE TABLE auth.users(id int);
            CREATE TABLE auth.identities(id int);
            CREATE TABLE auth.sessions(id int);
            CREATE TABLE storage.buckets(id int);
            CREATE TABLE storage.objects(id int);
            CREATE TABLE vault.secrets(id int);""")
            observe=lambda:gate.inspect(gate.SERVICES[1])
            empty=observe()
            gate.validate_observation(empty)
            require(empty["major"]==17 and empty["read_only"] and not any(empty[k] for k in gate.COUNTS+gate.FLAGS))
            require("supabase_vault" not in empty["extensions"])
            source=dict(empty,cluster=str(int(empty["cluster"])-1),app_tables=42,extensions=gate.REQUIRED)
            refused(lambda:gate.validate_pair(source,empty))
            print("PASS exact read-only SQL and refusal when real extensions missing")
            sql("""CREATE SCHEMA mwd_fixture;
            CREATE TABLE mwd_fixture.sample(id int);
            CREATE TABLE public.sample(id int);
            CREATE VIEW public.sample_view AS SELECT id FROM public.sample;
            CREATE FUNCTION public.sample_fn() RETURNS integer LANGUAGE SQL AS 'SELECT 1';
            INSERT INTO auth.users VALUES(1);
            INSERT INTO auth.identities VALUES(1);
            INSERT INTO auth.sessions VALUES(1);
            INSERT INTO storage.buckets VALUES(1);
            INSERT INTO storage.objects VALUES(1);
            INSERT INTO vault.secrets VALUES(1);""")
            full=observe()
            require(all(full[k] for k in gate.COUNTS+gate.FLAGS))
            require(full["cluster"]==empty["cluster"] and full["app_tables"]==2 and full["public_objects"]==2)
            print("PASS actual populated application and managed-table inventory detected")
            sql("""DROP SCHEMA mwd_fixture CASCADE;
            DROP VIEW public.sample_view; DROP TABLE public.sample; DROP FUNCTION public.sample_fn();
            TRUNCATE auth.users,auth.identities,auth.sessions,storage.buckets,storage.objects,vault.secrets;""")
            require(observe()==empty)
            print("PASS deterministic baseline restored in disposable fixture")
            sql("DROP TABLE auth.sessions;")
            refused(observe)
            print("PASS incomplete managed schema rejected")
if __name__=="__main__":
    main()
