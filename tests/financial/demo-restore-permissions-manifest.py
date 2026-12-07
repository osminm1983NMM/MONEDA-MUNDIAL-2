#!/usr/bin/env python3
"""Synthetic-only regressions for supplemental audit capture and comparison."""
import csv
import hashlib
import io
import json
import os
import runpy
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
COMPARE = runpy.run_path(str(ROOT / 'scripts/compare-demo-restore-permissions.py'))
CAPTURE = runpy.run_path(str(ROOT / 'scripts/capture-demo-restore-permissions.py'))
SPECS = COMPARE['SPECS']
BASELINE = COMPARE['BASELINE']


def fixture_csvs():
    result = {}
    for name, (header, keys) in SPECS.items():
        stream = io.StringIO(newline='')
        writer = csv.writer(stream, lineterminator='\n')
        writer.writerow(header)
        for key in sorted(keys):
            fields = [str(BASELINE[key[0]])] * 2 + ['t'] if name == 'baseline.csv' else ['1', 'a' * 64]
            writer.writerow([*key, *fields])
        result[name] = stream.getvalue()
    return result


class ManifestTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.parent = Path(self.temp.name)
        self.a = self.parent / 'source'
        self.b = self.parent / 'restored'
        self.make_capture(self.a, 'source')
        self.make_capture(self.b, 'isolated_restore')

    def make_capture(self, target, environment):
        target.mkdir(mode=0o700)
        digests = {}
        for name, data in fixture_csvs().items():
            f = target / name
            f.write_bytes(data.encode())
            f.chmod(0o600)
            digests[name] = hashlib.sha256(data.encode()).hexdigest()
        self.save_manifest(target, dict(version=2, environment=environment,
                           cluster_digest=('c' if environment == 'source' else 'd') * 64,
                           recovery_point='fixture-1', sql_sha256='a' * 64, files=digests))

    def save_manifest(self, target, manifest):
        f = target / 'capture.json'
        f.write_text(json.dumps(manifest))
        f.chmod(0o600)

    def edit_manifest(self, **changes):
        manifest = json.loads((self.b / 'capture.json').read_text())
        manifest.update(changes)
        self.save_manifest(self.b, manifest)

    def compare(self):
        return COMPARE['compare_captures'](self.a, self.b)

    def test_equal(self):
        self.assertEqual(self.compare(), 0)

    def test_same_cluster(self):
        self.edit_manifest(cluster_digest='c' * 64)
        with self.assertRaisesRegex(ValueError, 'Same cluster'):
            self.compare()

    def test_legacy_or_invalid_identity(self):
        for changes in ({'version':1}, {'cluster_digest':'bad'}, {'cluster_digest':None}):
            with self.subTest(changes=changes):
                self.edit_manifest(**changes)
                with self.assertRaises(ValueError):
                    self.compare()
                self.edit_manifest(version=2, cluster_digest='d' * 64)

    def test_missing_manifest(self):
        (self.b / 'capture.json').unlink()
        with self.assertRaises(OSError):
            self.compare()

    def test_csv_byte_change(self):
        f = self.b / 'privileges.csv'
        f.write_bytes(f.read_bytes().replace(b'a' * 64, b'b' * 64, 1))
        with self.assertRaises(ValueError):
            self.compare()

    def test_different_recovery_point(self):
        self.edit_manifest(recovery_point='fixture-2')
        with self.assertRaises(ValueError):
            self.compare()

    def test_different_sql(self):
        self.edit_manifest(sql_sha256='b' * 64)
        with self.assertRaises(ValueError):
            self.compare()

    def test_wrong_environment(self):
        self.edit_manifest(environment='source')
        with self.assertRaises(ValueError):
            self.compare()

    def test_insecure_mode(self):
        (self.b / 'roles.csv').chmod(0o644)
        with self.assertRaises(ValueError):
            self.compare()

    def test_symlink(self):
        f = self.b / 'roles.csv'
        f.unlink()
        f.symlink_to(self.a / 'roles.csv')
        with self.assertRaises(OSError):
            self.compare()

    def test_resealed_but_different_valid_data(self):
        f = self.b / 'roles.csv'
        payload = f.read_bytes().replace(b'a' * 64, b'b' * 64, 1)
        f.write_bytes(payload)
        manifest = json.loads((self.b / 'capture.json').read_text())
        manifest['files']['roles.csv'] = hashlib.sha256(payload).hexdigest()
        self.save_manifest(self.b, manifest)
        self.assertEqual(self.compare(), 1)

    def test_capture_sql_single_readonly_transaction(self):
        scripts = {name: (ROOT / 'scripts/audit' / filename).read_text()
                   for name, filename in CAPTURE['FILES'].items()}
        sql = CAPTURE['build_sql'](scripts)
        self.assertEqual(sql.count(CAPTURE['BEGIN']), 1)
        self.assertEqual(sql.count('\nCOMMIT;'), 1)
        for name in SPECS:
            self.assertIn(r'\echo MWD_SECTION_' + name, sql)

    def test_identity_wrong_major_or_shape(self):
        for raw in ('', 'cluster_digest,major\n'+'c'*64+',18\n', 'cluster_digest,major\n'+'c'*64+',17\nextra\n'):
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                CAPTURE['extract_identity']({'identity':raw})

    def test_capture_missing_section(self):
        raw = ''.join('MWD_SECTION_' + name + '\n' + data
                      for name, data in fixture_csvs().items())
        with self.assertRaises(ValueError):
            CAPTURE['split_output'](raw)

    def test_capture_roundtrip_mocked_psql(self):
        raw = 'MWD_SECTION_identity\ncluster_digest,major\n' + 'c' * 64 + ',17\n' + ''.join('MWD_SECTION_' + name + '\n' + data
                      for name, data in fixture_csvs().items()) + 'MWD_SECTION_end\n'
        target = self.parent / 'new_source'
        with patch.dict(os.environ, {'CODESPACES': 'false', 'GITHUB_ACTIONS': 'false'}), \
             patch('subprocess.run', return_value=subprocess.CompletedProcess([], 0, raw, '')) as run, \
             patch('builtins.print'):
            CAPTURE['main'](['source', str(target), 'fixture-1'])
        self.assertEqual(run.call_count, 1)
        self.assertIn('--dbname=service=mwd_demo_source', run.call_args.args[0])
        data, manifest = COMPARE['read_directory'](target, 'source')
        self.assertEqual(sum(map(len, data.values())), 31)
        self.assertEqual(manifest['recovery_point'], 'fixture-1')
        self.assertEqual(manifest['version'], 2)
        self.assertEqual(manifest['cluster_digest'], 'c' * 64)
        self.assertEqual(manifest['sql_sha256'],
                         hashlib.sha256(run.call_args.kwargs['input'].encode()).hexdigest())


if __name__ == '__main__':
    unittest.main(verbosity=2)
