#!/usr/bin/env python3
"""Read-only integrity review of the V4 emulator-checked artifact.

Expected ZIP digest and attempt must come from independently checked GitHub
Actions metadata for successful run 50918607326. No extraction or installation.
This is not cryptographic verification of the APK signer or delivery approval.
"""
import argparse
import hashlib
import json
import re
import stat
import zipfile
from pathlib import Path

RUN = "50918607326"
SOURCE = "99544f75f5f33186ddeb20d37ca0f7575b8a8789"
HELPER = "5e54532275018cc3b9f92cda333e1cb563b582a2"
WORKFLOW = "c31185d0dbb8bf5409fb49b29fd4e617cab01bc1"
APK = "MonedaMundial-ReconcileLAB.apk"
REQUIRED = {APK, "apk.sha256", "certificate.sha256", "SHA256SUMS",
            "binary-validation.txt", "emulator-validation.txt", "provenance.txt",
            "revision.txt", "dependency-lock.sha256", "audit.json", "java-version",
            "package.json", "package-lock.json", "security-preflight.json"}

def require(condition, message):
    if not condition:
        raise SystemExit("BLOCKED: " + message)

def sha(value):
    return bool(re.fullmatch(r"[0-9a-f]{64}", value))

def stream_digest(stream):
    h = hashlib.sha256()
    for chunk in iter(lambda: stream.read(1024 * 1024), b""):
        h.update(chunk)
    return h.hexdigest()

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("archive", type=Path)
    p.add_argument("expected_zip_sha256")
    p.add_argument("expected_attempt")
    a = p.parse_args()
    require(a.archive.is_file() and not a.archive.is_symlink(), "invalid archive")
    require(0 < a.archive.stat().st_size <= 750_000_000, "archive size outside limit")
    require(sha(a.expected_zip_sha256), "invalid independently expected ZIP digest")
    require(re.fullmatch(r"[1-9][0-9]*", a.expected_attempt), "invalid attempt")
    # Single open file descriptor; no extraction of untrusted ZIP entries.
    with a.archive.open("rb") as raw:
        require(stream_digest(raw) == a.expected_zip_sha256, "ZIP hash mismatch")
        raw.seek(0)
        with zipfile.ZipFile(raw) as z:
            entries = z.infolist()
            require(len(entries) == len(REQUIRED), "unexpected member count")
            require({e.filename for e in entries} == REQUIRED, "missing, duplicate or unexpected members")
            for e in entries:
                require(not e.is_dir() and not stat.S_ISLNK(e.external_attr >> 16)
                        and not (e.flag_bits & 1), "invalid member type")
                limit = 700_000_000 if e.filename == APK else 10_000_000
                require(0 < e.file_size <= limit, "invalid member size: " + e.filename)
            def read(name):
                return z.read(name)
            def line(name):
                return read(name).decode("utf-8").strip()
            apk_hash = line("apk.sha256")
            cert_hash = line("certificate.sha256")
            lock_hash = line("dependency-lock.sha256")
            require(all(sha(x) for x in (apk_hash, cert_hash, lock_hash)), "invalid digest")
            with z.open(APK) as apk:
                require(stream_digest(apk) == apk_hash, "APK hash mismatch")
            require(line("SHA256SUMS") == apk_hash + "  " + APK, "checksum manifest mismatch")
            require(line("provenance.txt").splitlines() == [
                "workflow_run=" + RUN, "attempt=" + a.expected_attempt,
                "source=" + SOURCE, "scope=offline_lab_only",
                "helper_revision=" + HELPER, "workflow_revision=" + WORKFLOW],
                "run provenance mismatch")
            require(line("revision.txt") == SOURCE, "application revision mismatch")
            require(hashlib.sha256(read("package-lock.json")).hexdigest() == lock_hash,
                    "dependency lock mismatch")
            preflight = json.loads(read("security-preflight.json"))
            require(preflight["status"] == "EVIDENCE_PREFLIGHT_ONLY_NOT_APK_APPROVED"
                    and str(preflight["dependency_run"]) == "50913823916"
                    and str(preflight["signer_run"]) == "50915637806"
                    and preflight["dependency_lock_sha256"] == lock_hash,
                    "security evidence mismatch")
            audit = json.loads(read("audit.json"))
            require(not audit.get("error") and audit.get("vulnerabilities") == {}
                    and audit["metadata"]["vulnerabilities"]["total"] == 0,
                    "audit not clear")
            package = json.loads(read("package.json"))
            require(package["dependencies"]["expo"] == "58.1.4"
                    and package["overrides"]["simple-plist"]["plist"] == "5.0.1",
                    "unexpected dependency proposal")
            binary = line("binary-validation.txt").splitlines()
            emulator = line("emulator-validation.txt").splitlines()
            for lines in (binary, emulator):
                require("APK SHA-256: " + apk_hash in lines
                        and "Expected signing certificate SHA-256: " + cert_hash in lines
                        and "PASS: exactly one verified signer matches independent certificate SHA-256" in lines
                        and "PASS: package, expected signer, backup restriction, debug restriction, selected permissions and architectures" in lines,
                        "binary evidence incomplete or not bound to APK")
            require("PASS: disposable emulator identity, boot, package absence and offline settings" in emulator,
                    "offline environment controls absent")
            require("PASS: offline launch and blocked-connection screen for APK SHA-256 " + apk_hash
                    in emulator, "offline startup evidence absent")
    print(json.dumps({"status": "ARTIFACT_INTEGRITY_ONLY_NOT_DELIVERY_APPROVED",
                      "run": RUN, "attempt": a.expected_attempt,
                      "apk_sha256": apk_hash, "reported_certificate_sha256": cert_hash,
                      "remaining": ["independently verify successful GitHub run and artifact metadata",
                                    "verify actual APK signature and manifest using trusted Android tools",
                                    "evaluate final regression and obtain physical installation authorization"]}, indent=2))

if __name__ == "__main__":
    main()
