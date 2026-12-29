#!/usr/bin/env python3
"""Offline owner-side preflight for an independently authorized DEMO APK.

Verifies a received APK against independently supplied byte and signer digests.
Does not download, upload, sign, install, use ADB, change a device, or assert
runtime acceptance. The local Android SDK must already be installed.
"""
import argparse
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile

INSPECTOR_BLOB = "27a69e566587823394db187efeb199278325fe3d"
PACKAGE = "com.monedamundial.app.reconcilelab"
MAX_APK_BYTES = 500 * 1024 * 1024


def require(condition, message):
    if not condition:
        raise ValueError(message)


def expected_digest(value):
    if not re.fullmatch(r"[0-9a-fA-F]{64}", value):
        raise argparse.ArgumentTypeError("expected exactly 64 hexadecimal characters")
    return value.lower()


def blob(payload):
    return hashlib.sha1(("blob %d\0" % len(payload)).encode("ascii") + payload).hexdigest()


def digest(path):
    h = hashlib.sha256()
    size = 0
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            size += len(block)
            require(size <= MAX_APK_BYTES, "APK exceeds verification size limit")
            h.update(block)
    require(size > 0, "empty APK")
    return h.hexdigest()


def trusted_sdk_tool(root, relative):
    tool = (root / relative).resolve(strict=True)
    require(root in tool.parents and tool.is_file() and os.access(tool, os.X_OK),
            "expected executable inside the specified local Android SDK")
    return tool


def invoke(args, timeout=180):
    result = subprocess.run([str(x) for x in args], capture_output=True,
                            timeout=timeout, check=False)
    require(result.returncode == 0, "local verification command failed")
    require(len(result.stdout) <= 2 * 1024 * 1024, "unexpected verifier output size")
    return result.stdout


def verify_signature(apksigner, apk, signer):
    output = invoke([apksigner, "verify", "--verbose", "--print-certs", apk]).decode("utf-8")
    lines = [line.strip() for line in output.splitlines()]
    require(lines.count("Verifies") == 1, "APK signature not verified")
    require(lines.count("Number of signers: 1") == 1, "expected exactly one APK signer")
    for scheme in ("v2", "v3"):
        matches = [line for line in lines
                   if re.fullmatch(r"Verified using " + scheme + r" scheme .*: true", line)]
        require(len(matches) == 1, "required APK signature scheme not verified")
    certs = [m.group(1).lower() for line in lines
             if (m := re.fullmatch(r"Signer #1 certificate SHA-256 digest: ([0-9a-fA-F]{64})", line))]
    require(certs == [signer], "signing certificate SHA-256 mismatch")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("apk", type=pathlib.Path, help="already received, authorized DEMO APK")
    ap.add_argument("--expected-sha256", type=expected_digest, required=True,
                    help="expected APK bytes digest from independent verified delivery evidence")
    ap.add_argument("--expected-cert-sha256", type=expected_digest, required=True,
                    help="expected signer certificate digest from independent evidence")
    ap.add_argument("--sdk-root", type=pathlib.Path, required=True)
    ap.add_argument("--build-tools-version", required=True,
                    help="installed Android build-tools version, e.g. 35.0.0")
    args = ap.parse_args()
    require(re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", args.build_tools_version) is not None,
            "invalid build-tools version")
    require(not args.apk.is_symlink() and args.apk.is_file() and args.apk.suffix.lower() == ".apk",
            "expected normal APK file, not a link")
    require(0 < args.apk.stat().st_size <= MAX_APK_BYTES, "invalid APK size")
    apk = args.apk.resolve(strict=True)
    root = args.sdk_root.resolve(strict=True)
    require(root.is_dir(), "local Android SDK directory missing")
    apksigner = trusted_sdk_tool(root, pathlib.Path("build-tools") /
                                args.build_tools_version / "apksigner")
    analyzer = trusted_sdk_tool(root, pathlib.Path("cmdline-tools/latest/bin/apkanalyzer"))
    inspector = pathlib.Path(__file__).resolve().parent / "inspect-mwd-tracking-apk.manual.py"
    require(inspector.is_file() and not inspector.is_symlink(), "pinned inspector missing")
    payload = inspector.read_bytes()
    require(blob(payload) == INSPECTOR_BLOB, "pinned manifest inspector changed")
    require(digest(apk) == args.expected_sha256, "APK SHA-256 mismatch")

    # All external tooling runs against a temporary copy, never the received
    # file. Temporary directory permissions and exact rechecks prevent stale
    # manifest evidence or a changed file from being reported as verified.
    with tempfile.TemporaryDirectory(prefix="mwd-owner-apk-check-") as name:
        temp = pathlib.Path(name)
        local = temp / "verified-input.apk"
        with apk.open("rb") as inp, local.open("xb") as out:
            count = 0
            while data := inp.read(1024 * 1024):
                count += len(data)
                require(count <= MAX_APK_BYTES, "APK changed or exceeds size limit")
                out.write(data)
        require(digest(local) == args.expected_sha256, "copied APK SHA-256 mismatch")
        verify_signature(apksigner, local, args.expected_cert_sha256)
        manifest = temp / "manifest.xml"
        manifest.write_bytes(invoke([analyzer, "manifest", "print", local]))
        pinned = temp / "inspect.py"
        pinned.write_bytes(payload)
        proof = json.loads(invoke([sys.executable, "-I", "-B", pinned,
                                  "MWD_TRACKING_APK_INSPECTION_AUTHORIZED",
                                  manifest, local]).decode("utf-8"))
        require(proof.get("status") == "TRACKING_APK_STATIC_INSPECTION_OK"
                and proof.get("package") == PACKAGE
                and proof.get("version") == "2.0.0"
                and proof.get("archiveVerified") is True
                and proof.get("bundledJsPresent") is True
                and proof.get("runtimeVerified") is False
                and proof.get("installed") is False,
                "offline static manifest and archive proof missing")
        require(digest(local) == args.expected_sha256 and digest(apk) == args.expected_sha256,
                "APK changed during verification")
        print(json.dumps({
            "status": "MWD_OWNER_APK_STATIC_VERIFIED_NOT_INSTALLED",
            "apkSha256": args.expected_sha256,
            "signerCertificateSha256": args.expected_cert_sha256,
            "package": PACKAGE, "version": "2.0.0",
            "permissions": proof["permissions"], "abis": proof["abis"],
            "archiveVerified": True, "signatureVerified": True,
            "runtimeVerified": False, "installed": False,
            "distributionAuthorized": False,
        }, sort_keys=True))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, subprocess.TimeoutExpired, UnicodeError, KeyError):
        print("MWD_OWNER_APK_REJECTED: verification incomplete; do not install", file=sys.stderr)
        sys.exit(1)
