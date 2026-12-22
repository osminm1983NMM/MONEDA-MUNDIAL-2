#!/usr/bin/env python3
"""Read-only delivery integrity gate; not APK signature or emulator acceptance.

Run only on an internal package in a disposable environment. Expected revision
and evidence manifest digest must come from independently reviewed records.
No network, installation, build, database access or automatic test execution.
"""
import argparse
import hashlib
import os
import re
import stat
from pathlib import Path

APK = "candidate-INTERNAL-NOT-VALIDATED.apk"
EVIDENCE = ("scope.txt", "javascript.log", "accounting.log", "result.txt")
ROOT_FILES = (
    APK, "SHA256SUMS", "audit.json", "java-version",
    "javascript-toolchain.txt", "source-inputs.sha256", "reviewed-package.json",
    "approved-evidence-manifest.sha256", "revision.txt",
    "dependency-lock.sha256", "STATUS.txt",
)
PACKAGE_FILES = ROOT_FILES + tuple(
    "synthetic-evidence/" + n for n in ("SHA256SUMS",) + EVIDENCE
)
STATUS = b"INTERNAL ONLY: binary inspection and emulator acceptance pending.\n"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read_regular(directory_fd, name, limit, keep=False):
    """Read only regular files, with bounded length and no symlink following."""
    fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK,
                 dir_fd=directory_fd)
    with os.fdopen(fd, "rb") as f:
        before = os.fstat(f.fileno())
        require(stat.S_ISREG(before.st_mode), "not a regular file: " + name)
        require(0 < before.st_size <= limit, "invalid file size: " + name)
        h = hashlib.sha256()
        chunks = []
        total = 0
        while True:
            chunk = f.read(1024 * 1024)
            if not chunk:
                break
            total += len(chunk)
            require(total <= limit, "file exceeded size bound: " + name)
            h.update(chunk)
            if keep:
                chunks.append(chunk)
        after = os.fstat(f.fileno())
        require(total == before.st_size == after.st_size
                and before.st_mtime_ns == after.st_mtime_ns
                and before.st_ctime_ns == after.st_ctime_ns,
                "file changed during read: " + name)
        return h.hexdigest(), b"".join(chunks) if keep else None


def parse_manifest(data, expected):
    entries = {}
    for line in data.decode("ascii").splitlines():
        m = re.fullmatch(r"([0-9a-f]{64})  ([A-Za-z0-9._/-]+)", line)
        require(m is not None, "malformed checksum entry")
        digest, name = m.groups()
        require(name in expected and name not in entries,
                "unexpected or duplicate checksum entry: " + name)
        entries[name] = digest
    require(set(entries) == set(expected), "manifest is incomplete")
    return entries


def verify(package, revision, approved):
    require(re.fullmatch(r"[0-9a-f]{40}", revision), "invalid expected revision")
    require(re.fullmatch(r"[0-9a-f]{64}", approved), "invalid approved digest")
    flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
    root = os.open(package, flags)
    try:
        require(set(os.listdir(root)) ==
                set(ROOT_FILES) | {"PACKAGE-SHA256SUMS", "synthetic-evidence"},
                "unexpected or missing package entries")
        evidence = os.open("synthetic-evidence", flags, dir_fd=root)
        try:
            require(set(os.listdir(evidence)) == set(EVIDENCE) | {"SHA256SUMS"},
                    "unexpected or missing evidence entries")
            _, package_manifest = read_regular(root, "PACKAGE-SHA256SUMS", 8192, True)
            expected = parse_manifest(package_manifest, PACKAGE_FILES)
            retained = {}
            for name in PACKAGE_FILES:
                is_evidence = name.startswith("synthetic-evidence/")
                directory = evidence if is_evidence else root
                basename = name.split("/")[-1]
                limit = 1024**3 if name == APK else 16 * 1024**2
                digest, data = read_regular(directory, basename, limit, name != APK)
                require(digest == expected[name], "package checksum mismatch: " + name)
                retained[name] = data
            require(retained["revision.txt"] == (revision + "\n").encode(),
                    "package revision mismatch")
            require(retained["approved-evidence-manifest.sha256"] ==
                    (approved + "\n").encode(), "approved digest record mismatch")
            require(retained["STATUS.txt"] == STATUS, "missing internal-only status")
            require(re.fullmatch(rb"[0-9a-f]{64}\n", retained["dependency-lock.sha256"]),
                    "invalid dependency lock digest")
            apk_entries = parse_manifest(retained["SHA256SUMS"], (APK,))
            require(apk_entries[APK] == expected[APK], "APK checksum records disagree")
            manifest = retained["synthetic-evidence/SHA256SUMS"]
            require(hashlib.sha256(manifest).hexdigest() == approved,
                    "evidence manifest is not independently approved")
            evidence_entries = parse_manifest(manifest, EVIDENCE)
            for name in EVIDENCE:
                require(evidence_entries[name] == expected["synthetic-evidence/" + name],
                        "evidence checksum records disagree: " + name)
            scope = retained["synthetic-evidence/scope.txt"].decode("utf-8").splitlines()
            require(len(scope) == 4 and scope[0] == "checkout=" + revision,
                    "evidence revision mismatch")
            require(retained["synthetic-evidence/result.txt"] == (
                    b"PASS: combined synthetic gate only. Hosted functionality, "
                    b"APK build and emulator acceptance remain unverified.\n"),
                    "synthetic evidence result is not approved")
            print("PASS: internal package integrity and evidence binding only.")
            print("APK SHA-256:", expected[APK])
            print("PENDING: trusted build provenance, signature, package ID, permissions, emulator.")
        finally:
            os.close(evidence)
    finally:
        os.close(root)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path)
    parser.add_argument("reviewed_revision")
    parser.add_argument("independently_approved_manifest_sha256")
    args = parser.parse_args()
    try:
        verify(args.package, args.reviewed_revision,
               args.independently_approved_manifest_sha256)
    except (OSError, ValueError) as exc:
        parser.exit(1, "REJECT PACKAGE: " + str(exc) + "\n")


if __name__ == "__main__":
    main()
