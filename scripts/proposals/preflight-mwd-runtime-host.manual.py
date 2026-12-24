#!/usr/bin/env python3
"""Unexecuted proposal. Read-only host readiness, not emulator acceptance.
No emulator launch, installation, network, permission change or KVM bypass.
"""
import argparse
import os
from pathlib import Path
import platform
import stat
import sys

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
    print("KVM device permissions do not prove usable acceleration; external isolation and runner trust require separate verification.")
    print("No application was compiled or installed by this preflight.")
    if failures:
        raise SystemExit(1)
    print("Preliminary host readiness only; independent acceleration and isolation checks still required.")

if __name__ == "__main__":
    main()
