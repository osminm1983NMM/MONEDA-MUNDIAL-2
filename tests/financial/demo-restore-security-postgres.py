"""Execute the real security comparison SQL, never a hosted connection."""
import csv
import io
import os
from pathlib import Path
import subprocess
import re

if os.environ.get("GITHUB_ACTIONS") != "true":
    raise SystemExit("Disposable GitHub Actions PostgreSQL fixture only")

ROOT = Path(__file__).resolve().parents[2]
AUDIT = (ROOT / "scripts/audit/demo-restore-security-comparison.sql").read_text()
ENV = {"PATH": os.environ["PATH"], "PGPASSWORD": "fixture-only", "LC_ALL": "C"}
ARGS = ["psql", "-X", "-q", "--csv", "--no-password", "-v", "ON_ERROR_STOP=1",
        "-h", "127.0.0.1", "-p", "5432", "-U", "postgres", "-d", "mwd_restore_fixture"]

def sql(query):
    proc = subprocess.run(ARGS, input=query, text=True, capture_output=True,
                          env=ENV, timeout=30, check=False)
    if proc.returncode:
        raise RuntimeError('Synthetic PostgreSQL fixture failed: ' + proc.stderr.strip())
    return proc.stdout

def check(condition, name):
    if not condition:
        raise AssertionError(name)

check(sql("SELECT current_database() AS db;").strip().splitlines()[-1] == "mwd_restore_fixture",
      "fixture database identity")
sql("""
CREATE SCHEMA auth;
CREATE SCHEMA storage;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE TABLE auth.identities (id uuid PRIMARY KEY, user_id uuid, provider text);
CREATE TABLE public.mwd_wallets (user_id uuid);
CREATE TABLE public.mwd_profiles (user_id uuid);
CREATE TABLE storage.objects (id uuid PRIMARY KEY, bucket_id text, name text);
CREATE SCHEMA mwd_restore_fixture_private;
CREATE SEQUENCE mwd_restore_fixture_private.reference_seq;
SELECT setval('mwd_restore_fixture_private.reference_seq', 53, true);
CREATE VIEW public.fixture_wallet_view WITH (security_invoker=true) AS
 SELECT user_id FROM public.mwd_wallets;
CREATE FUNCTION mwd_restore_fixture_private.fixture_trigger() RETURNS trigger
 LANGUAGE plpgsql SET search_path=pg_catalog AS 'BEGIN RETURN NEW; END;';
CREATE TRIGGER fixture_trigger BEFORE UPDATE ON public.mwd_wallets
 FOR EACH ROW EXECUTE FUNCTION mwd_restore_fixture_private.fixture_trigger();
ALTER TABLE public.mwd_wallets ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_wallet_policy ON public.mwd_wallets FOR SELECT TO PUBLIC USING (false);
REVOKE ALL ON FUNCTION mwd_restore_fixture_private.fixture_trigger() FROM PUBLIC;
INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-000000000001'),
                              ('00000000-0000-0000-0000-000000000002');
INSERT INTO auth.identities VALUES ('00000000-0000-0000-0000-000000000011',
                                    '00000000-0000-0000-0000-000000000001','email');
INSERT INTO public.mwd_wallets VALUES ('00000000-0000-0000-0000-000000000001');
INSERT INTO public.mwd_profiles VALUES ('00000000-0000-0000-0000-000000000001');
INSERT INTO storage.objects VALUES ('00000000-0000-0000-0000-000000000021','fixture','sample');
""")

def snapshot():
    rows = list(csv.DictReader(io.StringIO(sql(AUDIT))))
    result = {row["item"]: row for row in rows if row["category"] == "integrity"}
    check(set(result) == {"auth_users", "auth_identities", "wallet_owner_links",
                          "profile_owner_links", "storage_objects"}, "five integrity controls")
    for row in result.values():
        check(len(row["comparison_digest"]) == 64, "SHA-256 digest")
    return result

original = snapshot()
check(all(row["issues"] == "0" for row in original.values()), "clean fixture")
check(snapshot() == original, "repeatable equality")

def mutation(change, restore, item):
    sql(change)
    altered = snapshot()
    check(altered[item]["object_count"] == original[item]["object_count"], item + " same count")
    check(altered[item]["issues"] == "0", item + " no orphan")
    check(altered[item]["comparison_digest"] != original[item]["comparison_digest"],
          item + " changed digest")
    sql(restore)
    check(snapshot() == original, item + " restored")

mutation("UPDATE auth.users SET id='00000000-0000-0000-0000-000000000003' WHERE id='00000000-0000-0000-0000-000000000002';",
         "UPDATE auth.users SET id='00000000-0000-0000-0000-000000000002' WHERE id='00000000-0000-0000-0000-000000000003';", "auth_users")
mutation("UPDATE auth.identities SET provider='other';",
         "UPDATE auth.identities SET provider='email';", "auth_identities")
for table, item in [("public.mwd_wallets", "wallet_owner_links"),
                    ("public.mwd_profiles", "profile_owner_links")]:
    mutation(f"UPDATE {table} SET user_id='00000000-0000-0000-0000-000000000002';",
             f"UPDATE {table} SET user_id='00000000-0000-0000-0000-000000000001';", item)
mutation("UPDATE storage.objects SET name='changed';",
         "UPDATE storage.objects SET name='sample';", "storage_objects")
sql("UPDATE auth.identities SET user_id='00000000-0000-0000-0000-000000000099';")
check(snapshot()["auth_identities"]["issues"] == "1", "orphan identity detected")
sql("UPDATE auth.identities SET user_id='00000000-0000-0000-0000-000000000001';")
sql("DELETE FROM storage.objects;")
empty = snapshot()["storage_objects"]
check(empty["object_count"] == "0" and empty["issues"] == "0" and
      empty["comparison_digest"] == "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      "empty storage digest")
sql("INSERT INTO storage.objects VALUES ('00000000-0000-0000-0000-000000000021','fixture','sample');")
sql("DELETE FROM auth.users WHERE id='00000000-0000-0000-0000-000000000001';"
    "INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-000000000001');")
check(snapshot() == original, "row insertion order does not affect fingerprints")
print("PASS: real SQL, equal-count substitutions, orphan, empty storage and deterministic equality")

# A separate cluster is required. No hosted credentials, connection strings, or
# customer data are accepted. The dump only exists in this CI process memory.
source = os.environ.get("SOURCE_CONTAINER", "")
target = os.environ.get("RECOVERY_CONTAINER", "")
check(re.fullmatch(r"[0-9a-f]{64}", source) is not None and
      re.fullmatch(r"[0-9a-f]{64}", target) is not None and source != target,
      "two distinct disposable service containers")

def docker_exec(container, args, payload=None):
    proc = subprocess.run(["docker", "exec", "-i", container, *args],
                          input=payload, capture_output=True, timeout=60, check=False)
    if proc.returncode:
        raise RuntimeError("Synthetic container command failed: " + proc.stderr.decode(errors="replace").strip())
    return proc.stdout

def local_sql(container, db, query):
    return docker_exec(container, ["psql", "-X", "-q", "--csv", "-v", "ON_ERROR_STOP=1",
                                   "-U", "postgres", "-d", db], query.encode()).decode()

source_db = "mwd_restore_fixture"
target_db = "mwd_restore_recovered"
check(local_sql(source, source_db, "SELECT current_database();").splitlines()[-1] == source_db,
      "source service database")
check(local_sql(target, target_db, "SELECT current_database();").splitlines()[-1] == target_db,
      "recovery service database")
check(local_sql(target, target_db, "SELECT to_regclass('public.mwd_wallets') IS NULL AS empty;").splitlines()[-1] == "t",
      "empty recovery database")

def full_snapshot(container, db):
    rows = list(csv.DictReader(io.StringIO(local_sql(container, db, AUDIT))))
    keyed = {(row["category"], row["item"]): row for row in rows}
    check(len(keyed) == len(rows) == 12, "all five integrity and seven metadata controls")
    return keyed

before = full_snapshot(source, source_db)
structure_sql = (ROOT / "scripts/audit/demo-restore-structure-comparison.sql").read_text()
before_structure = local_sql(source, source_db, structure_sql)
seq_query = "SELECT last_value,is_called FROM mwd_restore_fixture_private.reference_seq;"
before_seq = local_sql(source, source_db, seq_query)
dump = docker_exec(source, ["pg_dump", "-U", "postgres", "-Fc", source_db])
check(dump.startswith(b"PGDMP"), "custom-format PostgreSQL archive")
# Stop the source service before recovery so verification cannot silently use it.
subprocess.run(["docker", "stop", source], capture_output=True, timeout=45, check=True)
docker_exec(target, ["pg_restore", "--exit-on-error", "-U", "postgres", "-d", target_db], dump)
check(full_snapshot(target, target_db) == before, "all security fingerprints restored")
check(local_sql(target, target_db, structure_sql) == before_structure, "structure restored")
check(local_sql(target, target_db, seq_query) == before_seq, "exact sequence position restored")
local_sql(target, target_db, "ALTER VIEW public.fixture_wallet_view SET (security_invoker=false);")
check(local_sql(target, target_db, structure_sql) != before_structure, "unsafe view change detected")
print("PASS: actual synthetic pg_dump/pg_restore across separate clusters, source stopped, structure and security equality")
