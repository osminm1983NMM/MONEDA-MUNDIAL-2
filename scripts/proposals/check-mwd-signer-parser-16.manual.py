#!/usr/bin/env python3
"""Manual synthetic output checks; not a real APK or certificate test."""
import pathlib, runpy, sys, unittest

if len(sys.argv)!=2 or sys.argv[1]!="MWD_SIGNER_PARSER_16_AUTHORIZED":
    sys.exit("Explicit owner authorization required; no checks executed.")
review=runpy.run_path(str(pathlib.Path(__file__).with_name("inspect-reconcilelab-apk-v2.manual.py")))["verified_signer_digest"]
DIGEST="ab"*32
V2="Verified using v2 scheme (APK Signature Scheme v2): true"
V3="Verified using v3 scheme (APK Signature Scheme v3): true"
COUNT="Number of signers: 1"
LEGACY="Signer #1 certificate SHA-256 digest: "+DIGEST
NEW="V2 Signer: certificate SHA-256 digest: "+DIGEST
def sample(cert=LEGACY,scheme=V2,count=COUNT,verdict="Verifies"):
    return "\n".join([verdict,scheme,count,cert])+"\n"

class SignerOutput(unittest.TestCase):
    def test_01_legacy_v2(self): self.assertEqual(review(sample()),DIGEST)
    def test_02_v2_label_fixture(self): self.assertEqual(review(sample(NEW)),DIGEST)
    def test_03_legacy_v3(self): self.assertEqual(review(sample(scheme=V3)),DIGEST)
    def test_04_uppercase_digest(self): self.assertEqual(review(sample(LEGACY[:-64]+DIGEST.upper())),DIGEST)
    def test_05_no_positive_verdict(self):
        with self.assertRaises(ValueError): review(sample(verdict="unknown"))
    def test_06_negative_verdict(self):
        with self.assertRaises(ValueError): review(sample()+"DOES NOT VERIFY\n")
    def test_07_duplicate_verdict(self):
        with self.assertRaises(ValueError): review(sample()+"Verifies\n")
    def test_08_missing_count(self):
        with self.assertRaises(ValueError): review(sample(count=""))
    def test_09_two_signers(self):
        with self.assertRaises(ValueError): review(sample(count="Number of signers: 2"))
    def test_10_duplicate_count(self):
        with self.assertRaises(ValueError): review(sample()+COUNT+"\n")
    def test_11_error_line(self):
        with self.assertRaises(ValueError): review(sample()+"ERROR: synthetic error\n")
    def test_12_v1_only(self):
        with self.assertRaises(ValueError): review(sample(scheme="Verified using v1 scheme (JAR signing): true"))
    def test_13_ambiguous_digest(self):
        with self.assertRaises(ValueError): review(sample()+NEW+"\n")
    def test_14_wrong_label(self):
        with self.assertRaises(ValueError): review(sample("Unrecognized certificate SHA-256 digest: "+DIGEST))
    def test_15_wrong_digest_length(self):
        with self.assertRaises(ValueError): review(sample(LEGACY[:-2]))
    def test_16_v2_label_without_v2(self):
        with self.assertRaises(ValueError): review(sample(NEW,scheme=V3))

if __name__=="__main__":
    suite=unittest.defaultTestLoader.loadTestsFromTestCase(SignerOutput)
    if suite.countTestCases()!=16: sys.exit("Unexpected test count")
    result=unittest.TextTestRunner(verbosity=2).run(suite)
    if not result.wasSuccessful() or result.testsRun!=16: sys.exit(1)
    print("PASS 16 synthetic signer-output checks only; no real APK, certificate identity or distribution approval.")
