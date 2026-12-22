#!/usr/bin/env python3
"""Manual isolated regression suite for the Android delivery verifier.

Synthetic files only: no real APK, database, credentials, network or installation.
Run explicitly after authorization:
  python3 -I -B scripts/tests/test-reconcilelab-delivery-integrity.py MWD_SYNTHETIC_ONLY
"""
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

VERIFIER = Path(__file__).resolve().parents[1] / "proposals" / "verify-reconcilelab-delivery.py"
REVISION = "a" * 40
APK = "candidate-INTERNAL-NOT-VALIDATED.apk"
EVIDENCE = ("scope.txt", "javascript.log", "accounting.log", "result.txt")
ROOT = (
    APK, "SHA256SUMS", "audit.json", "java-version", "javascript-toolchain.txt",
    "source-inputs.sha256", "reviewed-package.json", "approved-evidence-manifest.sha256",
    "revision.txt", "dependency-lock.sha256", "STATUS.txt",
)
ALL = ROOT + tuple("synthetic-evidence/" + n for n in ("SHA256SUMS",) + EVIDENCE)
RESULT = (b"PASS: combined synthetic gate only. Hosted functionality, "
          b"APK build and emulator acceptance remain unverified.\n")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def manifest(root, names):
    return "".join(f"{digest(root / n)}  {n}\n" for n in names).encode("ascii")


class IntegrityTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="mwd-synthetic-delivery-")
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name) / "package"
        self.ev = self.root / "synthetic-evidence"
        self.ev.mkdir(parents=True)
        for name in ROOT:
            (self.root / name).write_bytes(b"synthetic fixture only\n")
        (self.root / APK).write_bytes(b"NOT AN APK; synthetic bytes\n")
        (self.root / "revision.txt").write_text(REVISION + "\n", encoding="ascii")
        (self.root / "dependency-lock.sha256").write_text("c" * 64 + "\n", encoding="ascii")
        (self.root / "STATUS.txt").write_bytes(
            b"INTERNAL ONLY: binary inspection and emulator acceptance pending.\n")
        (self.ev / "scope.txt").write_text(
            f"checkout={REVISION}\njavascript_source={'d'*40}\n"
            f"node_image=sha256:{'e'*64}\npostgres_image=sha256:{'f'*64}\n",
            encoding="ascii")
        (self.ev / "javascript.log").write_bytes(b"synthetic log fixture\n")
        (self.ev / "accounting.log").write_bytes(b"synthetic accounting fixture\n")
        (self.ev / "result.txt").write_bytes(RESULT)
        (self.root / "SHA256SUMS").write_bytes(manifest(self.root, (APK,)))
        self.reseal_evidence()
        self.reseal_package()

    def reseal_evidence(self):
        (self.ev / "SHA256SUMS").write_bytes(manifest(self.ev, EVIDENCE))
        self.approved = digest(self.ev / "SHA256SUMS")
        (self.root / "approved-evidence-manifest.sha256").write_text(
            self.approved + "\n", encoding="ascii")

    def reseal_package(self):
        (self.root / "PACKAGE-SHA256SUMS").write_bytes(manifest(self.root, ALL))

    def invoke(self, revision=None, approved=None):
        return subprocess.run(
            [sys.executable, "-I", "-B", str(VERIFIER), str(self.root),
             REVISION if revision is None else revision,
             self.approved if approved is None else approved],
            cwd=self.tmp.name, capture_output=True, text=True, timeout=10,
            env={"PATH": os.defpath, "LC_ALL": "C"})

    def reject(self, reason, **kwargs):
        result = self.invoke(**kwargs)
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertNotIn("PASS:", result.stdout)
        self.assertIn(reason, result.stderr)

    def test_valid_synthetic_structure_not_apk_acceptance(self):
        result = self.invoke()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("integrity and evidence binding only", result.stdout)
        self.assertIn("PENDING:", result.stdout)

    def test_changed_apk(self):
        (self.root / APK).write_bytes(b"tampered synthetic bytes")
        self.reject("package checksum mismatch")

    def test_missing_apk(self):
        (self.root / APK).unlink()
        self.reject("unexpected or missing package entries")

    def test_unexpected_file(self):
        (self.root / "extra.txt").write_bytes(b"extra")
        self.reject("unexpected or missing package entries")

    def test_missing_evidence(self):
        (self.ev / "accounting.log").unlink()
        self.reject("unexpected or missing evidence entries")

    def test_extra_evidence(self):
        (self.ev / "extra.log").write_bytes(b"extra")
        self.reject("unexpected or missing evidence entries")

    def test_duplicate_manifest_line(self):
        p = self.root / "PACKAGE-SHA256SUMS"
        p.write_bytes(p.read_bytes() + p.read_bytes().splitlines(keepends=True)[0])
        self.reject("unexpected or duplicate checksum entry")

    def test_incomplete_manifest(self):
        p = self.root / "PACKAGE-SHA256SUMS"
        p.write_bytes(b"".join(p.read_bytes().splitlines(keepends=True)[:-1]))
        self.reject("manifest is incomplete")

    def test_traversal_manifest_entry(self):
        p = self.root / "PACKAGE-SHA256SUMS"
        p.write_bytes(p.read_bytes() + ("0" * 64 + "  ../outside\n").encode())
        self.reject("unexpected or duplicate checksum entry")

    def test_malformed_manifest(self):
        (self.root / "PACKAGE-SHA256SUMS").write_bytes(b"bad checksum\n")
        self.reject("malformed checksum entry")

    def test_symlink_apk(self):
        outside = Path(self.tmp.name) / "outside"
        outside.write_bytes((self.root / APK).read_bytes())
        (self.root / APK).unlink()
        (self.root / APK).symlink_to(outside)
        self.reject("REJECT PACKAGE:")

    def test_fifo_apk(self):
        (self.root / APK).unlink()
        os.mkfifo(self.root / APK)
        self.reject("not a regular file")

    def test_empty_apk(self):
        (self.root / APK).write_bytes(b"")
        self.reject("invalid file size")

    def test_wrong_revision(self):
        self.reject("package revision mismatch", revision="b" * 40)

    def test_invalid_revision_format(self):
        self.reject("invalid expected revision", revision="not-a-sha")

    def test_wrong_approved_digest(self):
        self.reject("approved digest record mismatch", approved="0" * 64)

    def test_resealed_evidence_not_independently_approved(self):
        original = self.approved
        (self.ev / "javascript.log").write_bytes(b"changed log")
        self.reseal_evidence()
        (self.root / "approved-evidence-manifest.sha256").write_text(original + "\n")
        self.reseal_package()
        self.reject("evidence manifest is not independently approved", approved=original)

    def test_resealed_inconsistent_apk_checksums(self):
        (self.root / APK).write_bytes(b"changed synthetic bytes")
        self.reseal_package()
        self.reject("APK checksum records disagree")

    def test_resealed_status_claim(self):
        (self.root / "STATUS.txt").write_bytes(b"READY FOR DISTRIBUTION\n")
        self.reseal_package()
        self.reject("missing internal-only status")

    def test_resealed_wrong_evidence_revision(self):
        p = self.ev / "scope.txt"
        p.write_text(p.read_text().replace(REVISION, "b" * 40))
        self.reseal_evidence()
        self.reseal_package()
        self.reject("evidence revision mismatch")

    def test_resealed_failed_evidence_result(self):
        (self.ev / "result.txt").write_bytes(b"FAIL\n")
        self.reseal_evidence()
        self.reseal_package()
        self.reject("synthetic evidence result is not approved")

    def test_resealed_bad_dependency_digest(self):
        (self.root / "dependency-lock.sha256").write_bytes(b"invalid\n")
        self.reseal_package()
        self.reject("invalid dependency lock digest")

    def test_documented_boundary_rehashed_apk_requires_provenance(self):
        # An internally consistent package is not an authenticated APK.
        (self.root / APK).write_bytes(b"replacement synthetic binary")
        (self.root / "SHA256SUMS").write_bytes(manifest(self.root, (APK,)))
        self.reseal_package()
        result = self.invoke()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("PENDING: trusted build provenance", result.stdout)


if __name__ == "__main__":
    if sys.argv[1:] != ["MWD_SYNTHETIC_ONLY"]:
        raise SystemExit("Manual authorization token MWD_SYNTHETIC_ONLY required")
    unittest.main(argv=[sys.argv[0]], verbosity=2)
