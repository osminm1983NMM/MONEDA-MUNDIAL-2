#!/usr/bin/env python3
"""Read-only SDK availability inventory; never runs SDK tools or accepts licenses."""
import json
import os
import platform
import shutil
import stat
from pathlib import Path

def regular(path, executable=False):
    try:
        s = path.stat(follow_symlinks=False)
        return stat.S_ISREG(s.st_mode) and s.st_size > 0 and (
            not executable or os.access(path, os.X_OK))
    except OSError:
        return False

def main():
    if os.geteuid() == 0:
        raise SystemExit("BLOCKED: nonroot inventory required")
    sdk_raw = os.environ.get("ANDROID_HOME")
    java_raw = os.environ.get("JAVA_HOME")
    sdk = Path(sdk_raw).resolve(strict=True) if sdk_raw else None
    java = Path(java_raw).resolve(strict=True) if java_raw else None
    available = {}
    for name, relative in (
        ("sdkmanager", "cmdline-tools/latest/bin/sdkmanager"),
        ("avdmanager", "cmdline-tools/latest/bin/avdmanager"),
        ("emulator", "emulator/emulator"),
        ("adb", "platform-tools/adb"),
    ):
        available[name] = bool(sdk and regular(sdk / relative, True))
    image = bool(sdk and regular(sdk / "system-images/android-34/default/x86_64/package.xml")
                 and regular(sdk / "system-images/android-34/default/x86_64/system.img"))
    licenses = sdk / "licenses" if sdk else None
    records = 0
    if licenses and not licenses.is_symlink() and licenses.is_dir():
        records = sum(regular(p) for p in licenses.iterdir())
    free = shutil.disk_usage(os.environ.get("RUNNER_TEMP", "/tmp")).free
    usb = Path("/dev/bus/usb").exists()
    kvm = os.access("/dev/kvm", os.R_OK | os.W_OK, effective_ids=True)
    # Capacity is a conservative planning threshold, not a vendor requirement.
    ready = all((platform.machine() == "x86_64", not usb, not kvm,
                 available["sdkmanager"], available["avdmanager"],
                 bool(java and regular(java / "bin/java", True)), records > 0,
                 free >= 12 * 1024**3))
    print(json.dumps({
        "status": "INVENTORY_COMPLETE",
        "architecture": platform.machine(),
        "nonroot": True,
        "sdk_tools": available,
        "java_executable_present": bool(java and regular(java / "bin/java", True)),
        "api34_aosp_x86_64_image_present": image,
        "nonempty_license_record_count": records,
        "license_scope_verified": False,
        "free_gib_floor": free // 1024**3,
        "provisioning_metadata_prerequisites_present": ready,
        "usb_present": usb,
        "effective_kvm_rw": kvm,
        "namespace_verified": False,
        "emulator_boot_verified": False,
        "downloads_performed": False,
        "license_acceptance_performed": False,
        "apk_installed": False,
    }, sort_keys=True))
    # No license contents, host paths, environment values or credentials logged.

if __name__ == "__main__":
    main()
