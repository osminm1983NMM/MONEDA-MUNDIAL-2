#!/usr/bin/env python3
"""Draft: local private handoff of an already independently inspected DEMO APK.
No network, signing, installation, device access, publication or build.
Must run on the authorized private host before temporary build cleanup.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import tempfile

REVISION = "e2829b5ee609e973597358020b13b5e1ec6ba93c"
PACKAGE = "com.monedamundial.app.offlinedemo"
LIMIT = 128 * 1024 * 1024

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("authorization", choices=["MWD_PRIVATE_APK_HANDOFF_AUTHORIZED"])
    p.add_argument("--apk", required=True, type=Path)
    p.add_argument("--sha256", required=True)
    p.add_argument("--signer-sha256", required=True)
    p.add_argument("--revision", required=True, choices=[REVISION])
    p.add_argument("--output-parent", required=True, type=Path)
    p.add_argument("--confirm-private-local-host", required=True, action="store_true")
    a = p.parse_args()
    if os.geteuid() == 0 or os.environ.get("CI") or os.environ.get("GITHUB_ACTIONS"):
        p.exit(2, "BLOCKED: ordinary private local host only\n")
    for digest in (a.sha256, a.signer_sha256):
        if not re.fullmatch("[a-f0-9]{64}", digest):
            p.exit(2, "BLOCKED: SHA-256 required\n")
    parent = a.output_parent
    if not parent.is_absolute() or parent.resolve(strict=True) != parent:
        p.exit(2, "BLOCKED: canonical absolute private directory required\n")
    st = parent.stat()
    if not stat.S_ISDIR(st.st_mode) or st.st_uid != os.geteuid() or st.st_mode & 0o077:
        p.exit(2, "BLOCKED: output directory must be owner-only\n")
    os.umask(0o077)
    fd = os.open(a.apk, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as src:
        info = os.fstat(src.fileno())
        if not stat.S_ISREG(info.st_mode) or not 0 < info.st_size <= LIMIT:
            p.exit(2, "BLOCKED: bounded regular APK required\n")
        data = src.read(LIMIT + 1)
    if len(data) != info.st_size or hashlib.sha256(data).hexdigest() != a.sha256:
        p.exit(2, "BLOCKED: APK length or hash mismatch\n")
    dest = Path(tempfile.mkdtemp(prefix="mwd-integrity-demo-", dir=parent))
    try:
        with (dest / "moneda-mundial-demo.apk").open("xb") as out:
            out.write(data)
        record = {"revision": REVISION, "package_expected": PACKAGE,
                  "apk_sha256": a.sha256, "bytes": len(data),
                  "signer_sha256_reported": a.signer_sha256,
                  "signature_independently_verified_here": False,
                  "runtime_acceptance": False, "real_money_enabled": False}
        with (dest / "handoff.json").open("x", encoding="utf-8") as out:
            json.dump(record, out, indent=2, sort_keys=True)
            out.write("\n")
    except BaseException:
        for name in ("moneda-mundial-demo.apk", "handoff.json"):
            (dest / name).unlink(missing_ok=True)
        dest.rmdir()
        raise
    print("Private local copy:", dest)
    print("Hash matched. Signer/package inspection and runtime acceptance require independent evidence.")

if __name__ == "__main__":
    main()
