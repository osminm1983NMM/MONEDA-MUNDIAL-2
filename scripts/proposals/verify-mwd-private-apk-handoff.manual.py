#!/usr/bin/env python3
"""Draft; not executed. Verify a private retained APK without installing it.
Requires a separately reviewed build record and locally trusted Android SDK.
No network, publication, signing, device access, or financial operations.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import stat
import subprocess
import tempfile
import xml.etree.ElementTree as ET

REVISION = "e2829b5ee609e973597358020b13b5e1ec6ba93c"
PACKAGE = "com.monedamundial.app.offlinedemo"
LIMIT = 128 * 1024 * 1024
POLICY = {"android.permission.VIBRATE", PACKAGE + ".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"}
def require(ok, msg):
    if not ok:
        raise ValueError(msg)
def read_bounded(path, limit):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as f:
        info = os.fstat(f.fileno())
        require(stat.S_ISREG(info.st_mode) and 0 < info.st_size <= limit, "invalid file")
        data = f.read(limit + 1)
        require(len(data) == info.st_size, "size mismatch")
        return data
def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("authorization", choices=["MWD_PRIVATE_APK_VERIFY_AUTHORIZED"])
    p.add_argument("--apk", type=Path, required=True)
    p.add_argument("--sha256", required=True)
    p.add_argument("--signer-sha256", required=True)
    p.add_argument("--apksigner", type=Path, required=True)
    p.add_argument("--apkanalyzer", type=Path, required=True)
    a = p.parse_args()
    require(os.geteuid() != 0 and not os.environ.get("CI") and not os.environ.get("GITHUB_ACTIONS"), "private non-root host required")
    for digest in (a.sha256, a.signer_sha256):
        require(re.fullmatch("[a-f0-9]{64}", digest), "invalid digest")
    for path, name in ((a.apksigner, "apksigner"), (a.apkanalyzer, "apkanalyzer")):
        require(path.is_absolute() and path.name == name and path.is_file() and os.access(path, os.X_OK), "trusted local SDK tool required")
    data = read_bounded(a.apk, LIMIT)
    require(hashlib.sha256(data).hexdigest() == a.sha256, "APK hash mismatch")
    inspector = runpy.run_path(str(Path(__file__).with_name("inspect-mwd-offlinedemo-manifest.manual.py")))
    require(inspector["PACKAGE"] == PACKAGE, "manifest inspector mismatch")
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="mwd-private-apk-verify-") as folder:
        snapshot = Path(folder) / "review.apk"
        snapshot.write_bytes(data)
        snapshot.chmod(0o400)
        env = {"PATH": os.defpath, "HOME": folder, "LC_ALL": "C"}
        if os.environ.get("JAVA_HOME"):
            env["JAVA_HOME"] = os.environ["JAVA_HOME"]
        def run(*cmd):
            r = subprocess.run([str(x) for x in cmd], cwd=folder, env=env, stdin=subprocess.DEVNULL, capture_output=True, timeout=120)
            require(r.returncode == 0 and len(r.stdout) <= 2 * 1024 * 1024, "SDK verification failed")
            return r.stdout
        sig = run(a.apksigner, "verify", "--verbose", "--print-certs", snapshot).decode("utf-8")
        lines = sig.splitlines()
        require("Verifies" in lines and "Number of signers: 1" in lines, "signature validation failed")
        require(any(re.fullmatch(r"Verified using v[23] scheme .*: true", line) for line in lines), "v2/v3 signature required")
        found = re.findall(r"^Signer #1 certificate SHA-256 digest: ([a-f0-9]{64})$", sig, re.M)
        require(found == [a.signer_sha256], "signer digest mismatch")
        xml = run(a.apkanalyzer, "manifest", "print", snapshot)
        require(not re.search(rb"<!\s*(DOCTYPE|ENTITY)", xml, re.I), "XML declaration prohibited")
        root = ET.fromstring(xml)
        ns = inspector["NS"]
        actual = {e.get(ns + "name", "") for e in root if e.tag.startswith("uses-permission")}
        require(actual <= POLICY, "unexpected permission")
        permissions = inspector["inspect_manifest"](xml, actual)
        require(hashlib.sha256(read_bounded(snapshot, LIMIT)).hexdigest() == a.sha256, "snapshot changed")
        print(json.dumps({"expected_source_revision": REVISION, "apk_sha256": a.sha256,
                          "signer_sha256": a.signer_sha256, "signature_verified": True,
                          "manifest_verified": True, "package": PACKAGE, "permissions": permissions,
                          "manifest_sha256": hashlib.sha256(xml).hexdigest(),
                          "runtime_acceptance": False, "source_provenance_independently_verified": False}, sort_keys=True))
if __name__ == "__main__":
    main()
