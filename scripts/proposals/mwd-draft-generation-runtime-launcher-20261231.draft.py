#!/usr/bin/env python3
"""Inactive draft-generation candidate launcher, no import-time Android action.

A separately reviewed and owner-authorized hosted workflow must pin this
launcher, candidate build proof, and the 53-case suite, verify that the
original 25-case recovery passed using official metadata/logs, and supply a
transient proof binding the exact source gate, fresh audit and inspected APK.
This is not an approved or registered workflow or authorization marker.
"""
import hashlib
import json
import os
import re
import sys
from pathlib import Path
from types import ModuleType

AUTH = "MWD_DRAFT_GENERATION_53_RUNTIME_AUTHORIZED"
ADAPTER = ("mwd-six-pillar-host-runtime-launch-evidence.draft.py",
           "c509964f22ceafd02d8f59125586eb8c7d86ec01")
SUITE = ("mwd-draft-generation-offline-ui-suite-20261231.draft.py",
         "652dcd68302e079465e8ce0fd61fd3e79001ae7f")
PROPOSALS = Path(__file__).resolve().parent
SOURCE = "97ff1913d9e46ee1618490ccd5bf0ae3a99f70a0"
SOURCE_TREE = "56fdc4fa7bf4c1744cd2e2e21679a49d3b8cf6dd"
MANIFEST = ("mwd-draft-generation-source-manifest-20261231.draft.json",
            "e7d38e0d1a797eace241fd1a499182ac304871df")
SOURCE_GATE = ("mwd-draft-generation-source-gate-20261231.draft.cjs",
               "a0ae40d8af4a19350d21399042689b36f2f26c05")
COMPLETED = 0


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def pinned_module(spec, name):
    filename, expected = spec
    path = PROPOSALS / filename
    require(path.is_file() and not path.is_symlink() and path.resolve() == path,
            "Invalid proposal file: " + filename)
    payload = path.read_bytes()
    header = ("blob %d" % len(payload)).encode("ascii") + b"\x00"
    require(hashlib.sha1(header + payload).hexdigest() == expected,
            "Pinned proposal changed: " + filename)
    module = ModuleType(name)
    module.__file__ = str(path)
    exec(compile(payload, str(path), "exec"), module.__dict__)
    return module


def apk_identity(filename, digest):
    raw = Path(filename)
    tmp = Path(os.environ["RUNNER_TEMP"]).resolve(strict=True)
    apk = raw.resolve(strict=True)
    require(raw == apk and apk.is_file() and not raw.is_symlink()
            and apk.name == "internal.apk" and apk.parent.parent == tmp
            and apk.parent.name.startswith("mwd-tracking-build."),
            "APK must be the temporary internal candidate")
    require(re.fullmatch(r"[0-9a-f]{64}", digest) is not None,
            "Expected inspected APK SHA-256 required")
    require(hashlib.sha256(apk.read_bytes()).hexdigest() == digest,
            "APK integrity mismatch")
    return apk


def pinned_bytes(spec):
    name, expected = spec
    path = PROPOSALS / name
    require(path.is_file() and not path.is_symlink() and path.resolve() == path,
            "Invalid pinned source input")
    raw = path.read_bytes()
    require(hashlib.sha1(("blob %d" % len(raw)).encode("ascii") + b"\x00" + raw).hexdigest()
            == expected, "Source input identity mismatch")
    return raw

def strict_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, "Duplicate proof field")
        result[key] = value
    return result

def validate_candidate_proof(filename, digest):
    # A future, separately authorized workflow must produce this proof from
    # official original-25 success metadata and the new protected build.
    # This schema check is an additional guard, not proof of owner authorization
    # or a substitute for independent GitHub run/log verification.
    raw = Path(filename)
    tmp = Path(os.environ["RUNNER_TEMP"]).resolve(strict=True)
    proof = raw.resolve(strict=True)
    require(raw == proof and proof.parent == tmp and proof.name.startswith("mwd-draft-generation-build-proof.")
            and proof.is_file() and not raw.is_symlink()
            and 0 < proof.stat().st_size <= 8192, "Invalid transient candidate proof")
    value = json.loads(proof.read_text(encoding="utf-8"), object_pairs_hook=strict_object)
    expected = {
        "schema": "MWD_DRAFT_GENERATION_BUILD_PROOF_V1",
        "candidateSource": SOURCE,
        "candidateTree": SOURCE_TREE,
        "sourceManifestBlob": MANIFEST[1],
        "sourceGateBlob": SOURCE_GATE[1],
        "sourceGateStatus": "MWD_DRAFT_GENERATION_PINNED_SOURCE_READY",
        "auditFindings": 0,
        "apkInspectionStatus": "TRACKING_APK_STATIC_INSPECTION_OK",
        "apkSha256": digest,
        "runtimeVerified": False,
        "productionReady": False,
    }
    require(isinstance(value, dict) and set(value) == set(expected) | {"original25"},
            "Candidate proof schema mismatch")
    require(all(type(value[k]) is type(v) and value[k] == v for k, v in expected.items()),
            "Candidate build proof mismatch")
    original = value["original25"]
    require(isinstance(original, dict) and set(original) ==
            {"status","originalRun","originalJob","originalHead","originalApkSha256","cases","artifacts"}
            and original["status"] == "MWD_ORIGINAL_25_PROVENANCE_OK"
            and type(original["originalRun"]) is int and original["originalRun"] > 0
            and original["originalRun"] != 52781521888
            and type(original["originalJob"]) is int and original["originalJob"] > 0
            and original["originalJob"] != 163371367931
            and isinstance(original["originalHead"], str)
            and re.fullmatch(r"[0-9a-f]{40}", original["originalHead"])
            and original["originalHead"] != "04dab7e63f7d87f334e630fcf1be876060535dcf"
            and isinstance(original["originalApkSha256"], str)
            and re.fullmatch(r"[0-9a-f]{64}", original["originalApkSha256"])
            and type(original["cases"]) is int and original["cases"] == 25
            and type(original["artifacts"]) is int and original["artifacts"] == 0,
            "Original 25-case success prerequisite not established")
    pinned_bytes(MANIFEST)
    pinned_bytes(SOURCE_GATE)

def run(authorization, filename, digest, proof_filename):
    global COMPLETED
    require(authorization == AUTH, "Separate future UI approval required")
    require(os.environ.get("GITHUB_ACTIONS") == "true"
            and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted"
            and os.getuid() != 0, "Unprivileged disposable hosted runner required")
    serial = os.environ.get("ANDROID_SERIAL", "")
    require(re.fullmatch(r"emulator-\d+", serial) is not None,
            "Physical devices forbidden")
    apk = apk_identity(filename, digest)
    validate_candidate_proof(proof_filename, digest)
    ui = pinned_module(ADAPTER, "mwd_verified_mount_adapter")
    suite = pinned_module(SUITE, "mwd_verified_future_suite")
    require(suite.AUTH == AUTH and suite.TOTAL == 53,
            "Unexpected future case manifest")
    require(ui.PASS == [], "Result ledger is not empty")
    # Prove the containing process, emulator and ADB are already isolated
    # before issuing even the discovery command to ADB.
    ui.verify_host_network()
    ui.SERIAL = serial
    devices = ui.run("adb", "devices")[0].splitlines()[1:]
    require([line.split() for line in devices if line.strip()] == [[serial, "device"]],
            "Exactly one private emulator required")
    require(ui.shell("getprop", "ro.kernel.qemu") == "1", "Not an emulator")
    require(ui.adb("emu", "avd", "name")[0].splitlines()[0] == ui.AVD,
            "Unexpected AVD")
    require(ui.shell("getprop", "sys.boot_completed") == "1"
            and ui.shell("getprop", "ro.build.version.sdk") == "35",
            "Expected booted Android API35 emulator")
    require(not ui.package_is_present(),
            "Candidate already installed")
    ui.verify_disconnected_avd()
    # Preflight all four pinned case sources and exact case count
    # before any APK install. The suite repeats them before UI actions.
    labels = suite.ORIGINAL_LABELS + tuple(
        label for _, _, _, group in suite.GROUPS for label in group)
    require(len(labels) == 53 and len(set(labels)) == 53, "Invalid case ledger")
    for casefile, blob, _, _ in suite.GROUPS:
        suite.read_pinned(casefile, blob)
    ui.verify_host_network()
    requested_install = False
    try:
        ui._guest_home_baseline()
        requested_install = True
        # Exact installer stdout/stderr and installed-base SHA-256 are required.
        # The adapter fails closed before any UI action if identity is not proven.
        ui.install_with_evidence(apk, digest)
        evidence = suite.run_draft_generation_offline_ui_suite(ui, AUTH)
        require(evidence == labels and tuple(ui.PASS) == labels,
                "Incomplete or changed 53-case evidence")
    finally:
        COMPLETED = len(ui.PASS)
        # Keep isolation and cleanup fail-closed even after an install error.
        ui.verify_host_network()
        ui.shell("rm", "-f", ui.UI_XML, check=False)
        if requested_install and ui.package_is_present():
            ui.adb("uninstall", ui.PACKAGE, timeout=60)
        require(not ui.package_is_present(),
                "Temporary package cleanup failed")
        ui.verify_host_network()
    print("MWD_DRAFT_GENERATION_HOST_RUNTIME_ACCEPTANCE_OK: 53/53 synthetic checks; temporary package removed", flush=True)


if __name__ == "__main__":
    try:
        require(len(sys.argv) == 5, "Separate approval, reviewed APK, exact SHA-256 and candidate proof required")
        run(*sys.argv[1:])
    except Exception as exc:
        print(f"MWD_DRAFT_GENERATION_HOST_RUNTIME_NOT_ACCEPTED: {COMPLETED}/53 completed; {type(exc).__name__}", file=sys.stderr)
        sys.exit(1)
