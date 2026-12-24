#!/usr/bin/env python3
"""Draft. Inspect ordinary KVM access and installed SDK packages only.
No sudo, installation, permission changes, network, ADB or emulator launch.
"""
import argparse
import grp
import os
from pathlib import Path
import platform
import stat

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("authorization", choices=["MWD_HOST_REMEDIATION_INVENTORY_AUTHORIZED"])
    p.add_argument("--sdk", type=Path, required=True)
    a = p.parse_args()
    if os.geteuid() == 0 or platform.system() != "Linux":
        p.exit(2, "BLOCKED: non-root Linux operator required\n")
    sdk = a.sdk
    if not sdk.is_absolute() or not sdk.is_dir():
        p.exit(2, "BLOCKED: existing absolute SDK path required\n")
    arch = platform.machine()
    expected = {"x86_64": "x86_64", "aarch64": "arm64-v8a"}.get(arch)
    print("Host architecture:", arch)
    try:
        kvm = Path("/dev/kvm").stat()
        present = stat.S_ISCHR(kvm.st_mode)
        access = present and os.access("/dev/kvm", os.R_OK | os.W_OK)
        try:
            group = grp.getgrgid(kvm.st_gid).gr_name
        except KeyError:
            group = "unresolved"
        print("KVM character device:", present)
        print("KVM device mode:", oct(stat.S_IMODE(kvm.st_mode)))
        print("KVM device group:", group)
        print("KVM device group active for process:", kvm.st_gid in {os.getegid(), *os.getgroups()})
        print("KVM effective read/write:", access)
        if not access:
            print("BLOCKED: administrator/provider review of ordinary device access required")
    except OSError:
        access = False
        print("BLOCKED: KVM device unavailable")
    def executable(relative):
        path = sdk / relative
        return path.is_file() and os.access(path, os.X_OK)
    emu = executable("emulator/emulator")
    manager = executable("cmdline-tools/latest/bin/sdkmanager")
    print("Emulator executable present:", emu)
    print("SDK manager executable present:", manager)
    images = []
    if expected:
        for image in sorted((sdk / "system-images").glob("android-*/*/" + expected + "/system.img")):
            if image.is_file():
                images.append(image.parent.relative_to(sdk).as_posix())
    print("Compatible installed images:", len(images))
    for relative in images[:20]:
        print("Image:", relative)
    print("Inventory only. No acceleration or emulator boot verified.")
    if not (expected and access and emu and images):
        raise SystemExit(1)

if __name__ == "__main__":
    main()
