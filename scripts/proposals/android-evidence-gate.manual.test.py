#!/usr/bin/env python3
"""Manual synthetic regression of the actual APK evidence parser only.
No Docker, database, build, network, credentials or physical device.
Usage: python3 -I scripts/proposals/android-evidence-gate.manual.test.py MWD_EVIDENCE_GATE_TESTS_AUTHORIZED
Synthetic digests are NOT approvals or delivery evidence.
"""
import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

REV = '1' * 40
NAMES = ('scope.txt', 'javascript.log', 'accounting.log', 'result.txt')
PASS = 'PASS: combined synthetic gate only. Hosted functionality, APK build and emulator acceptance remain unverified.\n'
MARKER = 'Rehearsal: baseline, mismatch rejection, restoration and transfer replay completed. No real server or RPC tested.\n'
SUMMARY = '# tests 73\n# pass 73\n# fail 0\n# skipped 0\n# cancelled 0\n# todo 0\n'
BUILD = Path(__file__).resolve().with_name('build-reconcilelab-android.manual.sh')

def digest(data):
    return hashlib.sha256(data).hexdigest()

def parser():
    # Run the production parser verbatim, not a reimplementation or the build shell.
    start = 'python3 -I - "$evidence" "$stage/evidence" "$approved_manifest" "$revision" <<\'PY\'\n'
    text = BUILD.read_text(encoding='utf-8')
    if text.count(start) != 1:
        raise RuntimeError('Evidence parser marker changed; review regression harness')
    body, end, _ = text.split(start, 1)[1].partition('\nPY\n')
    if not end or not body:
        raise RuntimeError('Evidence parser boundary changed')
    return body

class EvidenceGate(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.source = Path(self.tmp.name) / 'input'
        self.target = Path(self.tmp.name) / 'snapshot'
        self.source.mkdir()
        self.target.mkdir()
        values = {
            'scope.txt': 'checkout='+REV+'\njavascript_source=79e82a34b0b1a446bf05af1e57e39f2933674f4a\nnode_image=sha256:'+'2'*64+'\npostgres_image=sha256:'+'3'*64+'\n',
            'javascript.log': SUMMARY,
            'accounting.log': MARKER,
            'result.txt': PASS,
        }
        for name, value in values.items():
            (self.source/name).write_text(value, encoding='utf-8')
        self.reseal()

    def reseal(self):
        manifest = ''.join(digest((self.source/n).read_bytes())+'  '+n+'\n' for n in NAMES)
        self.manifest(manifest)

    def manifest(self, value):
        data = value.encode('ascii')
        (self.source/'SHA256SUMS').write_bytes(data)
        self.approved = digest(data)

    def check(self, accepted=False, reason=None):
        result = subprocess.run(
            [sys.executable, '-I', '-c', parser(), str(self.source), str(self.target), self.approved, REV],
            capture_output=True, text=True, timeout=10,
        )
        if accepted:
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn('PASS: reviewed evidence integrity', result.stdout)
            for name in (*NAMES, 'SHA256SUMS'):
                self.assertEqual((self.target/name).read_bytes(), (self.source/name).read_bytes())
        else:
            self.assertNotEqual(result.returncode, 0, result.stdout)
            self.assertNotIn('PASS: reviewed evidence integrity', result.stdout)
            if reason:
                self.assertIn(reason, result.stderr)

    def replace(self, name, value):
        (self.source/name).write_text(value, encoding='utf-8')
        self.reseal()

    def test_valid_synthetic_evidence(self):
        self.check(True)

    def test_wrong_approved_digest(self):
        self.approved = '0'*64
        self.check(reason='manifest differs')

    def test_tampered_file(self):
        (self.source/'javascript.log').write_text(SUMMARY+'altered\n')
        self.check(reason='hash mismatch')

    def test_old_revision_even_with_resealed_manifest(self):
        p = self.source/'scope.txt'
        self.replace('scope.txt', p.read_text().replace(REV, '4'*40))
        self.check(reason='not for exact build revision')

    def test_missing_manifest_entry(self):
        lines = (self.source/'SHA256SUMS').read_text().splitlines()
        self.manifest('\n'.join(lines[:-1])+'\n')
        self.check(reason='manifest missing')

    def test_duplicate_manifest_entry(self):
        s = (self.source/'SHA256SUMS').read_text()
        self.manifest(s+s.splitlines()[0]+'\n')
        self.check(reason='unexpected or repeated')

    def test_path_traversal_manifest(self):
        s = (self.source/'SHA256SUMS').read_text()
        self.manifest(s+'0'*64+'  ../scope.txt\n')
        self.check(reason='invalid manifest entry')

    def test_failed_integrated_gate(self):
        self.replace('result.txt', 'FAILED: synthetic gate exited 1\n')
        self.check(reason='integrated gate did not pass')

    def test_missing_test_summary(self):
        self.replace('javascript.log', SUMMARY.replace('# pass 73\n', ''))
        self.check(reason='missing or ambiguous summary')

    def test_duplicate_test_summary(self):
        self.replace('javascript.log', SUMMARY+'# pass 73\n')
        self.check(reason='missing or ambiguous summary')

    def test_contradictory_failure_counter(self):
        self.replace('javascript.log', SUMMARY+'# fail 1\n')
        self.check(reason='missing or ambiguous summary')

    def test_contradictory_pass_counter(self):
        self.replace('javascript.log', SUMMARY+'# pass 72\n')
        self.check(reason='missing or ambiguous summary')

    def test_malformed_counter(self):
        self.replace('javascript.log', SUMMARY+'  #  skipped unknown\n')
        self.check(reason='missing or ambiguous summary')

    def test_missing_accounting_completion(self):
        self.replace('accounting.log', 'incomplete\n')
        self.check(reason='missing accounting completion')

    def test_symlink_evidence_file(self):
        p = self.source/'javascript.log'
        outside = Path(self.tmp.name)/'outside.log'
        outside.write_bytes(p.read_bytes())
        p.unlink()
        p.symlink_to(outside)
        self.check()

    def test_missing_evidence_file(self):
        (self.source/'result.txt').unlink()
        self.check()

    def test_same_node_and_postgres_image(self):
        p = self.source/'scope.txt'
        self.replace('scope.txt', p.read_text().replace('3'*64, '2'*64))
        self.check(reason='identical image IDs')

    def test_wrong_javascript_source(self):
        p = self.source/'scope.txt'
        self.replace('scope.txt', p.read_text().replace('79e82a34b0b1a446bf05af1e57e39f2933674f4a', '5'*40))
        self.check(reason='unexpected reviewed JavaScript source')

if __name__ == '__main__':
    if sys.argv[1:] != ['MWD_EVIDENCE_GATE_TESTS_AUTHORIZED']:
        raise SystemExit('Manual test authorization required; no test executed.')
    unittest.main(argv=[sys.argv[0]], verbosity=2)
