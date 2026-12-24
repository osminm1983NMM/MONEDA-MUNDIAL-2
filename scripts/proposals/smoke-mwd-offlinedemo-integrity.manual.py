#!/usr/bin/env python3
"""Draft, unexecuted. Only for a separately authorized disposable, externally
network-isolated emulator session; never for a physical phone. No financial
operations. This gate is not functional UI acceptance or capture provenance.
"""
import argparse
import hashlib
import os
from pathlib import Path
import re
import runpy
import secrets
import time
import zipfile
import stat
import subprocess
import tempfile
import xml.etree.ElementTree as ET

PACKAGE = "com.monedamundial.app.offlinedemo"
REVISION = "e2829b5ee609e973597358020b13b5e1ec6ba93c"
NS = "{http://schemas.android.com/apk/res/android}"
PERMISSIONS = {"android.permission.VIBRATE",
               PACKAGE + ".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"}
LIMIT = 128 * 1024 * 1024

def require(ok, reason):
    if not ok:
        raise ValueError(reason)

def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("authorization", choices=["MWD_OFFLINE_INTEGRITY_EMULATOR_AUTHORIZED"])
    p.add_argument("--revision", required=True, choices=[REVISION])
    p.add_argument("--apk", required=True, type=Path)
    p.add_argument("--apk-sha256", required=True)
    p.add_argument("--signer-sha256", required=True)
    p.add_argument("--serial", required=True)
    p.add_argument("--evidence-dir", required=True, type=Path,
                   help="new private directory inside the disposable session; never publish raw dumps")
    p.add_argument("--adb", required=True, type=Path)
    p.add_argument("--apksigner", required=True, type=Path)
    p.add_argument("--apkanalyzer", required=True, type=Path)
    p.add_argument("--confirm-disposable-isolated-vm", required=True, action="store_true")
    a = p.parse_args()
    installed = False
    try:
        for digest in (a.apk_sha256, a.signer_sha256):
            require(re.fullmatch(r"[a-f0-9]{64}", digest), "invalid SHA-256")
        require(re.fullmatch(r"emulator-[0-9]{4,5}", a.serial), "emulator serial required")
        for tool, name in ((a.adb, "adb"), (a.apksigner, "apksigner"), (a.apkanalyzer, "apkanalyzer")):
            require(tool.is_absolute() and tool.name == name and os.access(tool, os.X_OK),
                    "trusted absolute SDK tool required")
        require(a.evidence_dir.is_absolute() and a.evidence_dir.parent.is_dir(),
                "absolute evidence path with existing parent required")
        review = runpy.run_path(str(Path(__file__).with_name(
            "review-mwd-offlinedemo-integrity-ui.manual.py")))
        require(review["PACKAGE"] == PACKAGE and review["REVISION"] == REVISION
                and len(review["REQUIRED"]) == 22, "mismatched reviewed UI contract")
        # Operator must verify external isolation independently. ADB checks below
        # cannot establish network namespace, runner trust or actual build provenance.
        env = {"PATH": os.defpath, "HOME": str(Path.home()), "LC_ALL": "C"}
        if os.environ.get("JAVA_HOME"):
            env["JAVA_HOME"] = os.environ["JAVA_HOME"]
        with tempfile.TemporaryDirectory(prefix="mwd-offline-smoke-") as directory:
            work = Path(directory)
            def run(*cmd, timeout=120):
                r = subprocess.run([str(x) for x in cmd], cwd=work, env=env,
                    stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=timeout)
                require(r.returncode == 0, "command failed: " + Path(str(cmd[0])).name)
                return r.stdout.strip()
            def adb(*args):
                return run(a.adb, "-s", a.serial, *args)
            def target():
                rows = [line.split() for line in run(a.adb, "devices").splitlines()[1:] if line.strip()]
                require(rows == [[a.serial, "device"]], "exactly one online emulator required")
                require(adb("shell", "getprop", "ro.kernel.qemu") == "1", "not QEMU")
                require(adb("shell", "getprop", "sys.boot_completed") == "1", "not booted")
                for key, expected in (("airplane_mode_on", "1"), ("wifi_on", "0"), ("mobile_data", "0")):
                    require(adb("shell", "settings", "get", "global", key) == expected,
                            "radio isolation check failed: " + key)
                abi = adb("shell", "getprop", "ro.product.cpu.abi")
                require(abi in ("arm64-v8a", "x86_64"), "unsupported emulator ABI")
                return abi
            def package_present():
                return "package:" + PACKAGE in adb("shell", "pm", "list", "packages").splitlines()
            def foreground():
                # Prefer top-resumed activity; fall back only if the newer field is absent.
                dump = adb("shell", "dumpsys", "activity", "activities")
                lines = [x for x in dump.splitlines() if re.search(r"\btopResumedActivity\s*[:=]", x)]
                if not lines:
                    lines = [x for x in dump.splitlines() if re.search(r"\bmResumedActivity\s*[:=]", x)]
                require(len(lines) == 1, "ambiguous or missing resumed activity")
                require(re.search(r"\bu[0-9]+\s+" + re.escape(PACKAGE) + r"/[^\s}]+", lines[0]),
                        "candidate not in foreground")
            def crash_buffer():
                # Fail conservatively on candidate-related crash-buffer entries.
                # A clean buffer is not proof of absence of all crashes or ANRs.
                dump = adb("logcat", "-b", "crash", "-d", "-v", "threadtime")
                require(not re.search(r"(?<![A-Za-z0-9_.])" + re.escape(PACKAGE)
                                      + r"(?![A-Za-z0-9_.])", dump),
                        "candidate-related crash buffer entry; independent review required")
            def capture_phase(phase):
                # Capture only in the verified disposable emulator, with bounded swipes.
                # Preserve raw XML locally so an independent reviewer can replay the check.
                target()
                foreground()
                sizes = adb("shell", "wm", "size").splitlines()
                require(1 <= len(sizes) <= 2, "ambiguous display size")
                m = re.fullmatch(r"(?:Physical|Override) size: (\d+)x(\d+)", sizes[-1])
                require(m, "unrecognized display size")
                w, h = map(int, m.groups())
                require(240 <= w <= 4096 and 320 <= h <= 4096 and h > w,
                        "unsupported portrait display geometry")
                required = review["REQUIRED"]
                seen = set()
                for index in range(12):
                    target()
                    foreground()
                    name = "/data/local/tmp/mwd-ui-" + secrets.token_hex(16) + ".xml"
                    try:
                        adb("shell", "uiautomator", "dump", name)
                        result = subprocess.run(
                            [str(a.adb), "-s", a.serial, "exec-out", "cat", name],
                            cwd=work, env=env, stdin=subprocess.DEVNULL,
                            capture_output=True, timeout=30)
                        require(result.returncode == 0, "UI capture read failed")
                        data = result.stdout
                        labels = review["inspect_bytes"](data, require_bounds=True)
                        if index == 0:
                            require({"Moneda Mundial 2.0", "DEMO — SIN DINERO REAL"} <= labels,
                                    "missing initial DEMO identity")
                        target()
                        foreground()
                        destination = a.evidence_dir / ("%s-%02d.xml" % (phase, index + 1))
                        with destination.open("xb") as handle:
                            handle.write(data)
                        destination.chmod(0o600)
                        seen.update(labels)
                        print(phase, index + 1, "raw UI SHA-256:", sha(destination),
                              "coverage:", len(seen), "/", len(required))
                    finally:
                        adb("shell", "rm", "-f", name)
                    if seen == required:
                        return
                    if index < 11:
                        target()
                        foreground()
                        adb("shell", "input", "swipe", str(w // 2), str(h * 3 // 4),
                            str(w // 2), str(h // 4), "450")
                        time.sleep(1)
                require(seen == required, "incomplete 22-label coverage; inspect captures")
            def launch():
                target()
                out = adb("shell", "am", "start", "-W", "-a", "android.intent.action.MAIN",
                          "-c", "android.intent.category.LAUNCHER", "-p", PACKAGE)
                require("Status: ok" in out.splitlines() and any(
                    x.strip().startswith("Activity: " + PACKAGE + "/") for x in out.splitlines()),
                    "activity launch not confirmed")
                pid = adb("shell", "pidof", PACKAGE)
                require(re.fullmatch(r"[0-9]+", pid), "candidate main process absent or ambiguous")
                foreground()
                # Detect immediate process replacement or foreground loss after startup.
                time.sleep(3)
                target()
                require(adb("shell", "pidof", PACKAGE) == pid, "candidate process changed during observation")
                foreground()
                crash_buffer()
            # Copy only a bounded regular file, then validate the immutable session copy.
            fd = os.open(a.apk, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            snapshot = work / "candidate.apk"
            with os.fdopen(fd, "rb") as f, snapshot.open("xb") as out:
                info = os.fstat(f.fileno())
                require(stat.S_ISREG(info.st_mode) and 0 < info.st_size <= LIMIT, "invalid APK")
                data = f.read(LIMIT + 1)
                require(len(data) == info.st_size, "APK length changed")
                out.write(data)
            snapshot.chmod(0o400)
            require(sha(snapshot) == a.apk_sha256, "APK hash mismatch")
            sig = run(a.apksigner, "verify", "--verbose", "--print-certs", snapshot)
            lines = sig.splitlines()
            require("Verifies" in lines and "Number of signers: 1" in lines, "signer count")
            for scheme in (2, 3):
                require(any(re.fullmatch(r"Verified using v" + str(scheme) + r" scheme .*: true", x)
                            for x in lines), "required APK signature scheme absent")
            certs = re.findall(r"(?im)^.*certificate SHA-256 digest: ([a-f0-9]{64})$", sig)
            require(certs and set(certs) == {a.signer_sha256}, "certificate hash mismatch")
            raw = run(a.apkanalyzer, "manifest", "print", snapshot)
            require(not re.search(r"<!\s*(DOCTYPE|ENTITY)", raw, re.I), "unsafe manifest XML")
            manifest = ET.fromstring(raw)
            require(manifest.tag == "manifest" and manifest.get("package") == PACKAGE, "wrong package")
            app = manifest.find("application")
            require(app is not None and app.get(NS+"allowBackup") == "false"
                    and app.get(NS+"debuggable", "false") == "false", "unsafe application flags")
            actual = {x.get(NS+"name") for x in manifest if x.tag.startswith("uses-permission")}
            require(actual <= PERMISSIONS, "unexpected manifest permission")
            abi = target()
            with zipfile.ZipFile(snapshot) as apk:
                entries = apk.namelist()
                require(len(entries) == len(set(entries)), "duplicate APK entries")
                libs = [x for x in entries if re.fullmatch(r"lib/" + re.escape(abi) + r"/[^/]+\.so", x)]
                require(libs, "APK lacks native libraries for emulator ABI")
                require({"AndroidManifest.xml", "classes.dex"} <= set(entries), "APK missing core entries")
                machine = {"arm64-v8a": 183, "x86_64": 62}[abi]
                for name in libs:
                    with apk.open(name) as library:
                        header = library.read(64)
                    require(len(header) == 64 and header[:7] == b"\x7fELF\x02\x01\x01"
                            and int.from_bytes(header[18:20], "little") == machine,
                            "invalid native ELF ABI")
            require(not package_present(), "candidate already installed")
            a.evidence_dir.mkdir(mode=0o700, exist_ok=False)
            require(sha(snapshot) == a.apk_sha256, "pre-install digest mismatch")
            require(adb("install", snapshot) == "Success", "installation not confirmed")
            installed = True
            target()
            paths = adb("shell", "pm", "path", PACKAGE).splitlines()
            require(len(paths) == 1 and re.fullmatch(r"package:/data/app/[A-Za-z0-9._=~/-]+/base\.apk",
                                                    paths[0]), "unexpected installed APK path")
            remote_path = paths[0][len("package:"):]
            require(all(part not in (".", "..") for part in remote_path.split("/")), "unsafe installed APK path")
            installed_apk = work / "installed.apk"
            adb("pull", remote_path, installed_apk)
            require(sha(installed_apk) == a.apk_sha256, "installed binary differs")
            launch()
            capture_phase("initial")
            crash_buffer()
            # Force-stop then require process absence before the second launch.
            adb("shell", "am", "force-stop", PACKAGE)
            stopped = subprocess.run([str(a.adb), "-s", a.serial, "shell", "pidof", PACKAGE],
                cwd=work, env=env, capture_output=True, text=True, timeout=30)
            require(stopped.returncode == 1 and not stopped.stdout.strip(), "stop not confirmed")
            launch()
            capture_phase("restart")
            crash_buffer()
            print("PASS: same-binary install, ABI, initial launch and force-stop/relaunch with foreground, crash buffer and 22-label XML coverage in both phases.")
            print("Revision:", a.revision)
            print("APK SHA-256:", a.apk_sha256)
            print("Signer SHA-256:", a.signer_sha256)
            print("ABI:", adb("shell", "getprop", "ro.product.cpu.abi"))
            print("API:", adb("shell", "getprop", "ro.build.version.sdk"))
            print("PENDING: independent capture provenance, visual inspection and crash/ANR review. No distribution acceptance.")
            print("Discard disposable AVD. No distribution authorization.")
    except (OSError, ValueError, ET.ParseError, zipfile.BadZipFile, subprocess.SubprocessError) as exc:
        if installed:
            print("STOP: candidate may remain installed; discard disposable AVD.")
        p.exit(1, "REJECT: " + str(exc) + "\n")

if __name__ == "__main__":
    main()
