#!/usr/bin/env python3
"""Offline evidence preflight only. Does not approve, build, sign or install an APK.
Provide run IDs, source SHAs and ZIP SHA-256 from separately reviewed GitHub
Actions records (successful jobs on the expected isolated branch).
"""
import argparse
import hashlib
import json
import re
import runpy
import zipfile
from pathlib import Path

def require(condition, message):
    if not condition:
        raise SystemExit("BLOCKED: " + message)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def hex_value(value, length):
    return bool(re.fullmatch("[0-9a-f]{" + str(length) + "}", value))

def load(path, expected_hash):
    require(hex_value(expected_hash, 64), "invalid expected ZIP hash")
    require(path.is_file() and not path.is_symlink(), "invalid evidence archive")
    require(path.stat().st_size <= 30_000_000, "archive exceeds size limit")
    import io
    data = path.read_bytes()
    require(digest(data) == expected_hash, "archive SHA-256 mismatch")
    result = {}
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        for entry in archive.infolist():
            if entry.is_dir():
                continue
            require(entry.filename == Path(entry.filename).name, "unexpected archive path")
            require(entry.filename not in result, "duplicate archive member")
            require(entry.file_size <= 10_000_000, "oversized member")
            result[entry.filename] = archive.read(entry)
            require(sum(map(len, result.values())) <= 50_000_000, "expanded archive too large")
    return result

def get(files, name):
    require(name in files, "missing " + name)
    return files[name]

def string(files, name):
    return get(files, name).decode("utf-8", errors="strict").strip()

def provenance(files, source, run, blob):
    require(hex_value(source, 40), "invalid source SHA")
    require(re.fullmatch("[0-9]+", run) is not None, "invalid run ID")
    require(string(files, "provenance.txt").splitlines() ==
            ["source=" + source, "script_blob=" + blob, "run=" + run],
            "provenance mismatch")

def check_dependencies(files):
    require(string(files, "status.txt") ==
            "EXPERIMENT PASS: audit and basic compatibility only; full source/native build and APK validation still required",
            "dependency experiment did not pass")
    require(digest(get(files, "package-lock.json")) ==
            string(files, "dependency-lock.sha256"), "lock hash mismatch")
    package = json.loads(get(files, "package.json"))
    lock = json.loads(get(files, "package-lock.json"))
    report = json.loads(get(files, "audit.json"))
    require(not report.get("error") and report.get("vulnerabilities") == {} and
            report.get("metadata", {}).get("vulnerabilities", {}).get("total") == 0,
            "audit was not clear")
    require(package["dependencies"]["expo"] == "58.1.4", "unexpected Expo version")
    require(package["overrides"] == {
        "cross-spawn": "7.1.1",
        "@expo/fingerprint": {"minimatch": "11.0.10"},
        "simple-plist": {"plist": "5.0.1"},
    }, "unexpected overrides")
    packages = lock["packages"]
    require(packages[""]["dependencies"] == package["dependencies"], "lock root mismatch")
    plist = [p for n, p in packages.items()
             if n == "node_modules/plist" or n.endswith("/node_modules/plist")]
    require(plist and all(p["version"] == "5.0.1" for p in plist), "unpatched plist")
    require(all(p.get("integrity") and p.get("resolved", "").startswith("https://registry.npmjs.org/")
                for n, p in packages.items() if n), "unreviewed package origin")
    get(files, "installed-tree.json")
    get(files, "expo-compatibility.txt")
    return digest(get(files, "package-lock.json"))

def check_signer(files):
    parser = Path(__file__).with_name('verify-reconcilelab-signer-output-v2.py')
    blob = parser.read_bytes()
    git_hash = hashlib.sha1(('blob '+str(len(blob))+'\0').encode()+blob).hexdigest()
    require(git_hash == 'f63d329545cb75d9b1c713eb00868e8597bb5014', 'unexpected signer parser')
    matches = runpy.run_path(str(parser))['signer_matches']
    require(string(files, "status.txt") ==
            "SYNTHETIC SIGNER DIAGNOSTIC PASS: candidate APK still not validated",
            "signer diagnostic did not pass")
    first = string(files, "expected-cert.sha256")
    second = string(files, "expected-resigned-cert.sha256")
    require(hex_value(first, 64) and hex_value(second, 64) and first != second,
            "invalid distinct fixture fingerprints")
    for name, expected in [("first-signature.txt", first), ("resigned-signature.txt", second)]:
        require(matches(string(files, name), expected), "signer mismatch: " + name)
    for name in ("apksigner-version.txt", "java-version.txt", "build-tools-version.txt"):
        require(bool(string(files, name)), "missing tool metadata: " + name)

def main():
    p = argparse.ArgumentParser(description=__doc__)
    for name in ("dependency", "signer"):
        p.add_argument("--" + name + "-zip", type=Path, required=True)
        for field in ("sha256", "source", "run"):
            p.add_argument("--" + name + "-" + field, required=True)
    a = p.parse_args()
    require(a.dependency_run != a.signer_run, "expected two independent runs")
    dep = load(a.dependency_zip, a.dependency_sha256)
    sig = load(a.signer_zip, a.signer_sha256)
    provenance(dep, a.dependency_source, a.dependency_run, "c3c819f55fae3d2169abbc1ef5a4a94a9e6c94ce")
    provenance(sig, a.signer_source, a.signer_run, "d51d175b6a3a4e3e083a33fc7d6c8829e422a8c5")
    lock_hash = check_dependencies(dep)
    check_signer(sig)
    print(json.dumps({"status": "EVIDENCE_PREFLIGHT_ONLY_NOT_APK_APPROVED",
                      "dependency_run": a.dependency_run, "signer_run": a.signer_run,
                      "dependency_lock_sha256": lock_hash,
                      "remaining": ["independent review of GitHub jobs and logs",
                                    "fresh audit and full candidate tests",
                                    "authorized build, signature, emulator and physical acceptance"]}, indent=2))

if __name__ == "__main__":
    main()
