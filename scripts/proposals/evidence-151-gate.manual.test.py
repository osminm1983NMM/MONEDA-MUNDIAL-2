#!/usr/bin/env python3
"""Manual synthetic regression suite for the 151-check evidence snapshot.
Fixtures are fabricated exclusively for testing the gate, not approval evidence.
No build, network, hosted services, real balances or credentials.
"""
import hashlib
from pathlib import Path
import runpy
import sys
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
G = runpy.run_path(str(HERE / "build-after-151.manual.py"))
L = runpy.run_path(str(HERE / "build-after-137.manual.py"))
REV = "a" * 40
NODE = "node_image=sha256:" + "b" * 64
PG = "postgres_image=sha256:" + "c" * 64

class Evidence151Tests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="mwd-151-fixture-")
        self.addCleanup(temp.cleanup)
        self.source = Path(temp.name) / "source"
        self.target = Path(temp.name) / "target"
        self.target.mkdir()
        for d in ("additional", "integrated/android", "integrated/financial"):
            (self.source / d).mkdir(parents=True)
        self.put("scope.txt", f"checkout={REV}\n{NODE}\n{PG}\nscope=151_synthetic_checks_and_accounting_rehearsal_only\n")
        self.put("result.txt", G["TOP_PASS"])
        self.put("additional/scope.txt", f"checkout={REV}\nscope=14_synthetic_full_evidence_gate_regressions_only\nbuilder_blob=e781fe130fa6df6b32f78ac24bb0932f397544d1\ntest_blob=af68cfa654b80c092dbf47cd6593e592fc5447d3\n")
        self.put("additional/python-version.txt", "Python 3.11.0\n")
        self.put("additional/regressions.log", "Ran 14 tests in 0.001s\n\nOK\n")
        self.put("additional/result.txt", G["ADDITIONAL_PASS"])
        self.put("integrated/scope.txt", f"checkout={REV}\n{NODE}\n{PG}\nscope=synthetic_only\n")
        self.put("integrated/result.txt", L["TOP_PASS"])
        self.put("integrated/android/scope.txt", f"checkout={REV}\nscope=synthetic_android_parsers_only\n")
        self.put("integrated/android/python-version.txt", "Python 3.11.0\n")
        self.put("integrated/android/result.txt", L["ANDROID_PASS"])
        for log, count in (("evidence-parser.log",18),("package-parser.log",23),
                           ("offline-ui-parser.log",12),("abi-parser.log",11)):
            self.put("integrated/android/"+log, f"Ran {count} tests in 0.001s\n\nOK\n")
        self.put("integrated/financial/scope.txt", f"checkout={REV}\njavascript_source=79e82a34b0b1a446bf05af1e57e39f2933674f4a\n{NODE}\n{PG}\n")
        self.put("integrated/financial/result.txt", L["FINANCIAL_PASS"])
        self.put("integrated/financial/javascript.log", "# tests 73\n# pass 73\n# fail 0\n# skipped 0\n# cancelled 0\n# todo 0\n")
        self.put("integrated/financial/accounting.log", "Rehearsal: baseline, mismatch rejection, restoration and transfer replay completed. No real server or RPC tested.\n")
        self.seal()

    def put(self, name, value):
        (self.source/name).write_bytes(value.encode() if isinstance(value,str) else value)

    def digest(self, name):
        return hashlib.sha256((self.source/name).read_bytes()).hexdigest()

    def seal(self):
        for prefix, members in (
            ("additional/",G["ADDITIONAL"]),
            ("integrated/android/",L["ANDROID"]),
            ("integrated/financial/",L["FINANCIAL"]),
            ("integrated/",L["TOP"]),
            ("",G["TOP"]),
        ):
            self.put(prefix+"SHA256SUMS", "".join(self.digest(prefix+n)+"  "+n+"\n" for n in members))
        self.approved=self.digest("SHA256SUMS")

    def check(self, approved=None, revision=REV):
        return G["snapshot"](self.source,self.target,revision,
                             self.approved if approved is None else approved,L)

    def test_valid_synthetic_tree(self):
        self.assertEqual(self.check(), self.digest("integrated/SHA256SUMS"))
        for p in self.source.rglob("*"):
            if p.is_file():
                self.assertEqual(p.read_bytes(), (self.target/p.relative_to(self.source)).read_bytes())

    def test_unapproved_manifest(self):
        with self.assertRaisesRegex(ValueError,"unapproved"):
            self.check(approved="0"*64)

    def test_wrong_revision(self):
        with self.assertRaisesRegex(ValueError,"wrong revision or scope"):
            self.check(revision="d"*40)

    def test_missing_additional_log(self):
        (self.source/"additional/regressions.log").unlink()
        with self.assertRaisesRegex(ValueError,"unexpected entries"):
            self.check()

    def test_extra_top_file(self):
        self.put("unexpected.txt","unexpected")
        with self.assertRaisesRegex(ValueError,"unexpected top-level"):
            self.check()

    def test_tampered_additional_log(self):
        self.put("additional/regressions.log","tampered\n")
        with self.assertRaisesRegex(ValueError,"manifest mismatch"):
            self.check()

    def test_tampered_nested_financial_log(self):
        self.put("integrated/financial/accounting.log","tampered\n")
        with self.assertRaisesRegex(ValueError,"manifest mismatch"):
            self.check()

    def test_resealed_wrong_count(self):
        self.put("additional/regressions.log","Ran 13 tests in 0.001s\n\nOK\n")
        self.seal()
        with self.assertRaisesRegex(ValueError,"invalid additional regression summary"):
            self.check()

    def test_resealed_skipped_case(self):
        self.put("additional/regressions.log","Ran 14 tests in 0.001s\n\nOK (skipped=1)\n")
        self.seal()
        with self.assertRaisesRegex(ValueError,"invalid additional regression summary"):
            self.check()

    def test_resealed_duplicate_summary(self):
        self.put("additional/regressions.log","Ran 14 tests in 0.001s\nRan 14 tests in 0.002s\nOK\n")
        self.seal()
        with self.assertRaisesRegex(ValueError,"invalid additional regression summary"):
            self.check()

    def test_resealed_failed_result(self):
        self.put("result.txt","FAIL\n")
        self.seal()
        with self.assertRaisesRegex(ValueError,"missing exact passing result"):
            self.check()

    def test_resealed_wrong_additional_scope(self):
        p="additional/scope.txt"
        self.put(p,(self.source/p).read_text().replace(REV,"d"*40))
        self.seal()
        with self.assertRaisesRegex(ValueError,"additional scope mismatch"):
            self.check()

    def test_resealed_wrong_integrated_images(self):
        p="integrated/scope.txt"
        self.put(p,(self.source/p).read_text().replace(NODE,PG))
        self.seal()
        with self.assertRaisesRegex(ValueError,"integrated scope mismatch"):
            self.check()

    def test_resealed_bad_abi_summary(self):
        self.put("integrated/android/abi-parser.log","Ran 10 tests in 0.001s\n\nOK\n")
        self.seal()
        with self.assertRaisesRegex(ValueError,"invalid Android summary"):
            self.check()

    def test_symlink_file(self):
        p=self.source/"additional/regressions.log"
        outside=self.source.parent/"outside.log"
        outside.write_bytes(p.read_bytes())
        p.unlink()
        p.symlink_to(outside)
        with self.assertRaises(OSError):
            self.check()

    def test_symlink_directory(self):
        p=self.source/"additional"
        outside=self.source.parent/"outside"
        p.rename(outside)
        p.symlink_to(outside,target_is_directory=True)
        with self.assertRaises(OSError):
            self.check()

if __name__=="__main__":
    if sys.argv[1:] != ["MWD_EVIDENCE_151_REGRESSION_AUTHORIZED"]:
        raise SystemExit("Manual authorization required; no tests executed.")
    unittest.main(argv=[sys.argv[0]],verbosity=2)
