#!/usr/bin/env python3
"""Read-only triage for existing synthetic Android CI job logs.

Not an acceptance gate, test harness, APK installer, or workflow trigger.
No ADB, network, credentials, raw log echo, or financial operations.
Output is limited to counts, fixed classifications, and suggested next actions.
"""
import argparse
import collections
import json
import pathlib
import re

STAMP = re.compile(r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z (.*)$")
IDENTITY = "MWD_INSTALLED_APK_IDENTITY_OK: exact SHA-256 and new package verified; explicit_success=true"
ACCEPTANCE = "MWD_SIX_PILLAR_HOST_RUNTIME_ACCEPTANCE_OK: 25/25 synthetic UI checks on disposable emulator only"
MAX_BYTES = 50_000_000


def actual_lines(raw):
    # Exclude ANSI-decorated command echo and anything outside a timestamped
    # runner log. This parser is informational, not proof of provenance.
    for line in raw.splitlines():
        match = STAMP.fullmatch(line)
        if match and "\x1b" not in match[1]:
            yield match[1]


def records(lines, prefix):
    values = []
    malformed = 0
    for line in lines:
        if not line.startswith(prefix + " "):
            continue
        try:
            value = json.loads(line[len(prefix)+1:])
            if not isinstance(value, dict):
                raise ValueError()
            values.append(value)
        except (ValueError, RecursionError):
            malformed += 1
    return values, malformed


def is_true(value, name):
    return value.get(name) is True


def classify(raw):
    lines = list(actual_lines(raw))
    groups = {}
    malformed = 0
    for key, prefix in {
        "launch":"MWD_LAUNCH_COMMAND_EVIDENCE",
        "poll":"MWD_LAUNCH_UI_POLL",
        "blocked":"MWD_LAUNCH_FOREGROUND_UI_BLOCKED",
        "ready":"MWD_LAUNCH_FOREGROUND_UI_OK",
        "crash":"MWD_LAUNCH_CRASH_EVIDENCE",
        "window":"MWD_LAUNCH_WINDOW_JS_EVIDENCE",
        "install":"MWD_APK_INSTALL_EVIDENCE",
    }.items():
        groups[key], bad = records(lines, prefix)
        malformed += bad
    # The suite has a cold launch and later relaunch. Do not use a successful
    # earlier UI poll to classify a failure of the latest launch.
    start_indices = [i for i,line in enumerate(lines)
                     if line.startswith("MWD_LAUNCH_COMMAND_EVIDENCE ")]
    latest_lines = lines[start_indices[-1]:] if start_indices else []
    def latest(prefix):
        values, _ = records(latest_lines, prefix)
        return values
    one_launch = groups["launch"][-1] if groups["launch"] else {}
    windows = latest("MWD_LAUNCH_WINDOW_JS_EVIDENCE")
    blocked = latest("MWD_LAUNCH_FOREGROUND_UI_BLOCKED")
    crashes = latest("MWD_LAUNCH_CRASH_EVIDENCE")
    one_window = windows[-1] if windows else {}
    one_blocked = blocked[-1] if blocked else {}
    last_crash = crashes[-1] if crashes else {}
    last_polls = latest("MWD_LAUNCH_UI_POLL")
    # Fixed enumerated stages only; no raw error, XML, account details or
    # arbitrary keys from input are copied to the output.
    allowed_stages = {"not_attempted", "remove_stale", "uiautomator",
                      "read_fresh_xml", "parse_fresh_xml", "parsed"}
    stages = collections.Counter(
        p["dump_stage"] for p in last_polls
        if isinstance(p.get("dump_stage"), str) and p["dump_stage"] in allowed_stages
    )
    parsed = [p for p in last_polls if p.get("dump_stage") == "parsed"]
    candidate = [p for p in parsed if type(p.get("candidate_nodes")) is int
                 and p["candidate_nodes"] > 0]
    exact_header = []
    id_missing = []
    label_missing = []
    bounds_missing = []
    for p in candidate:
        fields = [p.get("title"), p.get("offline_banner")]
        if not all(isinstance(f, dict) for f in fields):
            continue
        if all(is_true(f,"id_and_label_with_bounds") for f in fields):
            exact_header.append(p)
        if any(is_true(f,"exact_label") and not is_true(f,"exact_id") for f in fields):
            id_missing.append(p)
        if any(is_true(f,"exact_id") and not is_true(f,"exact_label") for f in fields):
            label_missing.append(p)
        if any(is_true(f,"exact_id") and is_true(f,"exact_label")
               and not is_true(f,"id_and_label_with_bounds") for f in fields):
            bounds_missing.append(p)
    pass_numbers = [int(m[1]) for line in lines
                    if (m := re.match(r"^PASS (\d{2}): .+$", line))]
    failure_count = sum(x.startswith("MWD_SIX_PILLAR_RUNTIME_NOT_ACCEPTED:") for x in lines)
    signed_install_identity = lines.count(IDENTITY) == 1
    ready_count = sum(is_true(x,"resumed_activity") and is_true(x,"fresh_title_and_offline_banner")
                      for x in groups["ready"])
    history_has_acceptance = lines.count(ACCEPTANCE) == 1
    findings = []
    def flag(condition, label):
        if condition:
            findings.append(label)
    flag(malformed > 0, "MALFORMED_STRUCTURED_EVIDENCE")
    flag(len(groups["install"]) > 1, "MULTIPLE_INSTALL_RECORDS_REVIEW")
    flag(is_true(last_crash,"fatal_exception_marker") or is_true(last_crash,"native_crash_marker"),
         "CRASH_MARKER_REPORTED")
    flag(is_true(one_window,"js_error_marker") or is_true(one_window,"bundle_error_marker"),
         "JS_OR_BUNDLE_ERROR_MARKER_REPORTED")
    flag(one_window.get("window_focus") in ("system_ui","other","none"),
         "FOCUS_NOT_CANDIDATE")
    flag(one_window.get("wakefulness") in ("Asleep","Dozing"), "DISPLAY_NOT_AWAKE")
    flag(any(is_true(p,"dump_idle_error") for p in last_polls), "UIAUTOMATOR_IDLE_ERROR")
    flag(any(is_true(p,"dump_root_error") for p in last_polls), "UIAUTOMATOR_NULL_ROOT")
    flag(bool(last_polls) and not parsed and any(p.get("resumed_activity") is True for p in last_polls),
         "FRESH_HIERARCHY_NOT_PROVEN")
    flag(bool(parsed) and not candidate, "NO_CANDIDATE_NODES_IN_PARSED_HIERARCHY")
    flag(bool(id_missing), "EXPECTED_LABEL_WITHOUT_EXPECTED_ID")
    flag(bool(label_missing), "EXPECTED_ID_WITHOUT_EXACT_LABEL")
    flag(bool(bounds_missing), "EXPECTED_ID_AND_LABEL_WITHOUT_MATCHED_VISIBLE_BOUNDS")
    flag(bool(candidate) and not exact_header and not (id_missing or label_missing or bounds_missing),
         "CANDIDATE_TREE_WITHOUT_EXPECTED_HEADER_PAIR")
    flag(bool(exact_header) and not latest("MWD_LAUNCH_FOREGROUND_UI_OK"),
         "HEADER_SEEN_BUT_FOREGROUND_PROOF_NOT_COMPLETED")
    if malformed:
        disposition = "REVIEW_INCONSISTENT_LOG"
    elif history_has_acceptance and not failure_count and signed_install_identity and len(groups["launch"]) == 2 and ready_count == 2 and pass_numbers == list(range(1,26)):
        disposition = "LOG_REPORTS_25_CASES_COMPLETE_REQUIRE_INDEPENDENT_GATE"
    elif one_blocked and not last_polls:
        disposition = "LEGACY_UI_FAILURE_INSUFFICIENT_DETAIL"
    elif one_blocked or failure_count:
        disposition = "RUNTIME_REPORTED_NOT_ACCEPTED"
    elif not signed_install_identity:
        disposition = "INSTALL_IDENTITY_NOT_PROVEN_IN_LOG"
    else:
        disposition = "INCOMPLETE_OR_UNRECOGNIZED_LOG"
    status = one_launch.get("status")
    return {
        "classification_only": True,
        "runtime_authorization_granted": False,
        "disposition": disposition,
        "signed_install_identity_marker": signed_install_identity,
        "launch_status": status if status in ("ok","timeout","client_timeout","other") else "unknown",
        "latest_resumed_reported": is_true(one_blocked,"last_resumed") if one_blocked else None,
        "launch_record_count": len(groups["launch"]),
        "latest_launch_poll_count": len(last_polls),
        "parsed_polls": len(parsed),
        "candidate_node_polls": len(candidate),
        "exact_header_polls": len(exact_header),
        "dump_stages": dict(sorted(stages.items())),
        "confirmed_foreground_marker_count": ready_count,
        "recorded_case_numbers": pass_numbers[:25],
        "recorded_case_count": len(pass_numbers),
        "failure_markers": failure_count,
        "findings": findings,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("log", type=pathlib.Path, help="existing decoded GitHub Actions job log")
    args = ap.parse_args()
    path = args.log
    if path.is_symlink() or not path.is_file() or not 0 < path.stat().st_size <= MAX_BYTES:
        ap.error("expected a normal existing log of 1 to 50,000,000 bytes")
    with path.open("rb") as stream:
        raw = stream.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        ap.error("log exceeds size bound")
    print(json.dumps(classify(raw.decode("utf-8", errors="replace")),
                     sort_keys=True, ensure_ascii=True))


if __name__ == "__main__":
    main()
