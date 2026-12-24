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
REVISION = "c73178c46383064a19448a3cea8822274f9726dd"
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
    p.add_argument("authorization", choices=["MWD_INTEGRATED_EMULATOR_AUTHORIZED"])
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
        require(os.geteuid() != 0, "non-root session required")
        require(not Path('/dev/bus/usb').exists(), "USB device access must be absent")
        for digest in (a.apk_sha256, a.signer_sha256):
            require(re.fullmatch(r"[a-f0-9]{64}", digest), "invalid SHA-256")
        require(re.fullmatch(r"emulator-[0-9]{4,5}", a.serial), "emulator serial required")
        for tool, name in ((a.adb, "adb"), (a.apksigner, "apksigner"), (a.apkanalyzer, "apkanalyzer")):
            require(tool.is_absolute() and tool.name == name and os.access(tool, os.X_OK),
                    "trusted absolute SDK tool required")
        require(a.evidence_dir.is_absolute() and a.evidence_dir.parent.is_dir(),
                "absolute evidence path with existing parent required")
        review_path = Path(__file__).with_name("review-mwd-integrated-ui.manual.py")
        require(not review_path.is_symlink() and review_path.is_file(),
                "review contract must be a regular file")
        require(review_path.read_bytes() == "#!/usr/bin/env python3\n\"\"\"Draft offline evidence reviewer for integrated Android DEMO.\nNo ADB, device access, installation, networking or financial operations.\nStructural XML checks are not proof of actual runtime, screenshots or provenance.\n\"\"\"\nimport argparse\nimport hashlib\nimport os\nimport re\nimport stat\nimport xml.etree.ElementTree as ET\nfrom pathlib import Path\n\nPACKAGE = \"com.monedamundial.app.offlinedemo\"\nREVISION = \"c73178c46383064a19448a3cea8822274f9726dd\"\nREQUIRED = frozenset((\n    \"Moneda Mundial 2.0\",\n    \"DEMO — SIN DINERO REAL\",\n    \"Remesas USD–HNL\",\n    \"DEMO — cotización ficticia; no es oferta ni comprobante de pago.\",\n    \"Neto histórico ficticio: USD 0.00\",\n    \"Desembolso histórico ficticio bruto: HNL 2500.00\",\n    \"Desembolso histórico HNL bruto; recuperación no verificada.\",\n    \"Moneda Mundial Digital\",\n    \"Cobertura aritmética ficticia: Suficiente\",\n    \"Redención pendiente simulada (centavos USD): 1000\",\n    \"Coin Wins — nombre provisional\",\n    \"Unidades reservadas ficticias: 100\",\n    \"DEMO — reservas, precio de mercado y emisión no verificados. Sin conversión ni fondos reales.\",\n    \"Sin conexión financiera, sin persistencia y sin comprobantes de pago reales.\",\n))\nLIMIT = 2 * 1024 * 1024\n\ndef require(condition, message):\n    if not condition:\n        raise ValueError(message)\n\ndef inspect_bytes(data):\n    require(isinstance(data, bytes) and 0 < len(data) <= LIMIT, \"invalid XML size\")\n    decoded = data.decode(\"utf-8\", errors=\"strict\")\n    require(not re.search(r\"<!\\s*(DOCTYPE|ENTITY)\", decoded, re.I), \"XML declaration forbidden\")\n    root = ET.fromstring(decoded)\n    require(root.tag == \"hierarchy\", \"invalid hierarchy\")\n    nodes = list(root.iter(\"node\"))\n    require(0 < len(nodes) <= 5000, \"invalid node count\")\n    labels = set()\n    for node in nodes:\n        if node.get(\"package\") != PACKAGE:\n            continue\n        klass = node.get(\"class\", \"\")\n        require(node.get(\"password\") == \"false\" and not klass.endswith(\n            (\"EditText\", \"Button\", \"CheckBox\", \"Switch\", \"RadioButton\")), \"unexpected sensitive or interactive control\")\n        require(node.get(\"clickable\") == \"false\" and node.get(\"long-clickable\") == \"false\",\n                \"unexpected interactive node\")\n        for attr in (\"text\", \"content-desc\"):\n            label = \" \".join(node.get(attr, \"\").split())\n            if not label:\n                continue\n            require(label in REQUIRED, \"unexpected candidate label or amount\")\n            bounds = re.fullmatch(r\"\\[(\\d{1,5}),(\\d{1,5})\\]\\[(\\d{1,5}),(\\d{1,5})\\]\", node.get(\"bounds\", \"\"))\n            require(bounds is not None, \"missing label bounds\")\n            x1, y1, x2, y2 = map(int, bounds.groups())\n            require(x2 > x1 and y2 > y1, \"empty label bounds\")\n            require(node.get(\"visible-to-user\", \"true\") == \"true\", \"invisible label\")\n            labels.add(label)\n    require(labels, \"no candidate labels\")\n    return labels\n\ndef read_capture(path, expected):\n    require(re.fullmatch(r\"[a-f0-9]{64}\", expected), \"invalid reviewed capture digest\")\n    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)\n    with os.fdopen(fd, \"rb\") as stream:\n        info = os.fstat(stream.fileno())\n        require(stat.S_ISREG(info.st_mode) and 0 < info.st_size <= LIMIT, \"invalid capture file\")\n        data = stream.read(LIMIT + 1)\n    require(len(data) == info.st_size, \"capture length changed\")\n    require(hashlib.sha256(data).hexdigest() == expected, \"capture digest mismatch\")\n    return (info.st_dev, info.st_ino), inspect_bytes(data)\n\ndef review_phase(specs, used):\n    require(1 <= len(specs) <= 12, \"provide 1 to 12 captures per phase\")\n    all_labels = set()\n    for index, (path, digest) in enumerate(specs):\n        identity, labels = read_capture(Path(path), digest)\n        require(identity not in used, \"capture file reused\")\n        used.add(identity)\n        if index == 0:\n            require({\"Moneda Mundial 2.0\", \"DEMO — SIN DINERO REAL\"} <= labels, \"missing initial DEMO identity\")\n        all_labels.update(labels)\n    require(all_labels == REQUIRED, \"incomplete 14-label coverage\")\n    return len(all_labels)\n\ndef main():\n    parser = argparse.ArgumentParser(description=__doc__)\n    parser.add_argument(\"authorization\", choices=[\"MWD_INTEGRATED_UI_REVIEW_AUTHORIZED\"])\n    parser.add_argument(\"--initial\", action=\"append\", nargs=2, metavar=(\"XML\", \"SHA256\"), required=True)\n    parser.add_argument(\"--restart\", action=\"append\", nargs=2, metavar=(\"XML\", \"SHA256\"), required=True)\n    parser.add_argument(\"--reviewed-revision\", choices=[REVISION], required=True)\n    parser.add_argument(\"--reviewed-apk-sha256\", required=True)\n    parser.add_argument(\"--reviewed-signer-sha256\", required=True)\n    args = parser.parse_args()\n    try:\n        for digest in (args.reviewed_apk_sha256, args.reviewed_signer_sha256):\n            require(re.fullmatch(r\"[a-f0-9]{64}\", digest), \"invalid declared binary or signer digest\")\n        used = set()\n        initial = review_phase(args.initial, used)\n        restart = review_phase(args.restart, used)\n        print(\"PASS: structural XML label coverage only:\", initial, restart)\n        print(\"Declared revision:\", args.reviewed_revision)\n        print(\"Declared APK SHA-256:\", args.reviewed_apk_sha256)\n        print(\"Declared signer SHA-256:\", args.reviewed_signer_sha256)\n        print(\"PENDING: independent provenance, actual restart, screenshots, crash/ANR review, isolation and runtime acceptance.\")\n    except (ValueError, OSError, ET.ParseError):\n        parser.exit(1, \"REJECT UI EVIDENCE: invalid, unexpected or incomplete capture; inspect privately.\\n\")\n\nif __name__ == \"__main__\":\n    main()\n".encode("utf-8"),
                "review contract differs from frozen source")
        review = runpy.run_path(str(review_path))
        require(review["PACKAGE"] == PACKAGE and review["REVISION"] == REVISION
                and len(review["REQUIRED"]) == 14, "mismatched reviewed UI contract")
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
                        labels = review["inspect_bytes"](data)
                        if index == 0:
                            require({"Moneda Mundial 2.0", "DEMO — SIN DINERO REAL"} <= labels,
                                    "missing initial DEMO identity")
                        target()
                        foreground()
                        destination = a.evidence_dir / ("%s-%02d.xml" % (phase, index + 1))
                        with destination.open("xb") as handle:
                            handle.write(data)
                        destination.chmod(0o600)
                        # Screenshot only the authorized disposable emulator. Retain privately.
                        target()
                        foreground()
                        shot = subprocess.run([str(a.adb), "-s", a.serial, "exec-out", "screencap", "-p"],
                            cwd=work, env=env, stdin=subprocess.DEVNULL, capture_output=True, timeout=30)
                        png = shot.stdout
                        require(shot.returncode == 0 and 33 <= len(png) <= 32 * 1024 * 1024
                                and png[:8] == b"\x89PNG\r\n\x1a\n"
                                and png[12:16] == b"IHDR", "invalid screenshot")
                        require((int.from_bytes(png[16:20], "big"), int.from_bytes(png[20:24], "big")) == (w, h),
                                "screenshot geometry differs")
                        target()
                        foreground()
                        image_path = a.evidence_dir / ("%s-%02d.png" % (phase, index + 1))
                        with image_path.open("xb") as handle:
                            handle.write(png)
                        image_path.chmod(0o600)
                        print(phase, index + 1, "private screenshot SHA-256:", sha(image_path))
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
                require(seen == required, "incomplete 14-label coverage; inspect captures")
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
            print("PASS: same-binary install, ABI, initial launch and force-stop/relaunch with foreground, crash buffer and 14-label XML coverage in both phases.")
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
