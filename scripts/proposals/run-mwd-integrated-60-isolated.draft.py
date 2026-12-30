#!/usr/bin/env python3
"""Inactive unified 60-case synthetic runner. No execution on import.
Owner approval marker, exact pins and an externally isolated disposable Linux
environment are mandatory. Never builds an APK or accesses real funds.
"""
import hashlib
import json
import os
import re
import stat
import subprocess
import sys
import tempfile
from pathlib import Path, PurePosixPath

AUTH = "MWD_INTEGRATED_60_AUTHORIZED"
CANDIDATE = "e9972eab8f4fc62a0962b2a2b2731aff044ac976"
PLAN_PATH = "scripts/proposals/mwd-integrated-60-case-plan.draft.json"
PLAN_BLOB = "6696e789323bd51acbe11323bdfd4b7c8a225259"
MARKER = "docs/authorizations/mwd-integrated-60-20261230.txt"
NODE_VERSION = "v22.24.0"
EXPECTED_COUNTS = (16, 18, 12, 14)
EXPECTED_SOURCE_COUNT = 28
EXPECTED_CANDIDATE_PINS = 52
ROOT = Path(__file__).resolve().parents[2]
GIT_ENV = {"PATH": "/usr/bin:/bin", "LANG": "C", "LC_ALL": "C",
           "GIT_OPTIONAL_LOCKS": "0", "GIT_CONFIG_NOSYSTEM": "1",
           "GIT_CONFIG_GLOBAL": "/dev/null"}


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def blob(payload):
    return hashlib.sha1(("blob %d" % len(payload)).encode("ascii") +
                        b"\x00" + payload).hexdigest()


def sha256(payload):
    return hashlib.sha256(payload).hexdigest()


def safe_path(rel):
    require(isinstance(rel, str) and rel != "" and "\\" not in rel,
            "invalid pinned path")
    p = PurePosixPath(rel)
    require(not p.is_absolute() and ".." not in p.parts and str(p) == rel,
            "unexpected pinned path")
    target = ROOT.joinpath(*p.parts)
    require(target.resolve(strict=True) == target and
            stat.S_ISREG(target.lstat().st_mode), "unexpected pinned file")
    return target


def read_pinned(rel, expected):
    require(re.fullmatch(r"[a-f0-9]{40}", expected) is not None, "invalid blob pin")
    raw = safe_path(rel).read_bytes()
    require(blob(raw) == expected, "source pin mismatch: " + rel)
    return raw


def git(*args):
    return subprocess.run(["/usr/bin/git", "-C", str(ROOT), *args],
                          env=GIT_ENV, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          check=True, timeout=20).stdout


def verify_network(parent_network):
    require(os.name == "posix" and sys.platform.startswith("linux") and os.getuid() != 0,
            "unprivileged Linux environment required")
    private = os.readlink("/proc/self/ns/net")
    require(re.fullmatch(r"net:\[\d+\]", parent_network) is not None and
            re.fullmatch(r"net:\[\d+\]", private) is not None and private != parent_network,
            "externally created distinct network namespace required")
    interfaces = [line.split(":", 1)[0].strip()
                  for line in Path("/proc/net/dev").read_text().splitlines()[2:]
                  if ":" in line]
    require(interfaces == ["lo"], "non-loopback network interface present")
    require(len(Path("/proc/net/route").read_text().splitlines()) == 1,
            "IPv4 route present")
    ipv6 = [line.split() for line in Path("/proc/net/ipv6_route").read_text().splitlines()
            if line.strip()]
    require(all(row[-1] == "lo" for row in ipv6), "non-loopback IPv6 route present")
    return private


def verify_repository(plan):
    require(Path.cwd().resolve() == ROOT and
            Path(git("rev-parse", "--show-toplevel").decode().strip()) == ROOT,
            "run from a disposable candidate checkout")
    require(git("status", "--porcelain", "--untracked-files=all") == b"" and
            git("remote") == b"", "clean checkout without Git remotes required")
    head = git("rev-parse", "HEAD").decode().strip()
    require(re.fullmatch(r"[a-f0-9]{40}", head) is not None, "invalid checkout identity")
    git("merge-base", "--is-ancestor", CANDIDATE, head)
    self_rel = str(Path(__file__).resolve().relative_to(ROOT))
    this_blob = blob(safe_path(self_rel).read_bytes())
    expected_marker = ("\n".join([AUTH, CANDIDATE, PLAN_BLOB, this_blob,
                                   "60", NODE_VERSION]) + "\n").encode()
    require(safe_path(MARKER).read_bytes() == expected_marker and
            git("show", head + ":" + MARKER) == expected_marker,
            "separate exact authorized marker required")

    require(plan["schema"] == "MWD_INTEGRATED_60_PLAN_V1" and
            plan["candidateSourceCommit"] == CANDIDATE and plan["approvalMarker"] == MARKER and
            plan["nodeVersion"] == NODE_VERSION and plan["totalCases"] == 60 and
            plan["networkIsolationRequired"] is True and plan["nodePermissionReadOnly"] is True and
            plan["apkBuilt"] is False and plan["runtimeValidated"] is False and
            plan["productionReady"] is False, "incorrect plan boundary")

    manifest_ref = plan["candidateManifest"]
    manifest = json.loads(read_pinned(manifest_ref["path"], manifest_ref["blob"]))
    require(manifest["schema"] == "MWD_FUTURE_OFFLINE_SOURCE_PINS_V1" and
            manifest["compileAuthorized"] is False and manifest["productionReady"] is False,
            "candidate is not an offline draft")
    candidate_pins = {}
    for group in ("sourcePins", "configPins", "toolPins", "validationPins"):
        fields = manifest[group]
        require(not set(fields) & set(candidate_pins), "candidate pin overlap")
        candidate_pins.update(fields)
    require(len(candidate_pins) == EXPECTED_CANDIDATE_PINS, "candidate pin count mismatch")
    for rel, expected in plan["sourcePins"].items():
        require(manifest["sourcePins"].get(rel) == expected, "regression pin not in candidate")
    require(len(plan["sourcePins"]) == EXPECTED_SOURCE_COUNT, "source pin count mismatch")

    groups = plan["proposals"]
    require(tuple(g["count"] for g in groups) == EXPECTED_COUNTS, "case group count mismatch")
    labels = [label for g in groups for label in g["labels"]]
    require(len(labels) == 60 and len(set(labels)) == 60 and
            all(len(g["labels"]) == g["count"] for g in groups), "exact case ledger required")
    require(set().union(*(set(g["sourcePaths"]) for g in groups)) == set(plan["sourcePins"]),
            "source closure mismatch")
    all_pins = dict(candidate_pins)
    for ref in (manifest_ref, *plan["candidateControls"].values()):
        require(ref["path"] not in all_pins, "unexpected control path overlap")
        all_pins[ref["path"]] = ref["blob"]
    for group in groups:
        require(group["path"] not in all_pins and
                re.fullmatch(r"MWD_[A-Z0-9_]+_AUTHORIZED", group["authorizationArg"]) is not None,
                "unexpected regression harness")
        all_pins[group["path"]] = group["blob"]

    source_tree = {}
    for entry in git("ls-tree", "-r", "-z", CANDIDATE).split(b"\x00"):
        if not entry:
            continue
        header, name = entry.split(b"\t", 1)
        mode, kind, digest = header.decode("ascii").split()
        if kind == "blob" and mode in ("100644", "100755"):
            source_tree[name.decode("utf-8")] = digest
    verified = {}
    for rel, expected in all_pins.items():
        require(source_tree.get(rel) == expected, "pin not in frozen candidate: " + rel)
        verified[rel] = read_pinned(rel, expected)
    return head, this_blob, verified


def run_group(node, fixture, group, parent_network):
    verify_network(parent_network)
    child_env = {"PATH": "/usr/bin:/bin", "HOME": str(fixture / "empty-home"),
                 "LANG": "C", "LC_ALL": "C", "TZ": "UTC"}
    command = [str(node), "--no-warnings", "--experimental-vm-modules", "--permission",
               "--allow-fs-read=" + str(fixture), str(fixture / group["path"]),
               group["authorizationArg"]]
    result = {"path": group["path"], "expectedCases": group["count"],
              "verifiedCases": 0, "status": "INCOMPLETE"}
    try:
        process = subprocess.run(command, cwd=fixture, env=child_env, stdout=subprocess.PIPE,
                                 stderr=subprocess.PIPE, timeout=30, check=False)
        stdout, stderr = process.stdout, process.stderr
        result["returnCode"] = process.returncode
    except subprocess.TimeoutExpired as error:
        stdout, stderr = error.stdout or b"", error.stderr or b""
        result["returnCode"] = None
        result["status"] = "TIMEOUT"
    result["stdoutSha256"] = sha256(stdout)
    result["stderrSha256"] = sha256(stderr)
    observed = stdout.decode("utf-8", errors="replace").splitlines()
    expected = ["PASS %d: %s" % (i + 1, label) for i, label in enumerate(group["labels"])]
    expected.append(group["summary"])
    result["observedPassLines"] = sum(line.startswith("PASS ") for line in observed)
    # Do not generate a partial pass from truncated, mismatched or failed output.
    verify_network(parent_network)
    if result["returnCode"] == 0 and stderr == b"" and observed == expected:
        result.update(status="PASSED", verifiedCases=group["count"],
                      verifiedLabels=group["labels"], summary=group["summary"])
    elif result["status"] != "TIMEOUT":
        result["status"] = "FAILED_OR_OUTPUT_MISMATCH"
    return result


def main():
    ledger = {"schema": "MWD_INTEGRATED_60_EVIDENCE_V1", "candidateSourceCommit": CANDIDATE,
              "planBlob": PLAN_BLOB, "expectedCases": 60, "confirmedPassedCases": 0,
              "groups": [], "status": "NOT_RUN", "apkBuilt": False,
              "runtimeValidated": False, "productionReady": False,
              "realMoneyEnabled": False}
    try:
        require(len(sys.argv) == 4 and sys.argv[1] == AUTH,
                "separate owner authorization required")
        parent_network, node_argument = sys.argv[2], sys.argv[3]
        ledger["privateNetworkNamespace"] = verify_network(parent_network)
        runner_temp = Path(os.environ["RUNNER_TEMP"]).resolve(strict=True)
        require(runner_temp.is_dir() and ROOT != runner_temp and
                runner_temp in ROOT.parents, "checkout must be in disposable runner temporary storage")
        plan = json.loads(read_pinned(PLAN_PATH, PLAN_BLOB))
        head, runner_blob, verified = verify_repository(plan)
        ledger.update(approvalCommit=head, runnerBlob=runner_blob)
        node_raw = Path(node_argument)
        node = node_raw.resolve(strict=True)
        require(node_raw.is_absolute() and node_raw == node and node.is_file() and
                os.access(node, os.X_OK), "exact Node executable path required")
        with tempfile.TemporaryDirectory(prefix="mwd-integrated-60.", dir=runner_temp) as work:
            fixture = Path(work).resolve()
            (fixture / "empty-home").mkdir(mode=0o700)
            child_env = {"PATH": "/usr/bin:/bin", "HOME": str(fixture / "empty-home"),
                         "LANG": "C", "LC_ALL": "C", "TZ": "UTC"}
            version = subprocess.run([str(node), "--version"], env=child_env, cwd=fixture,
                                     stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                     check=True, timeout=10)
            require(version.stderr == b"" and version.stdout.decode().strip() == NODE_VERSION,
                    "reviewed Node version required")
            ledger["nodeVersion"] = NODE_VERSION
            allowed = set(plan["sourcePins"]) | {g["path"] for g in plan["proposals"]}
            require(len(allowed) == 32, "unexpected fixture size")
            for rel in sorted(allowed):
                target = fixture / rel
                target.parent.mkdir(parents=True, exist_ok=True)
                with target.open("xb") as fd:
                    fd.write(verified[rel])
                target.chmod(0o400)
            ledger["fixtureFiles"] = len(allowed)
            for group in plan["proposals"]:
                ledger["status"] = "RUNNING"
                result = run_group(node, fixture, group, parent_network)
                ledger["groups"].append(result)
                require(result["status"] == "PASSED", "group did not pass exact evidence gate")
                ledger["confirmedPassedCases"] += result["verifiedCases"]
            require(ledger["confirmedPassedCases"] == 60 and len(ledger["groups"]) == 4,
                    "incomplete integrated ledger")
        verify_network(parent_network)
        ledger["status"] = "PASSED_60_SYNTHETIC_ONLY"
    except Exception as exc:
        ledger["status"] = ("FAILED_OR_INCOMPLETE" if ledger["status"] == "RUNNING"
                            else "BLOCKED_BEFORE_EXECUTION")
        ledger["reason"] = str(exc)[:240]
    print(json.dumps(ledger, sort_keys=True, ensure_ascii=True), flush=True)
    return 0 if ledger["status"] == "PASSED_60_SYNTHETIC_ONLY" else 2


if __name__ == "__main__":
    sys.exit(main())
