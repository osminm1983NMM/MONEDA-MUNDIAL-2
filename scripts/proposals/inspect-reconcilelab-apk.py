#!/usr/bin/env python3
"""Manual, offline APK binary acceptance preflight, never a release approval.

Use Python 3.11+ in a disposable offline VM with independently trusted SDK tools
and no credentials.
Expected APK and certificate digests must come from a trusted build review;
copying hashes from the candidate package itself is not approval.
No signing, installation, emulator, network, SQL, or publishing.
"""
import argparse
import hashlib
import os
import re
import stat
import subprocess
import sys
import tempfile
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

APK = "candidate-INTERNAL-NOT-VALIDATED.apk"
PACKAGE = "com.monedamundial.app.reconcilelab"
VERSION = "2.0.0"
ANDROID = "{http://schemas.android.com/apk/res/android}"
BLOCKED = {
    "android.permission.SYSTEM_ALERT_WINDOW",
    "android.permission.READ_EXTERNAL_STORAGE",
    "android.permission.WRITE_EXTERNAL_STORAGE",
    "android.permission.RECORD_AUDIO",
    "android.permission.CAMERA",
    "android.permission.READ_CONTACTS",
    "android.permission.ACCESS_FINE_LOCATION",
    "android.permission.ACCESS_COARSE_LOCATION",
}
DELIVERY_VERIFIER = Path(__file__).resolve().with_name("verify-reconcilelab-delivery.py")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(value):
    require(re.fullmatch(r"[0-9a-f]{64}", value), "expected lowercase SHA-256")
    return value


def trusted_tool(path, name):
    require(path.is_absolute() and path.name == name,
            "specify an absolute path to trusted " + name)
    path = path.resolve(strict=True)
    require(path.is_file() and os.access(path, os.X_OK), "tool is not executable")
    return str(path)


def run(command, env, cwd):
    result = subprocess.run(command, env=env, cwd=cwd, stdin=subprocess.DEVNULL,
                            capture_output=True, text=True, timeout=120)
    require(result.returncode == 0, "command failed: " + Path(command[0]).name)
    return result.stdout


def snapshot_apk(package, destination, expected):
    directory = os.open(package, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        fd = os.open(APK, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK,
                     dir_fd=directory)
        with os.fdopen(fd, "rb") as source, destination.open("xb") as target:
            info = os.fstat(source.fileno())
            require(stat.S_ISREG(info.st_mode) and 0 < info.st_size <= 1024**3,
                    "invalid APK file")
            digest = hashlib.sha256()
            total = 0
            for block in iter(lambda: source.read(1024 * 1024), b""):
                total += len(block)
                require(total <= 1024**3, "APK exceeds size limit")
                digest.update(block)
                target.write(block)
            require(total == info.st_size and digest.hexdigest() == expected,
                    "APK differs from independently approved binary digest")
        destination.chmod(0o400)
    finally:
        os.close(directory)


def verify_native_abis(apk):
    """Require actual 64-bit native libraries for ARM devices and x86 emulators.
    This checks ZIP paths and ELF identity only, not full runtime compatibility.
    """
    required = {"arm64-v8a": 183, "x86_64": 62}
    found = set()
    names = set()
    with zipfile.ZipFile(apk) as archive:
        for entry in archive.infolist():
            match = re.fullmatch(r"lib/(arm64-v8a|x86_64)/([^/]+\.so)", entry.filename)
            if not match:
                continue
            abi = match.group(1)
            require(entry.filename not in names, "duplicate native library path")
            names.add(entry.filename)
            require(not entry.is_dir() and entry.file_size >= 64,
                    "invalid native library size: " + abi)
            mode = entry.external_attr >> 16
            require(stat.S_IFMT(mode) in (0, stat.S_IFREG),
                    "native library is not a regular file")
            with archive.open(entry) as library:
                header = library.read(64)
            require(len(header) == 64 and header[:7] == b"\x7fELF\x02\x01\x01",
                    "expected ELF64 little-endian library: " + abi)
            require(int.from_bytes(header[16:18], "little") == 3
                    and int.from_bytes(header[18:20], "little") == required[abi],
                    "native library ELF type or machine mismatch: " + abi)
            found.add(abi)
    require(found == set(required), "missing required native ABI: " +
            ", ".join(sorted(set(required) - found)))


def verify_signature(output, certificate):
    certs = re.findall(
        r"^Signer #([0-9]+) certificate SHA-256 digest:\s*([0-9a-fA-F]{64})\s*$",
        output, re.MULTILINE)
    require(len(certs) == 1 and certs[0][0] == "1"
            and certs[0][1].lower() == certificate, "unexpected signing certificate(s)")
    signers = re.findall(r"^Number of signers:\s*([0-9]+)\s*$", output, re.MULTILINE)
    require(signers == ["1"], "expected exactly one signer")
    schemes = re.findall(
        r"^Verified using v([23]) scheme \([^\n]*\): (true|false)\s*$",
        output, re.MULTILINE)
    require(len({scheme for scheme, _ in schemes}) == len(schemes)
            and any(result == "true" for _, result in schemes),
            "no unambiguous verified v2/v3 APK signature")


def verify_manifest(xml, permissions):
    require("<!DOCTYPE" not in xml.upper() and "<!ENTITY" not in xml.upper(),
            "unexpected XML declaration")
    manifest = ET.fromstring(xml)
    require(manifest.tag == "manifest" and manifest.get("package") == PACKAGE,
            "unexpected Android application ID")
    require(manifest.get(ANDROID + "versionName") == VERSION, "unexpected version")
    require(not manifest.get("split") and not manifest.get(ANDROID + "split"),
            "expected standalone base APK")
    apps = manifest.findall("application")
    require(len(apps) == 1, "expected one application element")
    app = apps[0]
    require(app.get(ANDROID + "allowBackup") == "false", "backup not explicitly disabled")
    require(app.get(ANDROID + "debuggable", "false") == "false", "debuggable APK")
    require(app.get(ANDROID + "testOnly", "false") == "false", "test-only APK")
    declared = []
    for child in manifest:
        if child.tag.startswith("uses-permission"):
            require(child.tag in {"uses-permission", "uses-permission-sdk-23",
                                  "uses-permission-sdk-m"}, "unrecognized permission element")
            name = child.get(ANDROID + "name")
            require(name is not None and name.strip() == name and name, "invalid permission name")
            declared.append(name)
    actual = set(declared)
    require(not actual & BLOCKED, "blocked Android permission present")
    require(actual == permissions, "manifest permission set differs from reviewed allowlist")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("authorization", choices=["MWD_BINARY_INSPECTION_ONLY"])
    parser.add_argument("package", type=Path)
    parser.add_argument("reviewed_revision")
    parser.add_argument("approved_evidence_sha256")
    parser.add_argument("approved_apk_sha256")
    parser.add_argument("approved_certificate_sha256")
    parser.add_argument("--apksigner", required=True, type=Path)
    parser.add_argument("--apkanalyzer", required=True, type=Path)
    parser.add_argument("--java-home", required=True, type=Path)
    parser.add_argument("--allow-permission", action="append", default=[])
    args = parser.parse_args()
    try:
        require(sys.version_info >= (3, 11), "Python 3.11 or later required")
        apk_hash = sha(args.approved_apk_sha256)
        certificate = sha(args.approved_certificate_sha256)
        sha(args.approved_evidence_sha256)
        require(re.fullmatch(r"[0-9a-f]{40}", args.reviewed_revision), "invalid revision")
        permissions = set(args.allow_permission)
        require(len(permissions) == len(args.allow_permission), "duplicate approved permission")
        require(not permissions & BLOCKED, "reviewed allowlist contains blocked permission")
        require(all(re.fullmatch(r"[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+", p)
                    for p in permissions), "invalid approved permission")
        signer = trusted_tool(args.apksigner, "apksigner")
        analyzer = trusted_tool(args.apkanalyzer, "apkanalyzer")
        require(args.java_home.is_absolute(), "JAVA_HOME must be absolute")
        java_home = args.java_home.resolve(strict=True)
        require((java_home / "bin/java").is_file(), "trusted Java home is incomplete")
        package = args.package.absolute()
        with tempfile.TemporaryDirectory(prefix="mwd-binary-inspection-") as tmp:
            home = Path(tmp) / "home"
            home.mkdir(mode=0o700)
            env = {"PATH": str(java_home / "bin") + os.pathsep + os.defpath,
                   "JAVA_HOME": str(java_home), "HOME": str(home), "LC_ALL": "C",
                   "ANDROID_USER_HOME": str(home / ".android")}
            delivery = run([sys.executable, "-I", "-B", str(DELIVERY_VERIFIER), str(package),
                            args.reviewed_revision, args.approved_evidence_sha256], env, tmp)
            reported = re.findall(r"^APK SHA-256: ([0-9a-f]{64})$", delivery, re.MULTILINE)
            require(reported == [apk_hash], "package APK digest differs from approved binary")
            apk = Path(tmp) / "candidate.apk"
            snapshot_apk(package, apk, apk_hash)
            verify_signature(run([signer, "verify", "--verbose", "--print-certs",
                                  "-Werr", str(apk)], env, tmp), certificate)
            verify_manifest(run([analyzer, "manifest", "print", str(apk)], env, tmp),
                            permissions)
            verify_native_abis(apk)
            with apk.open("rb") as inspected:
                require(hashlib.file_digest(inspected, "sha256").hexdigest() == apk_hash,
                        "inspection snapshot changed")
        print("PASS: internal APK binary inspection only.")
        print("APK SHA-256:", apk_hash)
        print("Application ID:", PACKAGE)
        print("Required native ABI headers: arm64-v8a, x86_64")
        print("Signing certificate SHA-256:", certificate)
        print("PENDING: same-binary offline emulator acceptance and separate release approval.")
    except (OSError, ValueError, ET.ParseError, subprocess.SubprocessError, zipfile.BadZipFile, RuntimeError) as exc:
        parser.exit(1, "REJECT APK: " + str(exc) + "\n")


if __name__ == "__main__":
    main()
