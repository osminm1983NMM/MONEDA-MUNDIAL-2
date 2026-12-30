#!/usr/bin/env python3
"""Inactive, offline log reviewer. Never invokes ADB, a build, tests, or network.
Reports bounded classifications only; not itself runtime acceptance.
"""
import argparse
import json
from pathlib import Path
import re

STAMP = re.compile(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z (.*)")
CASE = re.compile(r"PASS (\d\d): (.+)")
MAX_BYTES = 50_000_000

def require(condition, message):
    if not condition:
        raise ValueError(message)

def read_records(path):
    require(path.is_file() and not path.is_symlink(), "Expected local regular log file")
    require(0 < path.stat().st_size <= MAX_BYTES, "Invalid log size")
    lines = []
    for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
        match = STAMP.fullmatch(raw)
        if match and "\x1b" not in match[1]:
            lines.append(match[1])
    require(bool(lines), "No timestamped log evidence")
    return lines

def records(lines, prefix):
    result = []
    for line in lines:
        if line.startswith(prefix + " "):
            value = json.loads(line[len(prefix)+1:])
            require(isinstance(value, dict), "Invalid structured marker: " + prefix)
            result.append(value)
    return result

def review(lines):
    passes = [CASE.fullmatch(line) for line in lines]
    ordinals = [int(m[1]) for m in passes if m]
    require(ordinals == list(range(1, len(ordinals)+1)) and len(ordinals) <= 25,
            "Non-contiguous or unexpected 25-case result ledger")
    commands = records(lines, "MWD_LAUNCH_COMMAND_EVIDENCE")
    blocks = records(lines, "MWD_LAUNCH_FOREGROUND_UI_BLOCKED")
    crashes = records(lines, "MWD_LAUNCH_CRASH_EVIDENCE")
    polls = records(lines, "MWD_LAUNCH_UI_POLL")
    windows = records(lines, "MWD_LAUNCH_WINDOW_JS_EVIDENCE")
    homes = records(lines, "MWD_GUEST_HOME_BASELINE_POLL")
    installs = records(lines, "MWD_APK_INSTALL_EVIDENCE")
    successful_installs = sum(i.get("returncode") == 0 and
        i.get("success_line") is True and i.get("failure_line") is False for i in installs)
    exact_identity = sum(line.startswith("MWD_INSTALLED_APK_IDENTITY_OK: exact SHA-256 and new package verified; explicit_success=")
                         for line in lines)
    accepted = sum(line == "MWD_SIX_PILLAR_HOST_RUNTIME_ACCEPTANCE_OK: 25/25 synthetic UI checks on disposable emulator only" for line in lines)
    failed = [line for line in lines if line.startswith("MWD_SIX_PILLAR_RUNTIME_NOT_ACCEPTED:")]
    require(accepted <= 1 and not (accepted and failed), "Conflicting final markers")
    if accepted:
        require(len(ordinals) == 25, "Acceptance without all 25 numbered cases")
    if failed:
        require(len(failed) == 1 and failed[0].startswith(
            "MWD_SIX_PILLAR_RUNTIME_NOT_ACCEPTED: %d/25 completed;" % len(ordinals)),
            "Failure marker conflicts with case ledger")
    roles = {}
    ui_states = {"parsed": 0, "no_candidate_nodes": 0, "candidate_nodes_without_exact_title_or_banner": 0}
    for poll in polls:
        stage = poll.get("dump_stage")
        if stage == "parsed":
            ui_states["parsed"] += 1
            node_count = poll.get("candidate_nodes")
            if node_count == 0:
                ui_states["no_candidate_nodes"] += 1
            elif type(node_count) is int and node_count > 0:
                title, banner = poll.get("title"), poll.get("offline_banner")
                if isinstance(title, dict) and isinstance(banner, dict) and (
                    title.get("id_and_label_with_bounds") is False or
                    banner.get("id_and_label_with_bounds") is False):
                    ui_states["candidate_nodes_without_exact_title_or_banner"] += 1
        for role in ("candidate", "home", "platform_dialog", "system_ui", "permission_or_installer", "setup", "google_service", "settings", "unknown"):
            count = poll.get("package_roles", {}).get(role, 0)
            if type(count) is int and count > 0:
                roles[role] = roles.get(role, 0) + 1
    if not ordinals and blocks and blocks[-1].get("last_resumed") is True and (
        blocks[-1].get("title_seen") is False or blocks[-1].get("offline_banner_seen") is False):
        stage = "RESUMED_BUT_REQUIRED_UI_UNPROVEN"
    elif accepted:
        stage = "25_CASE_MARKER_PRESENT_REQUIRES_INDEPENDENT_PROVENANCE_REVIEW"
    elif failed:
        stage = "RUNTIME_FAILURE_OTHER_STAGE"
    else:
        stage = "INCOMPLETE_OR_NO_FINAL_MARKER"
    return {"stage": stage, "case_markers": len(ordinals), "expected_cases": 25,
            "exact_install_identity_markers": exact_identity,
            "explicit_successful_install_records": successful_installs,
            "launch_status_ok_records": sum(c.get("status") == "ok" and c.get("returncode") == 0 for c in commands),
            "fresh_ui_poll_records": len(polls), "guest_home_poll_records": len(homes),
            "ui_classifications": ui_states, "observed_package_role_poll_counts": roles,
            "candidate_anr_dialog_observed": any(isinstance(p.get("platform_dialog"), dict) and
                p["platform_dialog"].get("candidate_anr_dialog") is True for p in polls),
            "candidate_crash_buffer_marker_observed": any(c.get("candidate_process_in_crash_buffer") is True for c in crashes),
            "candidate_js_error_marker_observed": any(w.get("js_error_marker") is True for w in windows),
            "candidate_bundle_error_marker_observed": any(w.get("bundle_error_marker") is True for w in windows),
            "window_js_evidence_records": len(windows),
            "root_cause_verified": False, "runtime_accepted_by_this_reviewer": False}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("log", type=Path)
    args = parser.parse_args()
    try:
        result = review(read_records(args.log))
    except (OSError, ValueError, TypeError, AttributeError):
        raise SystemExit("Invalid or inconsistent log evidence; no acceptance")
    print(json.dumps(result, sort_keys=True))

if __name__ == "__main__":
    main()
