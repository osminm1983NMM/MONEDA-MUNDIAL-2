#!/usr/bin/env python3
"""Private managed-schema comparison; review candidate, not recovery approval."""
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
SQL_FILE = ROOT / 'scripts/audit/demo-restore-managed-data-comparison-review.sql'
SERVICES = {'source': 'mwd_demo_source', 'isolated_restore': 'mwd_demo_isolated_restore'}
REQUIRED = {'auth.users', 'auth.identities', 'auth.sessions', 'storage.buckets', 'storage.objects'}
HEX = re.compile(r'[0-9a-f]{64}')
POINT = re.compile(r'[A-Za-z0-9_.-]{1,128}')
NAME = re.compile(r'(auth|storage)\.[a-z_][a-z0-9_]*')
MAX_BYTES = 262144
REVIEWED_SQL_BLOB = '931af4f35d9c8a0063d345c14e035d22f624fcff'

def require_private():
    if os.name != 'posix' or any(os.environ.get(k) == 'true' for k in ('CODESPACES','GITHUB_ACTIONS')):
        raise ValueError('Private station required')

def private_path(value):
    p = Path(value)
    parent = p.parent.resolve(strict=True)
    st = parent.stat()
    if parent == ROOT or ROOT in parent.parents or not stat.S_ISDIR(st.st_mode) or st.st_uid != os.getuid() or stat.S_IMODE(st.st_mode) != 0o700:
        raise ValueError('Private parent outside repository required')
    if p.name in ('', '.', '..'):
        raise ValueError('Invalid filename')
    return parent / p.name

def build_sql():
    data = SQL_FILE.read_bytes()
    actual = hashlib.sha1(('blob '+str(len(data))+'\0').encode('ascii') + data).hexdigest()
    if actual != REVIEWED_SQL_BLOB:
        raise ValueError('Unreviewed managed SQL revision')
    sql = data.decode('utf-8')
    marker = '-- Generate only SELECT statements from catalog-quoted identifiers.'
    if sql.count(marker) != 1 or not sql.rstrip().endswith('Vault.'):
        raise ValueError('Unexpected SQL revision')
    identity = """\\echo MWD_IDENTITY
SELECT encode(sha256(convert_to(system_identifier::text,'UTF8')),'hex') AS cluster_digest FROM pg_control_system();
\\echo MWD_TABLES
"""
    sql = sql.replace(marker, identity + marker)
    if sql.count('\nROLLBACK;') != 1:
        raise ValueError('Unexpected transaction wrapper')
    return sql.replace('\nROLLBACK;', '\n\\echo MWD_END\nROLLBACK;')

def parse(raw):
    if len(raw.encode('utf-8')) > MAX_BYTES:
        raise ValueError('Oversize capture')
    match = re.fullmatch(r'MWD_IDENTITY\r?\ncluster_digest\r?\n([0-9a-f]{64})\r?\nMWD_TABLES\r?\n(.+)\r?\nMWD_END\r?\n?', raw, re.S)
    if not match:
        raise ValueError('Incomplete capture')
    reader = csv.reader(io.StringIO(match[2]), strict=True)
    if next(reader, None) != ['table_name','row_count','comparison_digest']:
        raise ValueError('Invalid header')
    rows = {}
    for row in reader:
        if len(row) != 3 or row[0] in rows or not NAME.fullmatch(row[0]) or not re.fullmatch(r'0|[1-9][0-9]{0,4}',row[1]) or int(row[1]) > 10000 or not HEX.fullmatch(row[2]):
            raise ValueError('Invalid or oversized managed table')
        rows[row[0]] = [int(row[1]), row[2]]
    if not REQUIRED.issubset(rows) or len(rows) > 512:
        raise ValueError('Incomplete managed inventory')
    return match[1], rows

def capture(environment, point, output):
    require_private()
    if environment not in SERVICES or not POINT.fullmatch(point):
        raise ValueError('Invalid capture arguments')
    dest = private_path(output)
    if os.path.lexists(dest):
        raise ValueError('Never overwrite a capture')
    sql = build_sql()
    r = subprocess.run(['psql','-X','-q','--csv','--no-password','-v','ON_ERROR_STOP=1','--dbname=service='+SERVICES[environment]], input=sql, text=True, capture_output=True, timeout=120, check=True)
    cluster, rows = parse(r.stdout)
    if r.stderr.strip():
        raise ValueError('Unexpected capture diagnostics; inspect privately')
    record = {'version':1,'environment':environment,'recovery_point':point,'cluster_digest':cluster,'sql_sha256':hashlib.sha256(sql.encode()).hexdigest(),'tables':rows}
    if private_path(output) != dest:
        raise ValueError('Private parent changed')
    fd = os.open(dest,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,'w',encoding='utf-8') as out:
        json.dump(record,out,sort_keys=True)
        out.write('\n')
        out.flush()
        os.fsync(out.fileno())
    print('Managed data captured privately. Not proof of recovery.')

def read(value, environment):
    path = private_path(value)
    fd = os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
    with os.fdopen(fd,'rb') as stream:
        before = os.fstat(stream.fileno())
        if not stat.S_ISREG(before.st_mode) or before.st_uid != os.getuid() or stat.S_IMODE(before.st_mode) != 0o600 or before.st_nlink != 1 or not 0 < before.st_size <= MAX_BYTES:
            raise ValueError('Private regular file required')
        raw = stream.read(MAX_BYTES+1)
        after = os.fstat(stream.fileno())
        if len(raw) != before.st_size or (before.st_size,before.st_mtime_ns,before.st_ctime_ns) != (after.st_size,after.st_mtime_ns,after.st_ctime_ns):
            raise ValueError('Capture changed')
    def unique(pairs):
        result = {}
        for k,v in pairs:
            if k in result:
                raise ValueError('Duplicate JSON key')
            result[k]=v
        return result
    x=json.loads(raw,object_pairs_hook=unique)
    if not isinstance(x,dict) or set(x) != {'version','environment','recovery_point','cluster_digest','sql_sha256','tables'} or type(x['version']) is not int or x['version'] != 1 or x['environment'] != environment:
        raise ValueError('Invalid capture')
    if not isinstance(x['recovery_point'],str) or not POINT.fullmatch(x['recovery_point']) or any(not isinstance(x[k],str) or not HEX.fullmatch(x[k]) for k in ('cluster_digest','sql_sha256')):
        raise ValueError('Invalid provenance')
    if x['sql_sha256'] != hashlib.sha256(build_sql().encode()).hexdigest():
        raise ValueError('Capture SQL is not the pinned review revision')
    rows=x['tables']
    if not isinstance(rows,dict) or not REQUIRED.issubset(rows) or len(rows)>512:
        raise ValueError('Incomplete inventory')
    for name,row in rows.items():
        if not NAME.fullmatch(name) or not isinstance(row,list) or len(row)!=2 or type(row[0]) is not int or not 0<=row[0]<=10000 or not isinstance(row[1],str) or not HEX.fullmatch(row[1]):
            raise ValueError('Invalid row')
    return x

def compare(source, target):
    require_private()
    a,b=read(source,'source'),read(target,'isolated_restore')
    if a['cluster_digest']==b['cluster_digest'] or a['recovery_point']!=b['recovery_point'] or a['sql_sha256']!=b['sql_sha256']:
        raise ValueError('Independent comparable captures required')
    if a['tables']!=b['tables']:
        raise ValueError('Managed table inventory or data differs')
    print('Managed table comparisons match. Not proof of functional Auth, Storage files, Vault or recovery.')

if __name__=='__main__':
    try:
        os.umask(0o077)
        args=sys.argv[1:]
        if len(args)==4 and args[0]=='capture':
            capture(*args[1:])
        elif len(args)==3 and args[0]=='compare':
            compare(*args[1:])
        else:
            raise ValueError('Invalid arguments')
    except (ValueError,OSError,TypeError,csv.Error,subprocess.SubprocessError):
        print('BLOCKED: managed capture or comparison incomplete; inspect privately.',file=sys.stderr)
        sys.exit(1)
