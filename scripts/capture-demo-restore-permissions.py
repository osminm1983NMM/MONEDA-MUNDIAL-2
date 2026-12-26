#!/usr/bin/env python3
"""Private supplemental audit capture. No writes to PostgreSQL."""
import io
import hashlib
import json
import os
import re
import runpy
import stat
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = {
    'privileges.csv': 'demo-restore-effective-privilege-comparison.sql',
    'roles.csv': 'demo-restore-role-metadata-comparison.sql',
    'baseline.csv': 'demo-restore-auth-storage-role-baseline.sql',
}
SERVICES = {'source': 'mwd_demo_source', 'isolated_restore': 'mwd_demo_isolated_restore'}
BEGIN = 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;'


def build_sql(scripts):
    result = [BEGIN, 'SET LOCAL search_path=pg_catalog;',
              r'\echo MWD_SECTION_identity',
              "SELECT encode(sha256(convert_to(system_identifier::text,'UTF8')),'hex') AS cluster_digest, current_setting('server_version_num')::int / 10000 AS major FROM pg_control_system();"]
    for name in FILES:
        lines = scripts[name].splitlines()
        if lines.count(BEGIN) != 1 or lines.count('COMMIT;') != 1 or lines[-1] != 'COMMIT;':
            raise ValueError('Unexpected audit transaction wrapper')
        body = '\n'.join(lines[lines.index(BEGIN) + 1:-1])
        if re.search(r'^\s*(?:\\|BEGIN\b|COMMIT\b|ROLLBACK\b)', body, re.M | re.I):
            raise ValueError('Unexpected audit command')
        result.extend([r'\echo MWD_SECTION_' + name, body])
    return '\n'.join(result + [r'\echo MWD_SECTION_end', 'COMMIT;', ''])


def split_output(raw):
    expected = ['MWD_SECTION_identity'] + ['MWD_SECTION_' + n for n in FILES] + ['MWD_SECTION_end']
    sections = {}
    current = None
    index = 0
    for line in raw.splitlines(keepends=True):
        clean = line.rstrip('\r\n')
        if clean.startswith('MWD_SECTION_'):
            if index >= len(expected) or clean != expected[index]:
                raise ValueError('Unexpected audit section')
            index += 1
            current = clean.removeprefix('MWD_SECTION_')
            if current != 'end':
                sections[current] = ''
        elif current in sections:
            sections[current] += line
        else:
            raise ValueError('Unexpected audit output')
    if index != len(expected):
        raise ValueError('Incomplete audit output')
    return sections


def extract_identity(sections):
    raw = sections.pop('identity', '')
    match = re.fullmatch(r'cluster_digest,major\r?\n([a-f0-9]{64}),17\r?\n', raw)
    if not match:
        raise ValueError('Missing or incompatible cluster identity')
    return match.group(1)


def private_parent(target):
    parent = target.parent.resolve(strict=True)
    st = parent.stat()
    if parent == ROOT or ROOT in parent.parents or not stat.S_ISDIR(st.st_mode) or st.st_uid != os.getuid() or stat.S_IMODE(st.st_mode) != 0o700:
        raise ValueError('Private parent outside repository required')
    if target.name in ('', '.', '..'):
        raise ValueError('Invalid output name')
    result = parent / target.name
    if os.path.lexists(result):
        raise ValueError('Output already exists')
    return result


def main(args):
    if len(args) != 3 or args[0] not in SERVICES or os.name != 'posix' or not re.fullmatch(r'[A-Za-z0-9_.-]{1,128}', args[2]):
        raise ValueError('Invalid arguments')
    if os.environ.get('CODESPACES') == 'true' or os.environ.get('GITHUB_ACTIONS') == 'true':
        raise ValueError('Cloud environment prohibited for private capture')
    target = private_parent(Path(args[1]))
    scripts = {name: (ROOT / 'scripts' / 'audit' / file).read_text() for name, file in FILES.items()}
    parse = runpy.run_path(str(ROOT / 'scripts' / 'compare-demo-restore-permissions.py'))['parse']
    sql = build_sql(scripts)
    result = subprocess.run(['psql', '-X', '-q', '--csv', '--no-password', '-v', 'ON_ERROR_STOP=1', '--dbname=service=' + SERVICES[args[0]]], input=sql, text=True, capture_output=True, timeout=120, check=True)
    sections = split_output(result.stdout)
    cluster_digest = extract_identity(sections)
    for name, data in sections.items():
        if len(data.encode('utf-8')) > 65536:
            raise ValueError('Audit output too large')
        parse(name, io.StringIO(data, newline=''))
    if private_parent(Path(args[1])) != target:
        raise ValueError('Output parent changed')
    target.mkdir(mode=0o700)
    digests = {}
    for name, data in sections.items():
        payload = data.encode('utf-8')
        fd = os.open(target / name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, 'wb') as out:
            out.write(payload)
            out.flush()
            os.fsync(out.fileno())
        digests[name] = hashlib.sha256(payload).hexdigest()
    manifest = {'version': 2, 'environment': args[0], 'recovery_point': args[2],
                'cluster_digest': cluster_digest,
                'sql_sha256': hashlib.sha256(sql.encode('utf-8')).hexdigest(),
                'files': digests}
    fd = os.open(target / 'capture.json', os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, 'w', encoding='utf-8') as out:
        json.dump(manifest, out, sort_keys=True)
        out.write('\n')
        out.flush()
        os.fsync(out.fileno())
    print('Captured 31 controls in one read-only transaction; keep private. Not a recovery certificate.')


if __name__ == '__main__':
    try:
        os.umask(0o077)
        main(sys.argv[1:])
    except (OSError, ValueError, subprocess.SubprocessError, KeyError):
        print('FAIL: audit capture not completed; inspect privately. Do not reuse partial output.', file=sys.stderr)
        sys.exit(1)
