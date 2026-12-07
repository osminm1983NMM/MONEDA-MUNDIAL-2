#!/usr/bin/env python3
"""Execute the three supplemental audit queries on disposable PG17 only."""
import io
import os
import re
import runpy
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if os.environ.get('GITHUB_ACTIONS') != 'true':
    raise SystemExit('Disposable GitHub Actions fixture only')
container = os.environ.get('FIXTURE_CONTAINER', '')
if not re.fullmatch(r'[a-f0-9]{64}', container):
    raise SystemExit('Invalid disposable service ID')
capture = runpy.run_path(str(ROOT / 'scripts/capture-demo-restore-permissions.py'))
compare = runpy.run_path(str(ROOT / 'scripts/compare-demo-restore-permissions.py'))
scripts = {name: (ROOT / 'scripts/audit' / file).read_text()
           for name, file in capture['FILES'].items()}
audit_sql = capture['build_sql'](scripts)

def sql(query):
    p = subprocess.run(['docker', 'exec', '-i', container, 'psql', '-X', '-q',
                        '--csv', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres',
                        '-d', 'mwd_permissions_fixture'],
                       input=query, text=True, capture_output=True, timeout=30, check=True)
    return p.stdout

def check(condition, message):
    if not condition:
        raise AssertionError(message)

check(sql('SELECT current_database();').splitlines()[-1] == 'mwd_permissions_fixture',
      'Dedicated synthetic database required')
check(sql('SELECT current_setting(\'server_version_num\')::int / 10000;').splitlines()[-1] == '17',
      'PostgreSQL 17 required')
sql("""
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE authenticator LOGIN NOINHERIT;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
GRANT anon, authenticated TO authenticator;
CREATE SCHEMA auth;
CREATE SCHEMA storage;
CREATE TABLE auth.users(id integer PRIMARY KEY, encrypted_password text);
CREATE TABLE auth.identities(id integer PRIMARY KEY, user_id integer);
CREATE TABLE auth.sessions(id integer PRIMARY KEY, user_id integer);
CREATE TABLE storage.objects(id integer PRIMARY KEY);
CREATE TABLE storage.buckets(id integer PRIMARY KEY);
INSERT INTO auth.users VALUES (1,'synthetic-not-a-real-password');
INSERT INTO auth.identities VALUES (1,1);
INSERT INTO auth.sessions VALUES (1,1);
CREATE TABLE public.fixture_wallet(id integer PRIMARY KEY, owner_id integer);
CREATE SEQUENCE public.fixture_seq;
CREATE FUNCTION public.fixture_fn() RETURNS integer LANGUAGE sql AS 'SELECT 1';
REVOKE ALL ON FUNCTION public.fixture_fn() FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT ON public.fixture_wallet TO authenticated;
ALTER TABLE public.fixture_wallet ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_policy ON public.fixture_wallet FOR SELECT TO authenticated USING (false);
""")

def snapshot():
    sections = capture['split_output'](sql(audit_sql))
    identity = capture['extract_identity'](sections)
    check(re.fullmatch(r'[a-f0-9]{64}', identity) is not None, 'Private identity digest')
    result = {name: compare['parse'](name, io.StringIO(data, newline=''))
              for name, data in sections.items()}
    check(sum(map(len, result.values())) == 31, '31 real SQL controls')
    return result

original = snapshot()
check(compare['compare'](original, snapshot()) == 0, 'Stable snapshot')

sql('GRANT UPDATE ON public.fixture_wallet TO authenticated;')
changed = snapshot()
check(changed['privileges.csv'] != original['privileges.csv'], 'Changed effective grant detected')
sql('REVOKE UPDATE ON public.fixture_wallet FROM authenticated;')
check(compare['compare'](original, snapshot()) == 0, 'Grant restored')

sql('ALTER ROLE authenticated LOGIN;')
changed = snapshot()
check(changed['roles.csv'] != original['roles.csv'], 'Role attribute change detected')
sql('ALTER ROLE authenticated NOLOGIN;')
check(compare['compare'](original, snapshot()) == 0, 'Role restored')

sql('UPDATE auth.sessions SET user_id=999;')
try:
    snapshot()
except ValueError:
    pass
else:
    raise AssertionError('Orphan session accepted')
sql('UPDATE auth.sessions SET user_id=1;')
check(compare['compare'](original, snapshot()) == 0, 'Auth integrity restored')
print('PASS: same-transaction cluster digest and 31 real SQL controls, effective grants, role attributes, and orphan-session rejection on disposable PostgreSQL 17')
