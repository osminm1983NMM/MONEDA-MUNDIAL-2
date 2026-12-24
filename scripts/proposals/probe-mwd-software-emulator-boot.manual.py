#!/usr/bin/env python3
"""Draft: software-only Android boot feasibility, no APK installation.
Requires an administrator-approved disposable Linux host with an already
provisioned trusted SDK, no USB and a loopback-only network namespace.
No privilege changes, package downloads, or KVM access.
"""
import argparse
import os
from pathlib import Path
import platform
import signal
import socket
import subprocess
import tempfile
import time

IMAGE = "system-images;android-34;default;x86_64"
SERIAL = "emulator-5554"
ADB_PORT = 5037  # Default emulator discovery port; private namespace only.

def require(ok, reason):
    if not ok:
        raise ValueError(reason)

def boundary():
    require(platform.system() == "Linux" and platform.machine() == "x86_64", "x86_64 Linux required")
    require(os.geteuid() != 0, "nonroot required")
    require(not os.path.lexists("/dev/bus/usb"), "USB access must be absent")
    require(not os.access("/dev/kvm", os.R_OK | os.W_OK, effective_ids=True),
            "this gate is for a host without effective KVM access")
    interfaces = {line.split(":", 1)[0].strip() for line in
                  Path("/proc/net/dev").read_text().splitlines()[2:] if ":" in line}
    require(interfaces == {"lo"}, "loopback-only namespace required")

def free_ports():
    # Dedicated namespace is required; this is not a substitute for its isolation.
    for port in (ADB_PORT, 5554, 5555):
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", port))

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("authorization", choices=["MWD_SOFTWARE_BOOT_FEASIBILITY_AUTHORIZED"])
    p.add_argument("--sdk", type=Path, required=True)
    p.add_argument("--confirm-approved-disposable-host", action="store_true", required=True)
    a = p.parse_args()
    proc = None
    adb_started = False
    boot_verified = False
    try:
        boundary()
        free_ports()
        sdk = a.sdk.resolve(strict=True)
        require(a.sdk.is_absolute() and sdk.is_dir(), "trusted absolute SDK path required")
        emulator = sdk / "emulator/emulator"
        adb = sdk / "platform-tools/adb"
        avdmanager = sdk / "cmdline-tools/latest/bin/avdmanager"
        for tool in (emulator, adb, avdmanager):
            require(tool.is_file() and os.access(tool, os.X_OK), "preinstalled SDK tools required")
        image = sdk / "system-images/android-34/default/x86_64"
        require((image / "package.xml").is_file() and (image / "system.img").is_file(),
                "preinstalled API 34 AOSP image required")
        with tempfile.TemporaryDirectory(prefix="mwd-sw-boot-") as d:
            work = Path(d)
            home = work / "home"
            avds = work / "avds"
            home.mkdir()
            avds.mkdir()
            env = {"PATH": os.defpath, "HOME": str(home), "ANDROID_USER_HOME": str(home / ".android"),
                   "ANDROID_AVD_HOME": str(avds), "ANDROID_HOME": str(sdk),
                   "ANDROID_SDK_ROOT": str(sdk), "ANDROID_ADB_SERVER_PORT": str(ADB_PORT),
                   "LC_ALL": "C"}
            if os.environ.get("JAVA_HOME"):
                env["JAVA_HOME"] = os.environ["JAVA_HOME"]
            def run(*cmd, timeout=60, input=None):
                boundary()
                result = subprocess.run([str(x) for x in cmd], cwd=work, env=env, input=input,
                                        text=True, capture_output=True, timeout=timeout)
                require(result.returncode == 0, "SDK command failed: " + Path(str(cmd[0])).name)
                return result.stdout.strip()
            def adb_run(*args):
                return run(adb, "-P", str(ADB_PORT), *args, timeout=20)
            try:
                version = run(emulator, "-version").splitlines()
                require(bool(version), "emulator version unavailable")
                print("Emulator:", version[0], flush=True)
                run(avdmanager, "create", "avd", "-n", "mwd_software_probe", "-k", IMAGE,
                    "-p", avds / "mwd_software_probe.avd", input="no\n")
                adb_run("start-server")
                adb_started = True
                require(adb_run("devices").splitlines() == ["List of devices attached"],
                        "unexpected preexisting device")
                with (work / "emulator.log").open("wb") as log:
                    boundary()
                    proc = subprocess.Popen([str(emulator), "-avd", "mwd_software_probe",
                        "-port", "5554", "-accel", "off", "-gpu", "swiftshader",
                        "-no-window", "-no-audio", "-no-snapshot", "-no-boot-anim"],
                        cwd=work, env=env, stdin=subprocess.DEVNULL, stdout=log,
                        stderr=subprocess.STDOUT, start_new_session=True)
                    deadline = time.monotonic() + 900
                    while time.monotonic() < deadline:
                        boundary()
                        require(proc.poll() is None, "software emulator exited")
                        rows = [x.split() for x in adb_run("devices").splitlines()[1:] if x.strip()]
                        require(not rows or (len(rows) == 1 and rows[0][0] == SERIAL),
                                "unexpected device")
                        if rows == [[SERIAL, "device"]]:
                            if adb_run("-s", SERIAL, "shell", "getprop", "sys.boot_completed") == "1":
                                require(adb_run("-s", SERIAL, "shell", "getprop", "ro.kernel.qemu") == "1",
                                        "not emulator")
                                require(adb_run("-s", SERIAL, "shell", "getprop", "ro.product.cpu.abi") == "x86_64",
                                        "unexpected guest ABI")
                                require(adb_run("-s", SERIAL, "shell", "getprop", "ro.build.version.sdk") == "34",
                                        "unexpected guest API")
                                packages = adb_run("-s", SERIAL, "shell", "cmd", "package", "list", "packages", "android")
                                require("package:android" in packages.splitlines(), "Android package service not ready")
                                boundary()
                                boot_verified = True
                                break
                        time.sleep(5)
                    require(boot_verified, "software boot did not complete within bounded probe")
            finally:
                if proc is not None:
                    try:
                        os.killpg(proc.pid, signal.SIGTERM)
                        proc.wait(timeout=15)
                    except ProcessLookupError:
                        pass
                    except subprocess.TimeoutExpired:
                        os.killpg(proc.pid, signal.SIGKILL)
                        proc.wait()
                if adb_started:
                    try:
                        adb_run("kill-server")
                    except (OSError, ValueError, subprocess.SubprocessError):
                        raise ValueError("ADB cleanup not confirmed; discard disposable host")
                free_ports()
        require(boot_verified, "boot not verified")
        print("PASS: software-only Android boot and cleanup observed; no APK installed.")
        print("PENDING: separate app compilation/runtime authorization and independent host isolation review.")
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        p.exit(1, "BLOCKED: " + str(exc) + "\n")

if __name__ == "__main__":
    main()
