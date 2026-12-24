#!/usr/bin/env python3
"""Draft read-only comparison of existing license records against Google SDK metadata.
No SDK manager invocation, package downloads, license creation or acceptance.
A matching record is technical evidence, not proof of legal entitlement or user assent.
"""
import hashlib
import json
import os
import re
import stat
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

SOURCES = {
    "https://dl.google.com/android/repository/repository2-1.xml":
        ("emulator", "platform-tools"),
    "https://dl.google.com/android/repository/sys-img/android/sys-img2-1.xml":
        ("system-images;android-34;default;x86_64",),
}
LIMIT = 16 * 1024 * 1024

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def require(condition):
    if not condition:
        raise ValueError("missing, ambiguous or invalid SDK metadata")

def tag(node):
    return node.tag.rsplit("}", 1)[-1]

def children(node, name):
    return [n for n in node if tag(n) == name]

def read_record(root, name):
    require(re.fullmatch(r"[a-zA-Z0-9_-]{1,120}", name))
    path = root / name
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd, "rb") as stream:
            s = os.fstat(stream.fileno())
            require(stat.S_ISREG(s.st_mode) and 0 < s.st_size <= 65536)
            data = stream.read(65537)
        require(len(data) == s.st_size)
        return set(data.decode("utf-8").splitlines())
    except FileNotFoundError:
        return set()

def inspect(source, packages, licenses):
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    with opener.open(source, timeout=30) as response:
        require(response.status == 200 and response.geturl() == source)
        data = response.read(LIMIT + 1)
    require(0 < len(data) <= LIMIT)
    require(not re.search(br"<!\s*(DOCTYPE|ENTITY)", data, re.I))
    root = ET.fromstring(data)
    definitions = {}
    for node in children(root, "license"):
        name = node.get("id")
        require(name and name not in definitions and len(node) == 0 and node.text)
        definitions[name] = hashlib.sha1(node.text.encode("utf-8")).hexdigest()
    results = {}
    for package in packages:
        candidates = []
        for p in children(root, "remotePackage"):
            if p.get("path") != package:
                continue
            channels = children(p, "channelRef")
            require(len(channels) <= 1)
            if channels and channels[0].get("ref") != "channel-0":
                continue
            refs = children(p, "uses-license")
            require(len(refs) == 1 and refs[0].get("ref") in definitions)
            name = refs[0].get("ref")
            candidates.append(definitions[name] in read_record(licenses, name))
        require(candidates)
        results[package] = all(candidates)
    return results

def main():
    require(os.geteuid() != 0)
    sdk = Path(os.environ["ANDROID_HOME"]).resolve(strict=True)
    licenses = sdk / "licenses"
    require(licenses.is_dir() and not licenses.is_symlink())
    results = {}
    for source, packages in SOURCES.items():
        results.update(inspect(source, packages, licenses))
    print(json.dumps({"status":"METADATA_COMPARISON_COMPLETE",
        "existing_record_matches":results,"all_matching":all(results.values()),
        "package_downloads":False,"license_acceptance":False,
        "legal_entitlement_verified":False}, sort_keys=True))
    if not all(results.values()):
        raise SystemExit(1)

if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, ET.ParseError):
        raise SystemExit("BLOCKED: read-only metadata comparison could not establish matching records")
