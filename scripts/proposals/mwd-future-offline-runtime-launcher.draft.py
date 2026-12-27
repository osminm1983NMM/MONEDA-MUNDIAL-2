#!/usr/bin/env python3
"""Inactive FUTURE candidate launcher, no import-time Android action.

A separately reviewed and owner-authorized hosted workflow must pin this
launcher, the frozen future build, and the 51-case suite, verify that the
original 25-case recovery passed, and supply the digest of its inspected APK.
This is not an approved or registered workflow or authorization marker.
"""
import hashlib
import os
import re
import sys
from pathlib import Path
from types import ModuleType

AUTH = "MWD_FUTURE_OFFLINE_UI_SUITE_AUTHORIZED"
ADAPTER = ("mwd-six-pillar-host-runtime-mount-proof.draft.py",
           "bc25407a7db4cf70f5e6f2891d00cd622aa61f00")
SUITE = ("mwd-future-offline-ui-suite.draft.py",
         "ad4def548a143faf356f823d3f0ad9e2873b8688")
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


def run(authorization, filename, digest):
    require(authorization == AUTH, "Separate future UI approval required")
    require(os.environ.get("GITHUB_ACTIONS") == "true"
            and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted"
            and os.getuid() != 0, "Unprivileged disposable hosted runner required")
    serial = os.environ.get("ANDROID_SERIAL", "")
    require(re.fullmatch(r"emulator-\d+", serial) is not None,
            "Physical devices forbidden")
    ui = pinned_module(ADAPTER, "mwd_verified_mount_adapter")
    suite = pinned_module(SUITE, "mwd_verified_future_suite")
    require(suite.AUTH == AUTH and suite.TOTAL == 51,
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
    require(ui.PACKAGE not in ui.shell("pm", "list", "packages", "-3"),
            "Candidate already installed")
    ui.verify_disconnected_avd()
    apk = apk_identity(filename, digest)
    # Preflight all three pinned case sources and exact case count
    # before any APK install. The suite repeats them before UI actions.
    labels = suite.ORIGINAL_LABELS + tuple(
        label for _, _, _, group in suite.GROUPS for label in group)
    require(len(labels) == 51 and len(set(labels)) == 51, "Invalid case ledger")
    for casefile, blob, _, _ in suite.GROUPS:
        suite.read_pinned(casefile, blob)
    ui.verify_host_network()
    requested_install = False
    try:
        requested_install = True
        result = ui.adb("install", str(apk), timeout=180)[0]
        require(result.splitlines()[-1] == "Success", "APK install failed")
        require(ui.shell("pm", "path", ui.PACKAGE).startswith("package:"),
                "Unexpected installed package")
        evidence = suite.run_future_offline_ui_suite(ui, AUTH)
        require(evidence == labels and tuple(ui.PASS) == labels,
                "Incomplete or changed 51-case evidence")
    finally:
        # Keep isolation and cleanup fail-closed even after an install error.
        ui.verify_host_network()
        ui.shell("rm", "-f", ui.UI_XML, check=False)
        if requested_install and ui.PACKAGE in ui.shell("pm", "list", "packages", "-3"):
            ui.adb("uninstall", ui.PACKAGE, timeout=60)
        require(ui.PACKAGE not in ui.shell("pm", "list", "packages", "-3"),
                "Temporary package cleanup failed")
        ui.verify_host_network()
    print("MWD_FUTURE_HOST_RUNTIME_ACCEPTANCE_OK: 51/51 synthetic checks; temporary package removed", flush=True)


if __name__ == "__main__":
    try:
        require(len(sys.argv) == 4, "Separate approval, reviewed APK and exact SHA-256 required")
        run(*sys.argv[1:])
    except Exception as exc:
        print(f"MWD_FUTURE_HOST_RUNTIME_NOT_ACCEPTED: {exc}", file=sys.stderr)
        sys.exit(1)
