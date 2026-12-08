#!/usr/bin/env python3
"""Synthetic-only regression suite; no private data, psql, or network."""
import copy
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('managed_review', ROOT / 'scripts/compare-demo-managed-recovery-review.py')
review = importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)

def sample():
    return ('MWD_IDENTITY\ncluster_digest\n' + 'a'*64 + '\nMWD_TABLES\n'
            'table_name,row_count,comparison_digest\n' +
            '\n'.join(name + ',0,' + 'b'*64 for name in sorted(review.REQUIRED)) +
            '\nMWD_END\n')

class ManagedReviewTests(unittest.TestCase):
    def test_parser_complete(self):
        cluster, rows = review.parse(sample())
        self.assertEqual(cluster, 'a'*64)
        self.assertEqual(set(rows), review.REQUIRED)

    def test_parser_rejects_invalid_evidence(self):
        raw = sample()
        for bad in (raw.replace('MWD_END\n',''), raw.replace('auth.users,0,','auth.sessions,0,'),
                    raw.replace('auth.users,0,','auth.users,10001,'),
                    raw.replace('auth.users,0,'+'b'*64,'auth.users,0,'),
                    raw.replace('auth.users,0,','public.users,0,'),
                    raw.replace('cluster_digest','unknown')):
            with self.subTest(case=bad[:25]), self.assertRaises(ValueError):
                review.parse(bad)

    def test_sql_pin(self):
        sql = review.build_sql()
        self.assertIn('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;',sql)
        self.assertIn('ROLLBACK;',sql)
        with patch.object(review,'REVIEWED_SQL_BLOB','0'*40), self.assertRaises(ValueError):
            review.build_sql()

    def test_cloud_blocks_connection(self):
        for flag in ('CODESPACES','GITHUB_ACTIONS'):
            with patch.dict(os.environ,{flag:'true'}), patch.object(review.subprocess,'run') as run:
                with self.assertRaises(ValueError):
                    review.capture('source','synthetic','/unused/capture.json')
                run.assert_not_called()

    def test_comparison_and_file_guards(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(review,'require_private'):
            # Only disposable synthetic fixtures; never bypass the guard on private inputs.
            parent=Path(directory)
            parent.chmod(0o700)
            a,b=parent/'a.json',parent/'b.json'
            _,rows=review.parse(sample())
            source={'version':1,'environment':'source','recovery_point':'synthetic',
                    'cluster_digest':'a'*64,'sql_sha256':hashlib.sha256(review.build_sql().encode()).hexdigest(),
                    'tables':rows}
            target={**source,'environment':'isolated_restore','cluster_digest':'c'*64}
            def write(p,x):
                p.write_text(json.dumps(x),encoding='utf-8')
                p.chmod(0o600)
            write(a,source)
            write(b,target)
            review.compare(a,b)
            for field,value in (('cluster_digest','a'*64),('recovery_point','different'),('sql_sha256','d'*64),('environment','source')):
                write(b,{**target,field:value})
                with self.subTest(field=field),self.assertRaises(ValueError):
                    review.compare(a,b)
            altered=copy.deepcopy(target)
            altered['tables']['auth.users'][0]=1
            write(b,altered)
            with self.assertRaises(ValueError):
                review.compare(a,b)
            write(b,target)
            b.chmod(0o644)
            with self.assertRaises(ValueError):
                review.compare(a,b)
            b.unlink()
            b.symlink_to(a)
            with self.assertRaises(OSError):
                review.compare(a,b)

if __name__=='__main__':
    unittest.main()
