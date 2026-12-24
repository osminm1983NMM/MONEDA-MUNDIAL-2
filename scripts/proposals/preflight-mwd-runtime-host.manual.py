#!/usr/bin/env python3
"""Unexecuted proposal. Read-only host readiness, not emulator acceptance.
No emulator launch, installation, network, permission change or KVM bypass.
"""
import argparse
import os
from pathlib import Path
import platform
import stat
import subprocess
import sys
import tempfile

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("authorization", choices=["MWD_RUNTIME_HOST_PREFLIGHT_AUTHORIZED"])
    p.add_argument("--sdk", type=Path, required=True)
    args = p.parse_args()
    failures = []
    def check(ok, label):
        print(("READY: " if ok else "BLOCKED: ") + label)
        if not ok:
            failures.append(label)

    check(sys.platform == "linux", "Linux host")
    check(os.geteuid() != 0, "non-root operator")
    arch = platform.machine()
    check(arch in ("x86_64", "aarch64"), "supported host architecture")
    kvm = Path("/dev/kvm")
    try:
        kvm_device = stat.S_ISCHR(kvm.stat().st_mode)
    except OSError:
        kvm_device = False
    check(kvm_device, "KVM character device present")
    check(kvm_device and os.access(kvm, os.R_OK | os.W_OK), "operator has KVM read/write permission")
    sdk = args.sdk
    check(sdk.is_absolute() and sdk.is_dir(), "absolute Android SDK directory")
    for relative in ("platform-tools/adb", "emulator/emulator",
                     "cmdline-tools/latest/bin/apkanalyzer"):
        tool = sdk / relative
        check(tool.is_file() and os.access(tool, os.X_OK), "SDK tool " + relative)
    build_tools = sdk / "build-tools"
    signers = list(build_tools.glob("*/apksigner")) if build_tools.is_dir() else []
    check(any(s.is_file() and os.access(s, os.X_OK) for s in signers), "SDK signing inspector")
    expected = {"x86_64": "x86_64", "aarch64": "arm64-v8a"}.get(arch)
    images = list((sdk / "system-images").glob("android-*/*/" + expected + "/system.img")) if expected else []
    check(any(i.is_file() for i in images), "matching local emulator system image")
    for var in ("ADB_SERVER_SOCKET", "ANDROID_ADB_SERVER_ADDRESS", "ANDROID_ADB_SERVER_PORT",
                "ANDROID_SERIAL"):
        check(not os.environ.get(var), "no existing target override: " + var)
    # Fail before invoking SDK tools if any prerequisite is missing.
    if not failures:
        with tempfile.TemporaryDirectory(prefix="mwd-host-check-") as home:
            env = {"PATH": os.defpath, "HOME": home, "ANDROID_USER_HOME": home,
                   "ANDROID_HOME": str(sdk), "ANDROID_SDK_ROOT": str(sdk), "LC_ALL": "C"}
            try:
                result = subprocess.run([str(sdk / "emulator/emulator"), "-accel-check"],
                                        cwd=home, env=env, stdin=subprocess.DEVNULL,
                                        capture_output=True, text=True, timeout=30)
                report = result.stdout + "\n" + result.stderr
                print(report[:4000])
                check(result.returncode == 0 and
                      any("KVM" in line and "usable" in line.lower()
                          and "not usable" not in line.lower()
                          for line in report.splitlines()),
                      "SDK reports usable KVM acceleration")
            except (OSError, subprocess.SubprocessError):
                check(False, "SDK acceleration diagnostic completed")
    print("External isolation and runner trust require separate verification.")
    print("No application was compiled or installed by this preflight.")
    if failures:
        raise SystemExit(1)
    print("Preliminary host and SDK acceleration checks only; independent isolation and runtime acceptance still required.")

if __name__ == "__main__":
    main()
