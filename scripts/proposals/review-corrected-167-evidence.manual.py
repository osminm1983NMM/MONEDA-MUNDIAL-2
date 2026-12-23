#!/usr/bin/env python3
"""Offline, read-only review of corrected ReconcileLAB 167 evidence.
Compare the ZIP digest against independently retrieved GitHub artifact metadata.
This is a review helper, not authorization, provenance attestation or APK approval.
"""
import argparse
import hashlib
import json
import re
import stat
import zipfile
from pathlib import Path, PurePosixPath

REV = "f11b746f67d5b3b33273df59f6752bf381b10ab6"
P = "preflight/"
I = P + "preflight-151/integrated/"
MANIFESTS = {
    "RUN-SHA256SUMS": "node-image.txt postgres-image.txt node-repo-digests.txt postgres-repo-digests.txt runner.log revision.txt preflight/SHA256SUMS",
    P + "SHA256SUMS": "scope.txt build-gate/SHA256SUMS preflight-151/SHA256SUMS result.txt",
    P + "build-gate/SHA256SUMS": "scope.txt python-version.txt regressions.log result.txt",
    P + "preflight-151/SHA256SUMS": "scope.txt additional/SHA256SUMS integrated/SHA256SUMS result.txt",
    P + "preflight-151/additional/SHA256SUMS": "scope.txt python-version.txt regressions.log result.txt",
    I + "SHA256SUMS": "scope.txt android/SHA256SUMS financial/SHA256SUMS result.txt",
    I + "android/SHA256SUMS": "scope.txt python-version.txt evidence-parser.log package-parser.log offline-ui-parser.log abi-parser.log result.txt",
    I + "financial/SHA256SUMS": "scope.txt javascript.log accounting.log result.txt",
}

def require(ok, reason):
    if not ok:
        raise ValueError(reason)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def review(path, expected):
    require(re.fullmatch(r"[0-9a-f]{64}", expected), "invalid external digest")
    require(path.is_file() and not path.is_symlink(), "regular ZIP required")
    with path.open("rb") as stream:
        raw = stream.read(64 * 1024 * 1024 + 1)
    require(len(raw) <= 64 * 1024 * 1024, "ZIP too large")
    require(digest(raw) == expected, "ZIP digest mismatch")
    import io
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        entries = archive.infolist()
        names = [entry.filename for entry in entries]
        inventory = set(MANIFESTS)
        for manifest, children in MANIFESTS.items():
            inventory.update(str(PurePosixPath(manifest).parent / c) for c in children.split())
        require(len(entries) == len(inventory) and set(names) == inventory, "wrong inventory or duplicate entry")
        require(sum(entry.file_size for entry in entries) <= 64 * 1024 * 1024, "uncompressed size limit")
        files = {}
        for entry in entries:
            mode = entry.external_attr >> 16
            require(not entry.is_dir() and not stat.S_ISLNK(mode) and (stat.S_IFMT(mode) in (0, stat.S_IFREG)), "nonregular member")
            files[entry.filename] = archive.read(entry)
    for manifest, children in MANIFESTS.items():
        root = PurePosixPath(manifest).parent
        expected_lines = [digest(files[str(root / child)]) + "  " + child for child in children.split()]
        require(files[manifest] == ("\n".join(expected_lines) + "\n").encode("ascii"), "manifest mismatch: " + manifest)

    def lines(name):
        return files[name].decode("utf-8").splitlines()

    node, pg = lines("node-image.txt"), lines("postgres-image.txt")
    for value in (node, pg):
        require(len(value) == 1 and re.fullmatch(r"sha256:[0-9a-f]{64}", value[0]), "invalid image identity")
    require(node != pg, "duplicate image identity")
    base = ["checkout=" + REV, "node_image=" + node[0], "postgres_image=" + pg[0]]
    require(lines("revision.txt") == [REV], "wrong revision")
    require(lines(P + "scope.txt") == base + ["scope=167_synthetic_checks_and_accounting_rehearsal_only"], "wrong 167 scope")
    require(lines(P + "preflight-151/scope.txt") == base + ["scope=151_synthetic_checks_and_accounting_rehearsal_only"], "wrong 151 scope")
    require(lines(I + "scope.txt") == base + ["scope=synthetic_only"], "wrong integrated scope")
    require(lines(I + "android/scope.txt") == [base[0], "scope=synthetic_android_parsers_only"], "wrong Android scope")
    require(lines(I + "financial/scope.txt") == [base[0], "javascript_source=79e82a34b0b1a446bf05af1e57e39f2933674f4a", *base[1:]], "wrong financial scope")
    require(lines(P + "build-gate/scope.txt") == [
        base[0], "scope=16_synthetic_151_gate_regressions_only",
        "suite_blob=d707cac2707643f58013b346b7f30ebbeae4e808",
        "builder_blob=5027e1b4c02c7071ef3d716098031613c7879fd2",
        "legacy_blob=f1cc3615421115764898f9db8b284a6e8aa8e1c5",
    ], "wrong build gate scope")
    require(lines(P + "preflight-151/additional/scope.txt") == [
        base[0], "scope=14_synthetic_full_evidence_gate_regressions_only",
        "builder_blob=f1cc3615421115764898f9db8b284a6e8aa8e1c5",
        "test_blob=af68cfa654b80c092dbf47cd6593e592fc5447d3",
    ], "wrong additional gate scope")
    for name, result in (
        (P + "build-gate/result.txt", "PASS: 16 synthetic build-gate regressions only. No APK build or connected acceptance."),
        (P + "preflight-151/result.txt", "PASS: 151 synthetic checks (137 integrated plus 14 additional) and isolated accounting rehearsal only. No HTTPS revalidation, APK build, emulator, hosted service or real-money acceptance."),
        (P + "preflight-151/additional/result.txt", "PASS: 14 additional synthetic evidence-gate regressions only. No build, emulator, hosted service or real-money acceptance."),
        (I + "result.txt", "PASS: combined synthetic preflight only (64 Python methods, 73 JavaScript tests and isolated accounting rehearsal). No APK, connected server or real-money acceptance."),
        (I + "android/result.txt", "PASS: 64 synthetic parser regression methods only. No APK, build, emulator, financial service or hosted validation."),
        (I + "financial/result.txt", "PASS: combined synthetic gate only. Hosted functionality, APK build and emulator acceptance remain unverified."),
    ):
        require(lines(name) == [result], "unexpected subgroup result: " + name)
    require(lines(P + "result.txt") == ["PASS: 167 synthetic checks (151 preflight plus 16 build-gate regressions) and isolated accounting rehearsal only. No HTTPS revalidation, APK build, emulator, hosted service or real-money acceptance."], "wrong 167 result")
    for name, count in (
        (P + "build-gate/regressions.log", 16),
        (P + "preflight-151/additional/regressions.log", 14),
        (I + "android/evidence-parser.log", 18),
        (I + "android/package-parser.log", 23),
        (I + "android/offline-ui-parser.log", 12),
        (I + "android/abi-parser.log", 11),
    ):
        log = lines(name)
        summaries = [line for line in log if re.match(r"^Ran [0-9]+ tests? in ", line)]
        require(len(summaries) == 1 and re.fullmatch(rf"Ran {count} tests in [0-9]+(?:\.[0-9]+)?s", summaries[0]) and log[-1:] == ["OK"] and log.count("OK") == 1, "unexpected regression result: " + name)
    js = lines(I + "financial/javascript.log")
    for label, count in (("tests",73),("pass",73),("fail",0),("skipped",0),("cancelled",0),("todo",0)):
        require([line for line in js if re.match(r"^\s*#\s*" + label + r"\b", line)] == [f"# {label} {count}"], "wrong JS counter: " + label)
    require("Rehearsal: baseline, mismatch rejection, restoration and transfer replay completed. No real server or RPC tested." in lines(I + "financial/accounting.log"), "missing synthetic accounting result")
    return {
        "status": "STRUCTURAL_REVIEW_ONLY",
        "revision": REV,
        "zip_sha256": expected,
        "manifest_167_sha256": digest(files[P + "SHA256SUMS"]),
        "manifest_151_sha256": digest(files[P + "preflight-151/SHA256SUMS"]),
        "archive_entries": len(files),
        "manifest_count": len(MANIFESTS),
        "recorded_checks": 167,
        "note": "Independently confirm workflow success, artifact ID, expiry and provenance. No build or distribution authorization."
    }

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("zip", type=Path)
    parser.add_argument("github_reported_sha256")
    args = parser.parse_args()
    try:
        print(json.dumps(review(args.zip, args.github_reported_sha256), indent=2))
    except (ValueError, OSError, RuntimeError, zipfile.BadZipFile) as exc:
        parser.exit(1, f"REJECT: {exc}\n")
