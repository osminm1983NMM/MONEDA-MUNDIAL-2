#!/usr/bin/env python3
"""Dormant evidence gate. No network calls, dependencies, application or Android.
A future separately approved workflow must obtain all inputs afresh via the
authenticated GitHub API; caller-supplied files alone are not official evidence.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

REPO = "osminm1983NMM/MONEDA-MUNDIAL-2"
BRANCH = "draft/remittance-exact-lock-audit-20261231"
STAGE = "1f3a834835d85f7c0c8c19f1ab8067ba80c3dd58"
WORKFLOW = ".github/workflows/mwd-exact-sdk54-compatibility-20261231.yml"
MARKER = "docs/authorizations/mwd-exact-sdk54-compatibility-20261231.txt"
MARKER_EXPECTED = (
    "MWD_EXACT_SDK54_COMPATIBILITY_AUTHORIZED",
    "d12df38998b97cb1fafd83b17d0fb9a8a6dc8d37",
    "645ad7ab3a393f288eed3636c729a37adc3346d8",
    "9f69a9ad7cb8a5c254ea5c180af70fa1427d7e58",
    "be166b96f95668a2a7cb7b69c8672b91a08922f5",
    "3264e183ebdd011a6ce6c99c13d03b20a03aebb3",
    "19b09b69a0ad92cb11f4f1e01c84ad44e6402af1",
    "b42a1e4d1a0f32b52f712acfe653537b68629b32",
    "8129a4767098f1ef4901f23f92428840848ae1f9",
    "16e00ffef9c8b0ec6c99711b35b9a9f46636f630",
    "52992373293", "164077932548", "COMPATIBILITY_ONLY_NO_BUILD",
)
BASE = json.loads(r'''[{"name":"authorized_exact_audited_inputs"},{"name":"java17_android_sdk_paths_available_read_only"},{"name":"npm_ci_exact_lock_no_lifecycle"},{"name":"repeat_strict_audit_zero","counts":{"info":0,"low":0,"moderate":0,"high":0,"critical":0,"total":0}},{"name":"private_network_no_external_routes"},{"name":"installed_dependency_graph_no_reported_problems"},{"name":"expo_sdk54_dependency_compatibility"},{"name":"nine_direct_packages_and_sdk54_cli","directCount":9,"expo":"54.0.38","reactNative":"0.81.5","cli":"54.0.28"},{"name":"actual_tar_and_minimatch_resolution","tar":"8.2.3","minimatch":"11.0.31","contexts":3},{"name":"adapter_exact_source_and_transformed_hash","before":"2d2e70e60b45b7a6f5e5ca8b950a7daa40ca2004632bedf77f1f78323d84ebc7","after":"f78ec524734ffd16d35a3addeb98d24108b31afd21b6a210bec8c48103f7905f"},{"name":"local_stream_extraction_strip_and_digest"},{"name":"local_stream_filter_excludes_unselected_file"},{"name":"local_stream_file_list_selection"},{"name":"inputs_unchanged_no_native_build"}]''')
SCOPED = json.loads(r'''[{"name":"parent_resolves_expected_major","parent":"node_modules/@expo/config","dependency":"glob","version":"15.0.14"},{"name":"parent_resolves_expected_major","parent":"node_modules/@expo/config-plugins","dependency":"glob","version":"15.0.14"},{"name":"parent_resolves_expected_major","parent":"node_modules/@expo/fingerprint","dependency":"glob","version":"15.0.14"},{"name":"parent_resolves_expected_major","parent":"node_modules/expo/node_modules/@expo/cli","dependency":"glob","version":"15.0.14"},{"name":"parent_resolves_expected_major","parent":"node_modules/expo/node_modules/@expo/metro-config","dependency":"glob","version":"15.0.14"},{"name":"parent_resolves_expected_major","parent":"node_modules/@expo/xcpretty","dependency":"js-yaml","version":"4.3.3"},{"name":"parent_resolves_expected_major","parent":"node_modules/@istanbuljs/load-nyc-config","dependency":"js-yaml","version":"3.15.3"},{"name":"parent_resolves_expected_major","parent":"node_modules/@react-native/dev-middleware","dependency":"ws","version":"6.2.9"},{"name":"parent_resolves_expected_major","parent":"node_modules/react-native","dependency":"ws","version":"6.2.9"},{"name":"parent_resolves_expected_major","parent":"node_modules/expo/node_modules/@expo/cli","dependency":"ws","version":"8.23.4"},{"name":"parent_resolves_expected_major","parent":"node_modules/metro","dependency":"ws","version":"7.5.16"},{"name":"parent_resolves_expected_major","parent":"node_modules/react-devtools-core","dependency":"ws","version":"7.5.16"},{"name":"glob_async_sync_and_ignore_fixture","instance":"node_modules/@expo/config/node_modules/glob","version":"15.0.14"},{"name":"glob_async_sync_and_ignore_fixture","instance":"node_modules/@expo/config-plugins/node_modules/glob","version":"15.0.14"},{"name":"glob_async_sync_and_ignore_fixture","instance":"node_modules/@expo/fingerprint/node_modules/glob","version":"15.0.14"},{"name":"glob_async_sync_and_ignore_fixture","instance":"node_modules/expo/node_modules/glob","version":"15.0.14"},{"name":"shared_minimatch_resolution","context":"node_modules/@expo/fingerprint","version":"11.0.31"},{"name":"shared_minimatch_resolution","context":"node_modules/expo/node_modules/@expo/cli","version":"11.0.31"},{"name":"shared_minimatch_resolution","context":"node_modules/@expo/config/node_modules/glob","version":"11.0.31"},{"name":"shared_minimatch_resolution","context":"node_modules/@expo/config-plugins/node_modules/glob","version":"11.0.31"},{"name":"shared_minimatch_resolution","context":"node_modules/@expo/fingerprint/node_modules/glob","version":"11.0.31"},{"name":"shared_minimatch_resolution","context":"node_modules/expo/node_modules/glob","version":"11.0.31"},{"name":"yaml_local_roundtrip","instance":"node_modules/@expo/xcpretty/node_modules/js-yaml","version":"4.3.3"},{"name":"yaml_local_roundtrip","instance":"node_modules/@istanbuljs/load-nyc-config/node_modules/js-yaml","version":"3.15.3"},{"name":"websocket_api_no_socket","instance":"node_modules/@react-native/dev-middleware/node_modules/ws","version":"6.2.9"},{"name":"websocket_api_no_socket","instance":"node_modules/react-native/node_modules/ws","version":"6.2.9"},{"name":"websocket_api_no_socket","instance":"node_modules/expo/node_modules/ws","version":"8.23.4"},{"name":"websocket_api_no_socket","instance":"node_modules/metro/node_modules/ws","version":"7.5.16"},{"name":"websocket_api_no_socket","instance":"node_modules/react-devtools-core/node_modules/ws","version":"7.5.16"}]''')
SCOPED_COMPLETE = {
    "status": "MWD_SCOPED_COMPATIBILITY_LOCAL_COMPLETE",
    "expectedCases": 29, "cases": 29, "apkBuilt": False,
    "appExecuted": False, "socketsOpenedByFixture": False,
    "productionReady": False,
}
COMPLETE = "MWD_COMPATIBILITY_ONLY_COMPLETE no_build=true no_runtime=true no_lifecycle=true"
STAMP = re.compile(r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z (.*)$")

def require(ok, msg):
    if not ok:
        raise ValueError(msg)

def unique_pairs(pairs):
    result = {}
    for k, v in pairs:
        require(k not in result, "duplicate JSON key")
        result[k] = v
    return result

def decode(raw):
    return json.loads(raw, object_pairs_hook=unique_pairs,
                      parse_constant=lambda _: (_ for _ in ()).throw(ValueError("nonfinite JSON")))

def read_file(name, limit):
    p = Path(name)
    require(p.is_file() and not p.is_symlink(), "invalid evidence file")
    require(p.stat().st_size <= limit, "evidence file exceeds bound")
    return p.read_bytes()

def load(name, limit=2_000_000):
    return decode(read_file(name, limit))

def exact_json(left, right):
    # Boolean cannot stand in for an integer and vice versa.
    return json.dumps(left, sort_keys=True, separators=(",",":")) == json.dumps(right, sort_keys=True, separators=(",",":"))

def verify(run, jobs, artifacts, commit, marker, log, run_id, job_id, activation):
    require(run.get("id") == run_id and run.get("name") == "MWD exact audited lock SDK54 compatibility - no APK" and
            run.get("head_sha") == activation and run.get("head_branch") == BRANCH and
            run.get("path") == WORKFLOW and run.get("event") == "push" and
            run.get("run_attempt") == 1 and run.get("status") == "completed" and
            run.get("conclusion") == "success" and
            run.get("repository", {}).get("full_name") == REPO, "run identity or conclusion mismatch")
    require(commit.get("sha") == activation and [p.get("sha") for p in commit.get("parents", [])] == [STAGE],
            "approval must be direct child of staged commit")
    files = commit.get("files", [])
    require(len(files) == 1 and files[0].get("filename") == MARKER and files[0].get("status") == "added",
            "approval commit must add exactly the marker")
    require(marker == ("\n".join(MARKER_EXPECTED)+"\n").encode(), "marker wrong")
    marker_sha = hashlib.sha1(("blob %d\0" % len(marker)).encode() + marker).hexdigest()
    require(files[0].get("sha") == marker_sha, "marker blob mismatch")
    require(jobs.get("total_count") == 1 and len(jobs.get("jobs", [])) == 1, "expected one job")
    job = jobs["jobs"][0]
    require(job.get("id") == job_id and job.get("run_id") == run_id and
            job.get("head_sha") == activation and job.get("name") == "compatibility" and
            job.get("status") == "completed" and job.get("conclusion") == "success", "job identity or conclusion mismatch")
    steps = job.get("steps", [])
    for name in ("Verify distinct compatibility approval and exact audited proposal",
                 "Read-only Android toolchain availability",
                 "Install audited lock without scripts then validate in private network"):
        found = [s for s in steps if s.get("name") == name]
        require(len(found) == 1 and found[0].get("conclusion") == "success", "required job step failed or absent")
    require(artifacts.get("total_count") == 0 and artifacts.get("artifacts") == [], "unexpected artifacts")
    baseline, scoped, completed, scope_completed = [], [], [], []
    transcript = []
    for i, line in enumerate(log.decode("utf-8").splitlines()):
        m = STAMP.fullmatch(line)
        if not m:
            continue
        msg = m[1]
        # Never count echoed shell source prefixed by ANSI or any non-marker text.
        if msg.startswith("MWD_COMPAT_PASS "):
            baseline.append(decode(msg.removeprefix("MWD_COMPAT_PASS ")))
            transcript.append("base")
        elif msg.startswith("MWD_SCOPED_COMPAT_PASS "):
            scoped.append(decode(msg.removeprefix("MWD_SCOPED_COMPAT_PASS ")))
            transcript.append("scoped")
        elif msg == COMPLETE:
            completed.append(i)
            transcript.append("complete")
        elif msg.startswith('{"status":"MWD_SCOPED_COMPATIBILITY_LOCAL_COMPLETE"'):
            scope_completed.append(decode(msg))
            transcript.append("scope_complete")
        elif msg.startswith("MWD_SCOPED_COMPATIBILITY_BLOCKED:") or msg.startswith("MWD_COMPATIBILITY_BLOCKED:"):
            raise ValueError("blocked marker in job output")
    require(exact_json(baseline, BASE), "baseline checks missing, repeated, reordered or changed")
    require(exact_json(scoped, SCOPED), "scoped checks missing, repeated, reordered or changed")
    require(len(completed) == 1 and exact_json(scope_completed, [SCOPED_COMPLETE]), "unique completion markers required")
    require(transcript == ["base"]*13+["scoped"]*29+["scope_complete","base","complete"], "unexpected evidence execution order")
    return {"schema":"MWD_EXACT_SDK54_COMPATIBILITY_BUILD_PREREQUISITE_V1",
            "status":"PASSED_COMPATIBILITY_ONLY", "repository":REPO,
            "sourceCommit":"97ff1913d9e46ee1618490ccd5bf0ae3a99f70a0",
            "sourceTree":"56fdc4fa7bf4c1744cd2e2e21679a49d3b8cf6dd",
            "stageCommit":STAGE, "activationCommit":activation,
            "workflowRunId":run_id, "workflowJobId":job_id,
            "packageBlob":MARKER_EXPECTED[2], "lockBlob":MARKER_EXPECTED[3],
            "packageSha256":"a88610558d3a0342d0b25c98fe69896e722a36e477a5a6ab9e64ddc69a8cdad9",
            "lockSha256":"27bc34075ab2f0ccd475b5d15f3945e4c2e5759e524be364554d620d66d7da79",
            "baselineChecks":14, "scopedChecks":29, "checksTotal":43,
            "artifactCount":0, "auditTotal":0, "buildAuthorized":False,
            "apkBuilt":False, "runtimeVerified":False, "productionReady":False,
            "jobLogSha256":hashlib.sha256(log).hexdigest()}

def main():
    require(len(sys.argv)==11 and sys.argv[1]=="MWD_EXACT_SDK54_EVIDENCE_REVIEW_AUTHORIZED", "separate evidence review approval required")
    run_id, job_id = int(sys.argv[2]), int(sys.argv[3])
    activation = sys.argv[4]
    require(run_id>0 and job_id>0 and re.fullmatch(r"[a-f0-9]{40}",activation), "invalid pinned identities")
    proof = verify(load(sys.argv[5]), load(sys.argv[6]), load(sys.argv[7]),
                   load(sys.argv[8]), read_file(sys.argv[9], 4096),
                   read_file(sys.argv[10], 20_000_000), run_id, job_id, activation)
    print(json.dumps(proof, sort_keys=True))

if __name__=="__main__":
    try:
        main()
    except (OSError, ValueError, TypeError, KeyError) as exc:
        print("MWD_EXACT_SDK54_EVIDENCE_BLOCKED: "+str(exc)[:150], file=sys.stderr)
        sys.exit(2)
