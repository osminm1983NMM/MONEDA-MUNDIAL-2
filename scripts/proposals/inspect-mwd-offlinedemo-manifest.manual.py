#!/usr/bin/env python3
"""Manual review of decoded Android manifest for the independent financial DEMO.
Does not establish APK provenance, signature, ABI, network isolation or runtime.
Use only on XML extracted from the exact independently reviewed APK.
"""
import argparse
import hashlib
import os
import re
import stat
import xml.etree.ElementTree as ET
from pathlib import Path

NS = "{http://schemas.android.com/apk/res/android}"
PACKAGE = "com.monedamundial.app.offlinedemo"
BLOCKED = {"android.permission." + suffix for suffix in (
    "INTERNET", "ACCESS_NETWORK_STATE", "SYSTEM_ALERT_WINDOW",
    "READ_EXTERNAL_STORAGE", "WRITE_EXTERNAL_STORAGE", "RECORD_AUDIO",
    "CAMERA", "READ_CONTACTS", "ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION",
    "USE_BIOMETRIC", "USE_FINGERPRINT",
)}
LIMIT = 2 * 1024 * 1024

def require(ok, reason):
    if not ok:
        raise ValueError(reason)

def inspect_manifest(data, allowed):
    require(isinstance(data, bytes) and 0 < len(data) <= LIMIT, "invalid XML size")
    xml = data.decode("utf-8")
    require(not re.search(r"<!\s*(DOCTYPE|ENTITY)", xml, re.I), "XML declarations prohibited")
    root = ET.fromstring(xml)
    require(root.tag == "manifest" and root.get("package") == PACKAGE, "wrong independent package")
    require(root.get(NS+"versionName") == "2.0.0", "wrong version")
    require(not root.get("split") and not root.get(NS+"split"), "standalone APK required")
    apps = root.findall("application")
    require(len(apps) == 1, "one application required")
    app = apps[0]
    require(app.get(NS+"allowBackup") == "false", "backup not disabled")
    require(app.get(NS+"debuggable", "false") == "false", "debuggable application")
    require(app.get(NS+"testOnly", "false") == "false", "test-only application")
    actual = set()
    for child in root:
        if child.tag.startswith("uses-permission"):
            require(child.tag in {"uses-permission", "uses-permission-sdk-23",
                                  "uses-permission-sdk-m"}, "unknown permission element")
            name = child.get(NS+"name", "")
            require(re.fullmatch(r"[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+", name), "invalid permission")
            actual.add(name)
    require(not (actual & BLOCKED), "blocked permission present")
    require(not (allowed & BLOCKED), "invalid approved permission allowlist")
    require(actual == allowed, "permission allowlist mismatch")
    return sorted(actual)

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("authorization", choices=["MWD_OFFLINE_MANIFEST_REVIEW_AUTHORIZED"])
    p.add_argument("manifest", type=Path)
    p.add_argument("expected_xml_sha256")
    p.add_argument("--allow-permission", action="append", default=[])
    a = p.parse_args()
    try:
        require(re.fullmatch(r"[0-9a-f]{64}", a.expected_xml_sha256), "invalid expected XML digest")
        allowed = set(a.allow_permission)
        require(len(allowed) == len(a.allow_permission), "duplicate permission allowlist entry")
        fd = os.open(a.manifest, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd, "rb") as f:
            before = os.fstat(f.fileno())
            require(stat.S_ISREG(before.st_mode) and 0 < before.st_size <= LIMIT, "invalid capture")
            data = f.read(LIMIT+1)
        require(len(data) == before.st_size, "capture size mismatch")
        require(hashlib.sha256(data).hexdigest() == a.expected_xml_sha256, "XML digest mismatch")
        actual = inspect_manifest(data, allowed)
        print("PASS: decoded independent DEMO manifest only.")
        print("Package:", PACKAGE)
        print("Permissions:", ", ".join(actual) or "(none)")
        print("PENDING: trusted APK binding, signature, native ABI and emulator acceptance.")
    except (OSError, ValueError, ET.ParseError) as e:
        p.exit(1, "REJECT MANIFEST: "+str(e)+"\n")

if __name__ == "__main__":
    main()
