#!/usr/bin/env python3
"""Inactive original 25-case launcher; requires a separate explicit runtime authorization.
No import-time Android action. Pins the diagnostic adapter, original case order, and fresh APK."""
import hashlib
import os
import re
import sys
from pathlib import Path
from types import ModuleType

AUTH = "MWD_ORIGINAL_25_AUDITED_RUNTIME_AUTHORIZED"
ADAPTER = ("mwd-original-25-audited-runtime-harness.draft.py",
           "c509964f22ceafd02d8f59125586eb8c7d86ec01")
PROPOSALS = Path(__file__).resolve().parent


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



ORIGINAL_LABELS = (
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
COMPLETED = 0

def run(authorization, filename, digest):
    global COMPLETED
    require(authorization == AUTH, "Separate original 25 UI approval required")
    require(os.environ.get("GITHUB_ACTIONS") == "true"
            and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted"
            and os.getuid() != 0, "Unprivileged disposable hosted runner required")
    serial = os.environ.get("ANDROID_SERIAL", "")
    require(re.fullmatch(r"emulator-\d+", serial) is not None,
            "Physical devices forbidden")
    ui = pinned_module(ADAPTER, "mwd_verified_original25_adapter")
    require(ui.PASS == [] and len(ORIGINAL_LABELS) == 25 and
            len(set(ORIGINAL_LABELS)) == 25, "Invalid initial case ledger")
    ui.verify_host_network()
    ui.SERIAL = serial
    devices = ui.run("adb", "devices")[0].splitlines()[1:]
    require([line.split() for line in devices if line.strip()] == [[serial, "device"]],
            "Exactly one private emulator required")
    require(ui.shell("getprop", "ro.kernel.qemu") == "1", "Not an emulator")
    require(ui.adb("emu", "avd", "name")[0].splitlines()[0] == ui.AVD, "Unexpected AVD")
    require(ui.shell("getprop", "sys.boot_completed") == "1"
            and ui.shell("getprop", "ro.build.version.sdk") == "35",
            "Expected booted Android API35 emulator")
    require(not ui.package_is_present(), "Candidate already installed")
    ui.verify_disconnected_avd()
    apk = apk_identity(filename, digest)
    ui.verify_host_network()
    requested_install = False
    try:
        ui._guest_home_baseline()
        requested_install = True
        ui.install_with_evidence(apk, digest)
        ui.suite()
        require(tuple(ui.PASS) == ORIGINAL_LABELS, "Incomplete or changed 25-case ledger")
    finally:
        COMPLETED = len(ui.PASS)
        ui.verify_host_network()
        ui.shell("rm", "-f", ui.UI_XML, check=False)
        if requested_install and ui.package_is_present():
            ui.adb("uninstall", ui.PACKAGE, timeout=60)
        require(not ui.package_is_present(), "Temporary package cleanup failed")
        ui.verify_host_network()
    print("MWD_SIX_PILLAR_HOST_RUNTIME_ACCEPTANCE_OK: 25/25 synthetic UI checks on disposable emulator only", flush=True)

if __name__ == "__main__":
    try:
        require(len(sys.argv) == 4, "Separate approval, reviewed APK and exact SHA-256 required")
        run(*sys.argv[1:])
    except Exception as exc:
        print(f"MWD_SIX_PILLAR_RUNTIME_NOT_ACCEPTED: {COMPLETED}/25 completed; {exc}", file=sys.stderr)
        sys.exit(1)
