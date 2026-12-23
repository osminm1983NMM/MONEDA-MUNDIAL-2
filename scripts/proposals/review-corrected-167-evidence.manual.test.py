#!/usr/bin/env python3
"""Explicitly authorized offline unit regressions for the corrected evidence reviewer.
Only temporary synthetic ZIPs; no GitHub, APK, Supabase or network operations.
"""
import hashlib
import importlib.util
import sys
import tempfile
import unittest
import warnings
import zipfile
from pathlib import Path, PurePosixPath

REVIEWER = Path(__file__).with_name("review-corrected-167-evidence.manual.py")
spec = importlib.util.spec_from_file_location("evidence_review", REVIEWER)
reviewer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reviewer)
P = "preflight/"
I = P + "preflight-151/integrated/"
REV = "f11b746f67d5b3b33273df59f6752bf381b10ab6"

def fixture():
    files = {}
    for m, children in reviewer.MANIFESTS.items():
        for child in children.split():
            files[str(PurePosixPath(m).parent / child)] = b"synthetic fixture\n"
    def put(name, *lines):
        files[name] = ("\n".join(lines) + "\n").encode()
    node, pg = "sha256:" + "1"*64, "sha256:" + "2"*64
    base = ["checkout="+REV, "node_image="+node, "postgres_image="+pg]
    put("node-image.txt", node)
    put("postgres-image.txt", pg)
    put("revision.txt", REV)
    put(P+"scope.txt", *base, "scope=167_synthetic_checks_and_accounting_rehearsal_only")
    put(P+"preflight-151/scope.txt", *base, "scope=151_synthetic_checks_and_accounting_rehearsal_only")
    put(I+"scope.txt", *base, "scope=synthetic_only")
    put(I+"android/scope.txt", base[0], "scope=synthetic_android_parsers_only")
    put(I+"financial/scope.txt", base[0], "javascript_source=79e82a34b0b1a446bf05af1e57e39f2933674f4a", *base[1:])
    put(P+"build-gate/scope.txt", base[0], "scope=16_synthetic_151_gate_regressions_only", "suite_blob=d707cac2707643f58013b346b7f30ebbeae4e808", "builder_blob=5027e1b4c02c7071ef3d716098031613c7879fd2", "legacy_blob=f1cc3615421115764898f9db8b284a6e8aa8e1c5")
    put(P+"preflight-151/additional/scope.txt", base[0], "scope=14_synthetic_full_evidence_gate_regressions_only", "builder_blob=f1cc3615421115764898f9db8b284a6e8aa8e1c5", "test_blob=af68cfa654b80c092dbf47cd6593e592fc5447d3")
    for name, result in (
        (P+"result.txt", "PASS: 167 synthetic checks (151 preflight plus 16 build-gate regressions) and isolated accounting rehearsal only. No HTTPS revalidation, APK build, emulator, hosted service or real-money acceptance."),
        (P+"build-gate/result.txt", "PASS: 16 synthetic build-gate regressions only. No APK build or connected acceptance."),
        (P+"preflight-151/result.txt", "PASS: 151 synthetic checks (137 integrated plus 14 additional) and isolated accounting rehearsal only. No HTTPS revalidation, APK build, emulator, hosted service or real-money acceptance."),
        (P+"preflight-151/additional/result.txt", "PASS: 14 additional synthetic evidence-gate regressions only. No build, emulator, hosted service or real-money acceptance."),
        (I+"result.txt", "PASS: combined synthetic preflight only (64 Python methods, 73 JavaScript tests and isolated accounting rehearsal). No APK, connected server or real-money acceptance."),
        (I+"android/result.txt", "PASS: 64 synthetic parser regression methods only. No APK, build, emulator, financial service or hosted validation."),
        (I+"financial/result.txt", "PASS: combined synthetic gate only. Hosted functionality, APK build and emulator acceptance remain unverified."),
    ):
        put(name, result)
    for name, count in (
        (P+"build-gate/regressions.log",16), (P+"preflight-151/additional/regressions.log",14),
        (I+"android/evidence-parser.log",18), (I+"android/package-parser.log",23),
        (I+"android/offline-ui-parser.log",12), (I+"android/abi-parser.log",11),
    ):
        put(name, f"Ran {count} tests in 0.01s", "OK")
    put(I+"financial/javascript.log", "# tests 73", "# pass 73", "# fail 0", "# skipped 0", "# cancelled 0", "# todo 0")
    put(I+"financial/accounting.log", "Rehearsal: baseline, mismatch rejection, restoration and transfer replay completed. No real server or RPC tested.")
    return files

def seal(files):
    for manifest in sorted(reviewer.MANIFESTS, key=lambda m: m.count("/"), reverse=True):
        children = reviewer.MANIFESTS[manifest].split()
        root = PurePosixPath(manifest).parent
        files[manifest] = "".join(hashlib.sha256(files[str(root / c)]).hexdigest()+"  "+c+"\n" for c in children).encode()

class EvidenceReviewTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name)/"synthetic.zip"
        self.files = fixture()

    def archive(self, reseal=True, duplicate=None):
        if reseal:
            seal(self.files)
        with zipfile.ZipFile(self.path, "w") as z:
            for name, data in self.files.items():
                z.writestr(name, data)
            if duplicate:
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore", UserWarning)
                    z.writestr(duplicate, self.files[duplicate])
        return hashlib.sha256(self.path.read_bytes()).hexdigest()

    def rejected(self, expected):
        with self.assertRaisesRegex(ValueError, expected):
            reviewer.review(self.path, self.archive())

    def test_valid_fixture(self):
        result = reviewer.review(self.path, self.archive())
        self.assertEqual(result["status"], "STRUCTURAL_REVIEW_ONLY")
        self.assertEqual(result["recorded_checks"], 167)
        self.assertEqual(result["archive_entries"], 39)
        self.assertEqual(result["manifest_count"], 8)

    def test_wrong_external_hash(self):
        self.archive()
        with self.assertRaisesRegex(ValueError, "ZIP digest mismatch"):
            reviewer.review(self.path, "0"*64)

    def test_extra_member(self):
        self.files["unexpected.txt"] = b"extra"
        self.rejected("wrong inventory")

    def test_duplicate_member(self):
        expected = self.archive(duplicate="revision.txt")
        with self.assertRaisesRegex(ValueError, "wrong inventory"):
            reviewer.review(self.path, expected)

    def test_missing_member(self):
        seal(self.files)
        del self.files["runner.log"]
        with self.assertRaisesRegex(ValueError, "wrong inventory"):
            reviewer.review(self.path, self.archive(reseal=False))

    def test_manifest_tamper(self):
        seal(self.files)
        self.files["runner.log"] = b"modified"
        with self.assertRaisesRegex(ValueError, "manifest mismatch"):
            reviewer.review(self.path, self.archive(reseal=False))

    def test_wrong_revision_with_resealed_hashes(self):
        self.files["revision.txt"] = b"0"*40+b"\n"
        self.rejected("wrong revision")

    def test_wrong_builder_identity(self):
        name = P+"build-gate/scope.txt"
        self.files[name] = self.files[name].replace(b"5027e1b4c02c7071ef3d716098031613c7879fd2", b"0"*40)
        self.rejected("wrong build gate scope")

    def test_failed_subgroup(self):
        self.files[I+"android/result.txt"] = b"FAILED\n"
        self.rejected("unexpected subgroup result")

    def test_duplicate_ok(self):
        self.files[I+"android/abi-parser.log"] += b"OK\n"
        self.rejected("unexpected regression result")

    def test_contradictory_js_count(self):
        self.files[I+"financial/javascript.log"] += b"# fail 1\n"
        self.rejected("wrong JS counter")

    def test_missing_accounting_completion(self):
        self.files[I+"financial/accounting.log"] = b"INCOMPLETE\n"
        self.rejected("missing synthetic accounting result")

if __name__ == "__main__":
    if sys.argv[1:] != ["MWD_CORRECTED_EVIDENCE_REVIEW_TESTS_AUTHORIZED"]:
        raise SystemExit("Explicit owner authorization required; no tests executed.")
    unittest.main(argv=[sys.argv[0]], verbosity=2)
