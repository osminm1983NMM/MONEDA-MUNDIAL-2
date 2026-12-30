#!/usr/bin/env python3
"""Offline provenance gate for the original 25-case prerequisite.
No networking, build, ADB, or runtime actions. Consume official metadata and
timestamped job logs retrieved by a separately approved hosted workflow.
Never grants approval, accepts a partial ledger, or prints raw logs.
"""
import json
from pathlib import Path
import re
import sys

REPOSITORY = "osminm1983NMM/MONEDA-MUNDIAL-2"
BRANCH = "draft/original-25-audited-lock-recovery-20261230"
WORKFLOW = ".github/workflows/mwd-original-25-audited-runtime-20261230.yml"
PACKAGE = "com.monedamundial.app.reconcilelab"
EXPECTED = (
    "Offline launch and synthetic-only banner",
    "Default exact USD/HNL quote",
    "Stable amount and control IDs with enforced disabled behavior",
    "Quoted scenario has zero modeled financial records and clear evidence boundary",
    "Invalid amount blocks calculation and progression",
    "Custom decimal quote and unapplied amount guard",
    "Simulated confirmation is not funding",
    "Receipt creation and duplicate prevention",
    "Simulated delivery and receipt update",
    "Paid scenario keeps USD funding and HNL payout separate",
    "Terminal simulated refund and receipt filter",
    "Refund zeroes USD net without claiming HNL recovery",
    "Cancellation before confirmation on a separate synthetic order",
    "Cancellation after confirmation without modeled funding",
    "Expiry on a separate synthetic order",
    "Unique synthetic receipt deletion leaves other receipts intact",
    "Independent digital-asset boundaries",
    "Pay displays fictional draft with no verified recipient or payment",
    "Nexus shows conserved synthetic request allocation and no real consent or funds",
    "Intelligence shows illustrative goal and monthly calculation without automatic action",
    "Pay English preview preserves amount and no-payment guard",
    "Nexus English preview preserves separate USD amounts and consent boundary",
    "Intelligence English preview preserves fictional assumptions and action guard",
    "Language switch preserves fictional quote and stable IDs",
    "Force-stop and relaunch reset session-only data",
)
STAMP = re.compile(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z (.*)")
CASE = re.compile(r"PASS (\d\d): (.+)")

def require(ok, message):
    if not ok:
        raise ValueError(message)

def read(path, limit):
    p = Path(path)
    require(p.is_file() and not p.is_symlink(), "Expected a regular evidence file")
    require(0 < p.stat().st_size <= limit, "Invalid evidence size")
    return p.read_text(encoding="utf-8", errors="replace")

def obj(path):
    v = json.loads(read(path, 2_000_000))
    require(isinstance(v, dict), "Invalid metadata object")
    return v

def exact_line(lines, marker):
    indexes = [i for i, line in enumerate(lines) if line == marker]
    require(len(indexes) == 1, "Missing or duplicate required milestone")
    return indexes[0]

def records(lines, prefix):
    out = []
    for i, line in enumerate(lines):
        if line.startswith(prefix + " "):
            v = json.loads(line[len(prefix)+1:])
            require(isinstance(v, dict), "Malformed structured milestone")
            out.append((i, v))
    return out

def review(run, jobs, artifacts, lines, run_id, job_id, sha):
    require(run.get("id") == run_id and run.get("head_sha") == sha and
            run.get("head_branch") == BRANCH and run.get("path") == WORKFLOW and
            run.get("event") == "push" and run.get("run_attempt") == 1 and
            run.get("status") == "completed" and run.get("conclusion") == "success" and
            run.get("repository", {}).get("full_name") == REPOSITORY and
            run.get("head_repository", {}).get("full_name") == REPOSITORY,
            "Original recovery run identity or conclusion not proven")
    require(jobs.get("total_count") == 1 and len(jobs.get("jobs", [])) == 1,
            "Expected one original recovery job")
    job = jobs["jobs"][0]
    require(job.get("id") == job_id and job.get("run_id") == run_id and
            job.get("head_sha") == sha and job.get("name") == "runtime" and
            job.get("head_branch") == BRANCH and job.get("run_attempt") == 1 and
            job.get("status") == "completed" and job.get("conclusion") == "success",
            "Original recovery job identity or conclusion not proven")
    for name in ("Verify new explicit approval, frozen source and historical evidence",
                 "Build exact original candidate and execute 25 cases only under freshly verified isolation"):
        steps = [s for s in job.get("steps", []) if s.get("name") == name]
        require(len(steps) == 1 and steps[0].get("status") == "completed" and
                steps[0].get("conclusion") == "success", "Required job step not successful")
    require(artifacts.get("total_count") == 0 and artifacts.get("artifacts") == [],
            "Unexpected retained original recovery artifacts")
    audit = exact_line(lines, "MWD_ORIGINAL_25_REMEDIATED_AUDIT_PASSED")
    require("found 0 vulnerabilities" in lines[:audit], "Zero-vulnerability audit not proven")
    predecessor = exact_line(lines, "MWD_ORIGINAL_25_EXACT_PREDECESSOR_UI_BLOCK_CONFIRMED")
    inspected = []
    for i, line in enumerate(lines):
        if line.startswith("{") and "TRACKING_APK_STATIC_INSPECTION_OK" in line:
            v = json.loads(line)
            require(isinstance(v, dict), "Invalid static APK record")
            inspected.append((i, v))
    require(len(inspected) == 1, "Expected one static APK inspection")
    inspection, apk = inspected[0]
    require(apk.get("status") == "TRACKING_APK_STATIC_INSPECTION_OK" and
            apk.get("package") == PACKAGE and apk.get("archiveVerified") is True and
            apk.get("bundledJsPresent") is True and apk.get("installed") is False and
            apk.get("runtimeVerified") is False and
            set(apk.get("permissions", [])) == {
                "android.permission.VIBRATE", PACKAGE + ".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"} and
            set(apk.get("abis", {})) == {"arm64-v8a", "x86_64"} and
            all(type(v) is int and v > 0 for v in apk["abis"].values()),
            "Static APK or offline permission evidence mismatch")
    digests = [(i, m[1]) for i, line in enumerate(lines)
               if (m := re.fullmatch(r"([0-9a-f]{64})  internal\.apk", line))]
    require(len(digests) == 1, "Fresh inspected APK digest not uniquely proven")
    digest_index, digest = digests[0]
    for signature in (r"Verified using v2 scheme .*: true", r"Verified using v3 scheme .*: true",
                      r"Number of signers: 1"):
        require(sum(bool(re.fullmatch(signature, line)) for line in lines[audit:inspection]) == 1,
                "Required signing evidence missing")
    build = exact_line(lines, "PASS: six-pillar internal APK built, signed and statically inspected. Not uploaded, retained, installed, published or runtime-accepted.")
    mount = exact_line(lines, "PRIVATE_MOUNT_PROOF_BEFORE_ADB_OK")
    boot = exact_line(lines, "HOST_ISOLATED_RUNTIME_AVD_BOOT_OK: API35 emulator and ADB inside verified private namespaces")
    home = exact_line(lines, "MWD_GUEST_HOME_BASELINE_OK: fresh resolved HOME hierarchy; no unexpected package nodes")
    install = records(lines, "MWD_APK_INSTALL_EVIDENCE")
    require(len(install) == 1, "Expected one installation attempt")
    install_index, installation = install[0]
    require(installation.get("returncode") == 0 and installation.get("failure_line") is False and
            type(installation.get("success_line")) is bool, "Installer result not admissible")
    identity = exact_line(lines, "MWD_INSTALLED_APK_IDENTITY_OK: exact SHA-256 and new package verified; explicit_success=" +
                          str(installation["success_line"]).lower())
    require(any(re.fullmatch(r"SIX_PILLAR_GUEST_RESTRICTIONS_OK: airplane=1 wifi=0 phone=(present|unavailable)", line)
                for line in lines[boot:install_index]), "Guest isolation not proven before installation")
    ledger = [(i, int(m[1]), m[2]) for i, line in enumerate(lines) if (m := CASE.fullmatch(line))]
    require([(n, label) for _, n, label in ledger] == list(enumerate(EXPECTED, 1)),
            "Original 25-case ledger is incomplete, extra or out of order")
    launch = records(lines, "MWD_LAUNCH_FOREGROUND_UI_OK")
    require(len(launch) >= 2 and all(v.get("resumed_activity") is True and
            v.get("fresh_title_and_offline_banner") is True for _, v in launch) and
            identity < launch[0][0] < ledger[0][0] and
            ledger[-2][0] < launch[-1][0] < ledger[-1][0],
            "Initial and cold-relaunch UI proof not established")
    accept = exact_line(lines, "MWD_SIX_PILLAR_HOST_RUNTIME_ACCEPTANCE_OK: 25/25 synthetic UI checks on disposable emulator only")
    cleanup = exact_line(lines, "ORIGINAL_25_HOST_ISOLATED_RUNTIME_COMPLETE: temporary package removed, host isolation reverified")
    require(predecessor < audit < inspection < digest_index < build < mount < boot < home <
            install_index < identity < ledger[0][0] <= ledger[-1][0] < accept < cleanup,
            "Original recovery milestones out of order")
    require(not any(line.startswith(("MWD_SIX_PILLAR_RUNTIME_NOT_ACCEPTED:",
            "MWD_LAUNCH_FOREGROUND_UI_BLOCKED ", "MWD_CANDIDATE_ANR_DIALOG_BLOCKED:",
            "MWD_GUEST_HOME_BASELINE_BLOCKED ")) for line in lines),
            "Conflicting failure evidence")
    return {"status": "MWD_ORIGINAL_25_PROVENANCE_OK", "originalRun": run_id,
            "originalJob": job_id, "originalHead": sha,
            "originalApkSha256": digest, "cases": 25, "artifacts": 0}

def main():
    require(len(sys.argv) == 8, "Expected run, jobs, artifacts, log, run ID, job ID, head SHA")
    run_path, jobs_path, artifacts_path, log_path, run_id, job_id, sha = sys.argv[1:]
    require(re.fullmatch(r"[1-9][0-9]{0,19}", run_id) and
            re.fullmatch(r"[1-9][0-9]{0,19}", job_id) and
            re.fullmatch(r"[0-9a-f]{40}", sha), "Invalid original evidence identifiers")
    lines = []
    for raw in read(log_path, 50_000_000).splitlines():
        m = STAMP.fullmatch(raw)
        if m and "\x1b" not in m[1]:
            lines.append(m[1])
    require(bool(lines), "No timestamped job output")
    output = review(obj(run_path), obj(jobs_path), obj(artifacts_path), lines, int(run_id), int(job_id), sha)
    print(json.dumps(output, sort_keys=True))

if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, TypeError, KeyError, AttributeError, IndexError):
        raise SystemExit("Original 25-case prerequisite not established; integrated runtime blocked")
