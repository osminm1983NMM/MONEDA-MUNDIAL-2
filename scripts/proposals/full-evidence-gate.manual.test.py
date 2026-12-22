#!/usr/bin/env python3
"""Manual regression of the full-evidence snapshot only. No build or network.
Synthetic fixtures are not independently approved evidence.
"""
import hashlib
import pathlib
import runpy
import sys
import tempfile
import unittest

G = runpy.run_path(str(pathlib.Path(__file__).resolve().with_name("build-after-137.manual.py")))
REV = "a"*40
NODE = "node_image=sha256:"+"b"*64
PG = "postgres_image=sha256:"+"c"*64

class FullEvidenceTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="mwd-full-evidence-fixture-")
        self.addCleanup(tmp.cleanup)
        self.root = pathlib.Path(tmp.name)/"source"
        self.target = pathlib.Path(tmp.name)/"snapshot"
        for name in ("android", "financial"):
            (self.root/name).mkdir(parents=True)
        self.target.mkdir()
        self.put("scope.txt", f"checkout={REV}\n{NODE}\n{PG}\nscope=synthetic_only\n")
        self.put("android/scope.txt", f"checkout={REV}\nscope=synthetic_android_parsers_only\n")
        self.put("financial/scope.txt", f"checkout={REV}\njavascript_source=79e82a34b0b1a446bf05af1e57e39f2933674f4a\n{NODE}\n{PG}\n")
        for name,count in (("evidence-parser.log",18),("package-parser.log",23),
                           ("offline-ui-parser.log",12),("abi-parser.log",11)):
            self.put("android/"+name, f"synthetic fixture\nRan {count} tests in 0.001s\n\nOK\n")
        self.put("android/python-version.txt", "Python 3.11.0\n")
        self.put("financial/javascript.log", "# tests 73\n# pass 73\n# fail 0\n# skipped 0\n# cancelled 0\n# todo 0\n")
        self.put("financial/accounting.log", "Rehearsal: baseline, mismatch rejection, restoration and transfer replay completed. No real server or RPC tested.\n")
        for prefix,key in (("", "TOP_PASS"),("android/","ANDROID_PASS"),("financial/","FINANCIAL_PASS")):
            self.put(prefix+"result.txt",G[key])
        self.reseal()

    def put(self,name,value):
        (self.root/name).write_bytes(value.encode() if isinstance(value,str) else value)

    def digest(self,name):
        return hashlib.sha256((self.root/name).read_bytes()).hexdigest()

    def reseal(self):
        for prefix,key in (("android/","ANDROID"),("financial/","FINANCIAL"),("","TOP")):
            self.put(prefix+"SHA256SUMS","".join(self.digest(prefix+n)+"  "+n+"\n" for n in G[key]))
        self.approved=self.digest("SHA256SUMS")

    def check(self, approved=None, revision=REV):
        return G["snapshot"](self.root,self.target,revision,self.approved if approved is None else approved)

    def reject(self, reason, **kwargs):
        with self.assertRaisesRegex(ValueError,reason):
            self.check(**kwargs)
        self.assertEqual(list(self.target.iterdir()),[])

    def test_complete_synthetic_snapshot(self):
        self.assertEqual(self.check(),self.digest("financial/SHA256SUMS"))
        for file in self.root.rglob("*"):
            if file.is_file():
                self.assertEqual(file.read_bytes(),(self.target/file.relative_to(self.root)).read_bytes())

    def test_unapproved_digest(self):
        self.reject("unapproved full evidence manifest",approved="0"*64)

    def test_tampered_abi_log(self):
        self.put("android/abi-parser.log","tampered")
        self.reject("checksum mismatch: android/")

    def test_missing_abi_log(self):
        (self.root/"android/abi-parser.log").unlink()
        self.reject("unexpected child evidence entries: android")

    def test_extra_file(self):
        self.put("android/extra.log","extra")
        self.reject("unexpected child evidence entries: android")

    def test_resealed_wrong_revision(self):
        self.reject("top-level revision/scope mismatch",revision="d"*40)

    def test_resealed_wrong_android_scope(self):
        self.put("android/scope.txt",f"checkout={'e'*40}\nscope=synthetic_android_parsers_only\n")
        self.reseal()
        self.reject("Android scope mismatch")

    def test_resealed_mismatched_financial_images(self):
        self.put("financial/scope.txt",f"checkout={REV}\njavascript_source=79e82a34b0b1a446bf05af1e57e39f2933674f4a\n{PG}\n{NODE}\n")
        self.reseal()
        self.reject("financial scope mismatch")

    def test_resealed_failed_top_result(self):
        self.put("result.txt","FAIL\n")
        self.reseal()
        self.reject("missing exact passing result")

    def test_resealed_wrong_abi_count(self):
        self.put("android/abi-parser.log","Ran 10 tests in 0.001s\n\nOK\n")
        self.reseal()
        self.reject("invalid Android summary: abi-parser.log")

    def test_resealed_skipped_abi(self):
        self.put("android/abi-parser.log","Ran 11 tests in 0.001s\n\nOK (skipped=1)\n")
        self.reseal()
        self.reject("invalid Android summary: abi-parser.log")

    def test_resealed_duplicate_abi_summary(self):
        self.put("android/abi-parser.log","Ran 11 tests in 0.001s\nRan 11 tests in 0.002s\nOK\n")
        self.reseal()
        self.reject("invalid Android summary: abi-parser.log")

    def test_symlink_log(self):
        path=self.root/"android/abi-parser.log"
        outside=self.root.parent/"outside"
        outside.write_bytes(path.read_bytes())
        path.unlink()
        path.symlink_to(outside)
        with self.assertRaises(OSError):
            self.check()
        self.assertEqual(list(self.target.iterdir()),[])

    def test_symlink_child_directory(self):
        folder=self.root/"android"
        outside=self.root.parent/"outside-android"
        folder.rename(outside)
        folder.symlink_to(outside,target_is_directory=True)
        with self.assertRaises(OSError):
            self.check()
        self.assertEqual(list(self.target.iterdir()),[])

if __name__=="__main__":
    if sys.argv[1:] != ["MWD_FULL_EVIDENCE_REGRESSION_AUTHORIZED"]:
        raise SystemExit("Manual authorization required; no tests executed.")
    unittest.main(argv=[sys.argv[0]],verbosity=2)
