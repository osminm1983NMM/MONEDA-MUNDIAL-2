"""Execute the real security comparison SQL, never a hosted connection."""
import csv
import io
import os
from pathlib import Path
import subprocess

if os.environ.get("GITHUB_ACTIONS") != "true":
    raise SystemExit("Disposable GitHub Actions PostgreSQL fixture only")

ROOT = Path(__file__).resolve().parents[2]
AUDIT = (ROOT / "scripts/audit/demo-restore-security-comparison.sql").read_text()
ENV = {"PATH": os.environ["PATH"], "PGPASSWORD": "fixture-only", "LC_ALL": "C"}
ARGS = ["psql", "-X", "-q", "--csv", "--no-password", "-v", "ON_ERROR_STOP=1",
        "-h", "127.0.0.1", "-p", "5432", "-U", "postgres", "-d", "mwd_restore_fixture"]

def sql(query):
    proc = subprocess.run(ARGS, input=query, text=True, capture_output=True,
                          env=ENV, timeout=30, check=True)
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
