#!/usr/bin/env python3
"""Draft read-only host preflight. Does not boot an emulator, open KVM,
invoke ADB, change permissions, install dependencies or use the network.
A favorable report is not evidence of actual emulator readiness or isolation.
"""
import argparse
import json
import os
from pathlib import Path
import platform
import stat

def report():
    kvm = Path("/dev/kvm")
    try:
        info = kvm.lstat()
    except FileNotFoundError:
        device = {"present": False, "character_device": False, "effective_rw": False}
    else:
        character = stat.S_ISCHR(info.st_mode) and not kvm.is_symlink()
        device = {"present": True, "character_device": character,
                  "effective_rw": character and os.access(kvm, os.R_OK | os.W_OK, effective_ids=True),
                  "mode": oct(stat.S_IMODE(info.st_mode)),
                  "gid": info.st_gid}
    usb_absent = not os.path.lexists("/dev/bus/usb")
    nonroot = os.geteuid() != 0
    arch = platform.machine()
    supported_arch = arch in ("x86_64", "aarch64")
    if not nonroot or not usb_absent or not supported_arch:
        status = "BLOCKED_HOST_BOUNDARY"
    elif not device["effective_rw"]:
        status = "BLOCKED_KVM_ACCESS"
    else:
        status = "KVM_PERMISSION_CANDIDATE_ONLY"
    return {"status": status, "host_arch": arch, "nonroot": nonroot,
            "usb_absent": usb_absent, "kvm": device,
            "actual_kvm_open_verified": False, "emulator_boot_verified": False,
            "network_isolation_verified": False, "software_emulator_verified": False,
            "financial_operations_enabled": False}

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("authorization", choices=["MWD_INTEGRATED_HOST_PREFLIGHT_AUTHORIZED"])
    p.parse_args()
    if platform.system() != "Linux":
        p.exit(2, "BLOCKED: Linux host required.\n")
    try:
        result = report()
        print(json.dumps(result, sort_keys=True))
        print("PENDING: independently authorized host, isolation and actual emulator boot.")
        if result["status"].startswith("BLOCKED"):
            p.exit(1)
    except (OSError, NotImplementedError) as exc:
        p.exit(2, "BLOCKED: unable to obtain reliable host metadata.\n")

if __name__ == "__main__":
    main()
