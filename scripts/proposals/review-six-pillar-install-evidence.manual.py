#!/usr/bin/env python3
"""Read-only reviewer for the exact frozen six-pillar 25-case install-evidence harness.
Inputs: a job JSON object and decoded job log fetched from the SAME trusted
GitHub run/job. No network calls, Android commands, financial tests or writes.
Even complete evidence requires a separate provenance and owner review.
"""
import argparse
import json
import re
from pathlib import Path

CASES = [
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
    "Force-stop and relaunch reset session-only data"
]
PACKAGE = "com.monedamundial.app.reconcilelab"
MANIFEST = "d3c7e50f482e01e8bc39055b0919a2b702d81db2a3e1126d2adb50d7d4186ab1"
PERMISSIONS = {"android.permission.VIBRATE", PACKAGE + ".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"}
ANSI = re.compile(r"\x1b\[[0-?]*[ -/]*[@-~]")
STAMP = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z ")
PASS_LINE = re.compile(r"^PASS (\d{2}): (.+)$")
NAMESPACE = "HOST_NAMESPACE_PREFLIGHT_OK: loopback only, no external routes, no capabilities or inherited sockets"
BOOT = "HOST_ISOLATED_RUNTIME_AVD_BOOT_OK: API35 emulator and ADB inside verified private namespaces"
HOST = "SIX_PILLAR_HOST_ISOLATION_GUARD_OK"
GUEST = re.compile(r"^SIX_PILLAR_GUEST_RESTRICTIONS_OK: airplane=1 wifi=0 phone=(present|unavailable)$")
ACCEPT = "MWD_SIX_PILLAR_HOST_RUNTIME_ACCEPTANCE_OK: 25/25 synthetic UI checks on disposable emulator only"
CLEANUP = "HOST_ISOLATED_RUNTIME_COMPLETE: temporary package removed, host isolation reverified"
MOUNT_BEFORE_ADB = "PRIVATE_MOUNT_PROOF_BEFORE_ADB_OK"
MOUNT_PATHS = {"/tmp", "/run", "/dev", "/dev/shm"}
MOUNT_FLAGS = {"device_matches", "distinct_mount", "forbidden_flags_absent", "mountpoint_matches", "private_propagation", "required_flags", "root_is_slash", "type_is_tmpfs"}
IDENTITY = re.compile(r"^MWD_INSTALLED_APK_IDENTITY_OK: exact SHA-256 and new package verified; explicit_success=(true|false)$")
INSTALL_PREFIX = "MWD_APK_INSTALL_EVIDENCE "
GATE_FAILURE = "the response contains terminal escape sequences; pass --allow-escape-sequences to output it anyway"
BUILD = "PASS: six-pillar internal APK built, signed and statically inspected. Not uploaded, retained, installed, published or runtime-accepted."
V2 = "Verified using v2 scheme (APK Signature Scheme v2): true"
V3 = "Verified using v3 scheme (APK Signature Scheme v3): true"

def bounded_read(path, limit=20_000_000):
    p = Path(path)
    if not p.is_file() or p.stat().st_size > limit:
        raise ValueError("Input absent or exceeds explicit read limit")
    return p.read_text(encoding="utf-8", errors="strict")

def read_lines(log):
    lines = []
    for raw in log.splitlines():
        # GitHub echoes commands in color. Never count the echoed command as
        # actual PASS evidence. Require an original timestamp for every line.
        if not STAMP.match(raw) or "\x1b" in raw:
            continue
        line = STAMP.sub("", ANSI.sub("", raw), count=1).strip()
        lines.append(line)
    return lines

def json_rows(lines):
    for i, line in enumerate(lines):
        if not line.startswith("{"):
            continue
        try:
            payload = json.loads(line)
            if isinstance(payload, dict):
                yield i, payload
        except (ValueError, TypeError):
            continue

def marker_indexes(lines, value):
    return [i for i,s in enumerate(lines) if s == value]

def is_namespace(s):
    # avdmanager may put its final prompt on the actual first preflight line.
    return s in (NAMESPACE, "Do you wish to create a custom hardware profile? [no] " + NAMESPACE)

def position_before(indexes, target):
    return any(i < target for i in indexes)

def position_after(indexes, target):
    return any(i > target for i in indexes)

def review(job, log, expected_run, expected_job):
    metadata = (
        isinstance(job, dict)
        and job.get("run_id") == expected_run
        and job.get("id") == expected_job
        and job.get("name") == "runtime"
        and job.get("status") == "completed"
        and job.get("conclusion") in ("success", "failure", "cancelled", "timed_out")
    )
    lines = read_lines(log)
    source = []
    static = []
    for i, row in json_rows(lines):
        if (row.get("status") == "SIX_PILLAR_PINNED_SOURCE_READY"
            and row.get("pinnedFiles") == 43
            and row.get("financialTestsExecuted") == 0
            and row.get("apkBuilt") is False):
            source.append(i)
        if (row.get("status") == "TRACKING_APK_STATIC_INSPECTION_OK"
            and row.get("package") == PACKAGE and row.get("version") == "2.0.0"
            and row.get("archiveVerified") is True and row.get("bundledJsPresent") is True
            and row.get("runtimeVerified") is False and row.get("installed") is False
            and row.get("manifestSha256") == MANIFEST
            and row.get("abis") == {"arm64-v8a":14,"x86_64":14}
            and isinstance(row.get("permissions"), list)
            and len(row["permissions"]) == 2
            and all(isinstance(x,str) for x in row["permissions"])
            and set(row["permissions"]) == PERMISSIONS):
            static.append(i)
    builds = marker_indexes(lines, BUILD)
    v2 = marker_indexes(lines, V2)
    v3 = marker_indexes(lines, V3)
    build_ok = (len(source)==len(static)==len(builds)==len(v2)==len(v3)==1
                and source[0]<v2[0]<static[0]<builds[0]
                and source[0]<v3[0]<static[0])
    namespace = [i for i,s in enumerate(lines) if is_namespace(s)]
    boots = marker_indexes(lines, BOOT)
    hosts = marker_indexes(lines, HOST)
    guests = [i for i,s in enumerate(lines) if GUEST.fullmatch(s)]
    mount_before = marker_indexes(lines, MOUNT_BEFORE_ADB)
    mounts = []
    installers = []
    for i, line in enumerate(lines):
        if line.startswith("MWD_VISIBLE_PRIVATE_MOUNT "):
            try:
                row = json.loads(line.split(" ", 1)[1])
                if isinstance(row, dict) and row.get("path") in MOUNT_PATHS and all(row.get(k) is True for k in MOUNT_FLAGS):
                    mounts.append((i, row["path"]))
            except (ValueError, TypeError):
                pass
        if line.startswith(INSTALL_PREFIX):
            try:
                row = json.loads(line[len(INSTALL_PREFIX):])
                if isinstance(row, dict):
                    installers.append((i, row))
            except (ValueError, TypeError):
                pass
    identities = [i for i,s in enumerate(lines) if IDENTITY.fullmatch(s)]
    install_ok = (len(installers)==1 and installers[0][1].get("returncode")==0
                  and installers[0][1].get("failure_line") is False and len(identities)==1
                  and installers[0][0]<identities[0])
    def mount_group(start,end):
        return {path for i,path in mounts if start<i<end}==MOUNT_PATHS
    accepted = marker_indexes(lines, ACCEPT)
    cleanup = marker_indexes(lines, CLEANUP)
    cases = [(i,int(m.group(1)),m.group(2))
             for i,s in enumerate(lines) if (m := PASS_LINE.fullmatch(s))]
    expected_cases = [(n,name) for n,name in enumerate(CASES,1)]
    observed_cases = [(number,name) for _,number,name in cases]
    prefix_ok = observed_cases == expected_cases[:len(observed_cases)]
    full_cases = prefix_ok and len(cases)==len(CASES)
    blocked = [s for s in lines if s.startswith(("BLOCKED:", "MWD_SIX_PILLAR_RUNTIME_NOT_ACCEPTED:", "##[error]"))]
    boot_timeout = any(s.startswith("BLOCKED: private namespace AVD boot timeout") for s in blocked)
    sequence = False
    if build_ok and len(boots)==len(guests)==len(accepted)==len(cleanup)==len(mount_before)==1 and full_cases and install_ok:
        sequence = (
            builds[0] < mount_before[0] < boots[0] < guests[0] < installers[0][0] < identities[0] < cases[0][0] <= cases[-1][0] < accepted[0] < cleanup[0]
            and mount_group(builds[0],mount_before[0])
            and mount_group(boots[0],guests[0])
            and mount_group(guests[0],installers[0][0])
            and mount_group(installers[0][0],identities[0])
            and any(builds[0]<i<boots[0] for i in namespace)
            and any(boots[0]<i<guests[0] for i in hosts)
            and any(guests[0]<i<cases[0][0] for i in hosts)
            and any(cases[-1][0]<i<accepted[0] for i in hosts)
            and any(accepted[0]<i<cleanup[0] for i in namespace)
        )
    complete = metadata and job["conclusion"] == "success" and sequence and not blocked
    if complete:
        status = "EVIDENCE_COMPLETE_PENDING_PROVENANCE_AND_OWNER_REVIEW"
    elif metadata and job["conclusion"]=="failure" and not build_ok and not boots and not cases and GATE_FAILURE in lines:
        status = "PREBUILD_LOG_RETRIEVAL_BLOCKED_NO_APK_ATTEMPT"
    elif metadata and build_ok and boots and guests and not cases and any(s.startswith("MWD_SIX_PILLAR_RUNTIME_NOT_ACCEPTED: 0/25 completed; APK installation") for s in blocked):
        status = "INSTALLATION_FAILED_BEFORE_UI"
    elif metadata and build_ok and boots and guests and not cases and installers and not install_ok:
        status = "INSTALLATION_IDENTITY_NOT_PROVEN_BEFORE_UI"
    elif metadata and build_ok and boot_timeout and not boots and not cases:
        status = "BOOT_TIMEOUT_BEFORE_INSTALL_GATE"
    else:
        status = "RUNTIME_NOT_ACCEPTED"
    return {
        "status":status, "run_id":expected_run, "job_id":expected_job,
        "job_metadata_consistent":metadata,
        "job_conclusion":job.get("conclusion") if isinstance(job,dict) else None,
        "protected_build_evidence":build_ok,
        "boot_marker_observed":bool(boots), "mount_preboot_observed":bool(mount_before),
        "all_four_mount_paths_observed":{p for _,p in mounts}==MOUNT_PATHS,
        "installer_response_observed":bool(installers), "installed_identity_observed":bool(identities),
        "install_evidence_complete":install_ok, "ordered_case_prefix":prefix_ok,
        "case_pass_lines_observed":len(cases),
        "exact_frozen_cases_in_order":full_cases,
        "runtime_marker_observed":bool(accepted), "cleanup_marker_observed":bool(cleanup),
        "evidence_sequence_complete":sequence, "blocking_log_lines":len(blocked),
        "production_ready":False, "physical_device_verified":False,
        "actual_runtime_suite_executed_by_reviewer":False
    }

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--job-json",required=True)
    parser.add_argument("--log",required=True)
    parser.add_argument("--run-id",type=int,required=True)
    parser.add_argument("--job-id",type=int,required=True)
    args=parser.parse_args()
    try:
        result=review(json.loads(bounded_read(args.job_json,1_000_000)),
                      bounded_read(args.log),args.run_id,args.job_id)
    except (OSError,ValueError,TypeError):
        print(json.dumps({"status":"EVIDENCE_READ_FAILED","production_ready":False}))
        return 2
    print(json.dumps(result,sort_keys=True))
    return 0 if result["status"]=="EVIDENCE_COMPLETE_PENDING_PROVENANCE_AND_OWNER_REVIEW" else 2

if __name__ == "__main__":
    raise SystemExit(main())
