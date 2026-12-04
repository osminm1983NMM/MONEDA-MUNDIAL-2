#!/usr/bin/env python3
"""Offline comparison of supplemental DEMO audit CSVs; no DB connection."""
import csv
import io
import hashlib
import json
import os
import re
import stat
import sys
from pathlib import Path

ROLES = ('anon', 'authenticated', 'authenticator', 'service_role')
CATEGORIES = ('schema', 'relation', 'column', 'sequence', 'routine')
ROLE_CATEGORIES = ('role_attributes', 'role_memberships', 'default_acl')
BASELINE = dict.fromkeys(('orphan_identities', 'orphan_sessions',
    'users_without_password_hash', 'storage_objects', 'storage_buckets',
    'api_superuser_roles', 'client_privileged_role_paths'), 0)
BASELINE['api_roles_present'] = 4
SPECS = {
    'privileges.csv': (('category', 'role_name', 'object_count', 'comparison_digest'),
                       {(c, r) for c in CATEGORIES for r in ROLES}),
    'roles.csv': (('category', 'object_count', 'comparison_digest'),
                  {(c,) for c in ROLE_CATEGORIES}),
    'baseline.csv': (('control', 'observed', 'expected', 'matches'),
                     {(c,) for c in BASELINE}),
}


def count(value):
    if not re.fullmatch(r'0|[1-9][0-9]{0,18}', value):
        raise ValueError('Invalid count')
    return int(value)


def parse(name, stream):
    header, expected = SPECS[name]
    reader = csv.reader(stream, strict=True)
    if tuple(next(reader, ())) != header:
        raise ValueError('Unexpected CSV header')
    result = {}
    for row in reader:
        if len(row) != len(header):
            raise ValueError('Malformed CSV row')
        key = tuple(row[:2] if name == 'privileges.csv' else row[:1])
        if key not in expected or key in result:
            raise ValueError('Unexpected or duplicate audit key')
        if name == 'baseline.csv':
            observed, target = map(count, row[1:3])
            if observed != target or target != BASELINE[key[0]] or row[3] not in ('t', 'true'):
                raise ValueError('Baseline control failed')
            result[key] = (observed, target)
        else:
            n = count(row[-2])
            if not re.fullmatch(r'[0-9a-f]{64}', row[-1]):
                raise ValueError('Invalid comparison digest')
            if (name == 'privileges.csv' or key == ('role_attributes',)) and n == 0:
                raise ValueError('Empty required audit category')
            result[key] = (n, row[-1])
    if result.keys() != expected:
        raise ValueError('Missing audit keys')
    return result


def read_directory(directory, environment):
    directory = directory.resolve(strict=True)
    root = Path(__file__).resolve().parent.parent
    if directory == root or root in directory.parents:
        raise ValueError('Audit files must remain outside repository')
    st = directory.stat()
    if not stat.S_ISDIR(st.st_mode) or st.st_uid != os.getuid() or stat.S_IMODE(st.st_mode) != 0o700:
        raise ValueError('Private audit directory required')
    result = {}
    digests = {}
    manifest = None
    for name in (*SPECS, 'capture.json'):
        fd = os.open(directory / name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd, 'rb') as stream:
            before = os.fstat(stream.fileno())
            if not stat.S_ISREG(before.st_mode) or before.st_uid != os.getuid() or stat.S_IMODE(before.st_mode) != 0o600 or before.st_nlink != 1 or not 0 < before.st_size <= 65536:
                raise ValueError('Private regular audit file required')
            data = stream.read(65537)
            after = os.fstat(stream.fileno())
            if len(data) != before.st_size or (before.st_size, before.st_mtime_ns, before.st_ctime_ns) != (after.st_size, after.st_mtime_ns, after.st_ctime_ns):
                raise ValueError('Audit file changed during read')
            if name == 'capture.json':
                manifest = json.loads(data.decode('utf-8'))
            else:
                digests[name] = hashlib.sha256(data).hexdigest()
                result[name] = parse(name, io.StringIO(data.decode('utf-8'), newline=''))
    if not isinstance(manifest, dict) or set(manifest) != {'version', 'environment', 'recovery_point', 'sql_sha256', 'cluster_digest', 'files'}:
        raise ValueError('Invalid capture manifest')
    if type(manifest['version']) is not int or manifest['version'] != 2 or manifest['environment'] != environment:
        raise ValueError('Invalid capture version or environment')
    if not isinstance(manifest['recovery_point'], str) or not re.fullmatch(r'[A-Za-z0-9_.-]{1,128}', manifest['recovery_point']):
        raise ValueError('Invalid recovery point')
    if not isinstance(manifest['sql_sha256'], str) or not re.fullmatch(r'[0-9a-f]{64}', manifest['sql_sha256']):
        raise ValueError('Invalid capture SQL digest')
    if not isinstance(manifest['cluster_digest'], str) or not re.fullmatch(r'[a-f0-9]{64}', manifest['cluster_digest']):
        raise ValueError('Invalid cluster identity digest')
    if manifest['files'] != digests:
        raise ValueError('Capture file digest mismatch')
    return result, manifest

def compare_captures(source, restored):
    a, am = read_directory(source, 'source')
    b, bm = read_directory(restored, 'isolated_restore')
    if am['recovery_point'] != bm['recovery_point'] or am['sql_sha256'] != bm['sql_sha256']:
        raise ValueError('Different recovery point or capture SQL')
    if am['cluster_digest'] == bm['cluster_digest']:
        raise ValueError('Same cluster: independent recovery not demonstrated')
    return compare(a, b)


def compare(source, restored):
    return sum(source[name][key] != restored[name][key]
               for name in SPECS for key in SPECS[name][1])


def self_test():
    digest = 'a' * 64
    rows = {}
    for name, (header, keys) in SPECS.items():
        rows[name] = [list(header)] + [list(k) + ([str(BASELINE[k[0]])] * 2 + ['t'] if name == 'baseline.csv' else ['1', digest]) for k in sorted(keys)]
    def load(name, values):
        s = io.StringIO(newline='')
        csv.writer(s).writerows(values)
        s.seek(0)
        return parse(name, s)
    source = {n: load(n, r) for n, r in rows.items()}
    assert compare(source, source) == 0
    altered = {**source, 'roles.csv': load('roles.csv', [rows['roles.csv'][0]] + [[*r[:-1], 'b' * 64] for r in rows['roles.csv'][1:]])}
    assert compare(source, altered) == 3
    for name in SPECS:
        for bad in (rows[name][:-1], rows[name] + [rows[name][1]]):
            try:
                load(name, bad)
            except ValueError:
                continue
            raise AssertionError('Incomplete or duplicate audit accepted')
    bad = [r[:] for r in rows['baseline.csv']]
    bad[1][3] = 'f'
    try:
        load('baseline.csv', bad)
    except ValueError:
        pass
    else:
        raise AssertionError('Failed baseline accepted')
    print('PASS: 9 synthetic checks')


if __name__ == '__main__':
    try:
        if sys.argv[1:] == ['--self-test']:
            self_test()
        else:
            if len(sys.argv) != 3 or os.name != 'posix':
                raise ValueError('Usage: SOURCE_PRIVATE_DIR RESTORED_PRIVATE_DIR')
            if os.environ.get('CODESPACES') == 'true' or os.environ.get('GITHUB_ACTIONS') == 'true':
                raise ValueError('Cloud environment: synthetic checks only')
            source, restored = map(Path, sys.argv[1:])
            if source.samefile(restored):
                raise ValueError('Distinct audit directories required')
            differences = compare_captures(source, restored)
            print(f'Compared 31 controls; differences: {differences}. Not proof of full recovery.')
            sys.exit(1 if differences else 0)
    except (ValueError, OSError, csv.Error, UnicodeError, AssertionError):
        print('FAIL: incomplete, insecure, incompatible or invalid audit input; inspect privately.', file=sys.stderr)
        sys.exit(1)
