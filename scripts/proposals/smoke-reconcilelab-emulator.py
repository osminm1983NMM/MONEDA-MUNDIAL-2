#!/usr/bin/env python3
"""Manual LAB-only Android emulator installation and launch smoke gate.

Requires a disposable, externally network-isolated Linux VM, a fresh AVD
without Google accounts or credentials, and trusted local SDK tools.
Run ONLY after separate explicit authorization for this exact binary.
Never run on a personal workstation or a physical device.
No functional acceptance or distribution approval is implied.
"""
import argparse
import hashlib
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

PACKAGE = "com.monedamundial.app.reconcilelab"
APK = "candidate-INTERNAL-NOT-VALIDATED.apk"
INSPECTOR = Path(__file__).resolve().with_name("inspect-reconcilelab-apk.py")


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def run(command, env, cwd, timeout=120):
    result = subprocess.run(command, env=env, cwd=cwd, stdin=subprocess.DEVNULL,
                            capture_output=True, text=True, timeout=timeout)
    require(result.returncode == 0, "command failed: " + Path(command[0]).name)
    return result.stdout.strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("authorization", choices=["MWD_OFFLINE_EMULATOR_INSTALL_ONLY"])
    parser.add_argument("package_dir", type=Path)
    parser.add_argument("reviewed_revision")
    parser.add_argument("approved_evidence_sha256")
    parser.add_argument("approved_apk_sha256")
    parser.add_argument("approved_certificate_sha256")
    parser.add_argument("--adb", type=Path, required=True)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--apksigner", type=Path, required=True)
    parser.add_argument("--apkanalyzer", type=Path, required=True)
    parser.add_argument("--java-home", type=Path, required=True)
    parser.add_argument("--allow-permission", action="append", default=[])
    parser.add_argument("--confirm-isolated-vm", action="store_true", required=True)
    args = parser.parse_args()
    installed = False
    try:
        require(sys.version_info >= (3, 11), "Python 3.11+ required")
        require(re.fullmatch(r"[0-9a-f]{64}", args.approved_apk_sha256),
                "invalid approved APK hash")
        require(re.fullmatch(r"emulator-[0-9]{4,5}", args.serial),
                "only an explicitly selected emulator serial is permitted")
        require(args.adb.is_absolute() and args.adb.name == "adb", "trusted absolute adb required")
        adb = str(args.adb.resolve(strict=True))
        require(os.access(adb, os.X_OK), "adb not executable")
        # HOME is retained only for the disposable VM's existing local ADB server.
        # No external isolation can be proven from ADB settings alone.
        env = {"PATH": os.defpath, "HOME": str(Path.home()), "LC_ALL": "C"}
        package_dir = args.package_dir.absolute()
        with tempfile.TemporaryDirectory(prefix="mwd-emulator-") as temp:
            work = Path(temp)
            def command(*items, timeout=120):
                return run([adb, "-s", args.serial, *items], env, temp, timeout)

            def check_target():
                output = run([adb, "devices"], env, temp)
                rows = [line.split() for line in output.splitlines()[1:] if line.strip()]
                require(rows == [[args.serial, "device"]],
                        "exactly one connected, online emulator required")
                require(command("shell", "getprop", "ro.kernel.qemu") == "1",
                        "target does not report QEMU emulator")
                require(command("shell", "getprop", "sys.boot_completed") == "1",
                        "emulator not fully booted")
                require(command("shell", "settings", "get", "global", "airplane_mode_on") == "1",
                        "airplane mode required")
                require(command("shell", "settings", "get", "global", "wifi_on") == "0",
                        "Wi-Fi must be off")
                require(command("shell", "settings", "get", "global", "mobile_data") == "0",
                        "mobile data must be off")

            inspect = [sys.executable, "-I", "-B", str(INSPECTOR),
                       "MWD_BINARY_INSPECTION_ONLY", str(package_dir),
                       args.reviewed_revision, args.approved_evidence_sha256,
                       args.approved_apk_sha256, args.approved_certificate_sha256,
                       "--apksigner", str(args.apksigner),
                       "--apkanalyzer", str(args.apkanalyzer),
                       "--java-home", str(args.java_home)]
            for permission in args.allow_permission:
                inspect.extend(["--allow-permission", permission])
            result = run(inspect, env, temp, timeout=360)
            require("PASS: internal APK binary inspection only." in result.splitlines(),
                    "binary inspection did not report success")
            # Snapshot the reviewed binary; validate the exact independently approved
            # hash again before installation. Never install from a mutable public path.
            from stat import S_ISREG
            root = os.open(package_dir, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
            try:
                fd = os.open(APK, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=root)
                snapshot = work / "candidate.apk"
                with os.fdopen(fd, "rb") as source, snapshot.open("xb") as dest:
                    info = os.fstat(source.fileno())
                    require(S_ISREG(info.st_mode) and 0 < info.st_size <= 1024**3,
                            "invalid candidate file")
                    total = 0
                    for block in iter(lambda: source.read(1024 * 1024), b""):
                        total += len(block)
                        require(total <= 1024**3, "candidate too large")
                        dest.write(block)
                    require(total == info.st_size, "candidate size changed")
            finally:
                os.close(root)
            snapshot.chmod(0o400)
            require(digest(snapshot) == args.approved_apk_sha256, "candidate hash mismatch")
            check_target()
            packages = command("shell", "pm", "list", "packages").splitlines()
            require("package:" + PACKAGE not in packages, "candidate already installed")
            # No replacement, downgrade, permission grants or uninstall.
            require(command("install", str(snapshot)) == "Success", "installation not confirmed")
            installed = True
            check_target()
            paths = command("shell", "pm", "path", PACKAGE).splitlines()
            require(len(paths) == 1 and re.fullmatch(
                r"package:/data/app/[A-Za-z0-9._=~/-]+/base\.apk", paths[0]),
                "unexpected installed APK path or split APK")
            installed_apk = work / "installed.apk"
            command("pull", paths[0][len("package:"):], str(installed_apk))
            require(digest(installed_apk) == args.approved_apk_sha256,
                    "installed binary differs from approved APK")
            check_target()
            launch = command("shell", "am", "start", "-W", "-a",
                             "android.intent.action.MAIN", "-c",
                             "android.intent.category.LAUNCHER", "-p", PACKAGE)
            require("Status: ok" in launch.splitlines() and
                    any(line.strip().startswith("Activity: " + PACKAGE + "/")
                        for line in launch.splitlines()), "launch not confirmed")
            require(re.fullmatch(r"[0-9]+(?: [0-9]+)*",
                                command("shell", "pidof", PACKAGE)),
                    "application process not detected")
            check_target()
            print("PASS: same-binary emulator installation and initial launch only.")
            print("APK SHA-256:", args.approved_apk_sha256)
            print("Revision:", args.reviewed_revision)
            print("PENDING: functional UI, financial fixtures, restart and privacy acceptance.")
            print("Do not distribute. Dispose of the isolated AVD after evidence review.")
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        if installed:
            print("STOP: candidate may remain in disposable AVD; discard the AVD.", file=sys.stderr)
        parser.exit(1, "REJECT EMULATOR GATE: " + str(exc) + "\n")


if __name__ == "__main__":
    main()
