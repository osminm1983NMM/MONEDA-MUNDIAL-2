#!/usr/bin/env python3
"""Draft interactive capture driver for the synthetic combined quote UI.

Only for a separately authorized, disposable, loopback-only Android emulator
with the exact separately approved APK already installed. No install, account,
network, or host permission changes. Never use a physical device.
"""
import argparse
import hashlib
import json
import os
import re
import runpy
import secrets
import subprocess
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path

PACKAGE = "com.monedamundial.app.offlinedemo"
REVISION = "3dba852b7baa502a59d37c95b643fb01465a690d"
REVIEW_BLOB = "584b385a0468c008a5101cc7b2de9a007ac184a7"
FIELD = "Importe ficticio en dólares"
STATES = (("initial", "100.00"), ("fraction", "1.01"),
          ("invalid", "1.001"), ("recovery", "2"),
          ("maximum", "1000.00"), ("restart", "100.00"))
TOP = "Moneda Mundial 2.0"
BOTTOM = "Sin conexión financiera, sin persistencia y sin comprobantes de pago reales."

def require(ok, msg):
    if not ok:
        raise ValueError(msg)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def git_blob(data):
    return hashlib.sha1(("blob %d\0" % len(data)).encode("ascii") + data).hexdigest()

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("authorization", choices=["MWD_COMBINED_UI_INTERACTION_AUTHORIZED"])
    p.add_argument("--revision", required=True, choices=[REVISION])
    p.add_argument("--apk-sha256", required=True)
    p.add_argument("--signer-sha256", required=True)
    p.add_argument("--adb", type=Path, required=True)
    p.add_argument("--apksigner", type=Path, required=True)
    p.add_argument("--serial", required=True)
    p.add_argument("--evidence-dir", type=Path, required=True)
    p.add_argument("--confirm-disposable-isolated-emulator", action="store_true", required=True)
    a = p.parse_args()
    try:
        require(os.geteuid() != 0 and not Path("/dev/bus/usb").exists(), "nonroot/no USB required")
        require(set(os.listdir("/sys/class/net")) == {"lo"}, "loopback-only host namespace required")
        for value in (a.apk_sha256, a.signer_sha256):
            require(re.fullmatch(r"[a-f0-9]{64}", value), "invalid binary digest")
        require(re.fullmatch(r"emulator-[0-9]{4,5}", a.serial), "emulator serial required")
        for tool, name in ((a.adb, "adb"), (a.apksigner, "apksigner")):
            require(tool.is_absolute() and tool.name == name and os.access(tool, os.X_OK),
                    "trusted SDK executable required")
        require(a.evidence_dir.is_absolute() and a.evidence_dir.parent.is_dir(), "invalid evidence path")
        review_path = Path(__file__).with_name("review-mwd-combined-quote-ui.manual.py")
        require(review_path.is_file() and not review_path.is_symlink(), "review contract unavailable")
        require(git_blob(review_path.read_bytes()) == REVIEW_BLOB, "review contract differs")
        reviewer = runpy.run_path(str(review_path))
        require(reviewer["REVISION"] == REVISION and reviewer["PACKAGE"] == PACKAGE, "review revision mismatch")
        env = {"PATH": os.defpath, "HOME": str(Path.home()), "LC_ALL": "C.UTF-8",
               "ANDROID_ADB_SERVER_PORT": "5037"}
        if os.environ.get("JAVA_HOME"):
            env["JAVA_HOME"] = os.environ["JAVA_HOME"]
        with tempfile.TemporaryDirectory(prefix="mwd-quote-interaction-") as tmp:
            def run(*args, binary=False, timeout=45, allowed=(0,)):
                res = subprocess.run([str(x) for x in args], env=env, cwd=tmp,
                                     stdin=subprocess.DEVNULL, capture_output=True, timeout=timeout)
                require(res.returncode in allowed, "SDK command failed")
                return res.stdout if binary else res.stdout.decode("utf-8").strip()

            def adb(*args, **kw):
                return run(a.adb, "-P", "5037", "-s", a.serial, *args, **kw)

            def target():
                require(set(os.listdir("/sys/class/net")) == {"lo"} and
                        not Path("/dev/bus/usb").exists(), "isolation changed")
                rows = [x.split() for x in run(a.adb, "-P", "5037", "devices").splitlines()[1:] if x.strip()]
                require(rows == [[a.serial, "device"]], "one online emulator required")
                require(adb("shell", "getprop", "ro.kernel.qemu") == "1", "not an emulator")
                require(adb("shell", "getprop", "sys.boot_completed") == "1", "boot incomplete")
                for key, value in (("airplane_mode_on", "1"), ("wifi_on", "0"), ("mobile_data", "0")):
                    require(adb("shell", "settings", "get", "global", key) == value,
                            "radio isolation not confirmed")
                require(adb("shell", "getprop", "ro.build.version.sdk") == "34", "API 34 required")

            def foreground():
                target()
                dump = adb("shell", "dumpsys", "activity", "activities")
                lines = [x for x in dump.splitlines() if re.search(r"\btopResumedActivity\s*[:=]", x)]
                if not lines:
                    lines = [x for x in dump.splitlines() if re.search(r"\bmResumedActivity\s*[:=]", x)]
                require(len(lines) == 1 and re.search(r"\bu\d+\s+" + re.escape(PACKAGE) + r"/", lines[0]),
                        "candidate is not foreground")

            def installed_digest():
                target()
                paths = adb("shell", "pm", "path", PACKAGE).splitlines()
                require(len(paths) == 1 and re.fullmatch(r"package:/data/app/[A-Za-z0-9._=~/-]+/base\.apk", paths[0]),
                        "unexpected installed APK")
                path = paths[0][8:]
                require(not any(x in (".", "..") for x in path.split("/")), "invalid package path")
                local = Path(tmp) / "installed.apk"
                if local.exists():
                    local.unlink()
                adb("pull", path, local)
                require(local.is_file() and 0 < local.stat().st_size <= 128 * 1024 * 1024, "invalid APK size")
                require(digest(local.read_bytes()) == a.apk_sha256, "installed APK digest mismatch")
                sig = run(a.apksigner, "verify", "--verbose", "--print-certs", local)
                require("Verifies" in sig.splitlines() and "Number of signers: 1" in sig.splitlines(), "signature mismatch")
                for scheme in (2, 3):
                    require(re.search(r"(?m)^Verified using v%d scheme .*: true$" % scheme, sig), "signature scheme absent")
                require(set(re.findall(r"(?im)^.*certificate SHA-256 digest: ([a-f0-9]{64})$", sig))
                        == {a.signer_sha256}, "signer mismatch")

            def launch():
                target()
                out = adb("shell", "am", "start", "-W", "-a", "android.intent.action.MAIN",
                          "-c", "android.intent.category.LAUNCHER", "-p", PACKAGE)
                require("Status: ok" in out.splitlines() and any(
                    x.strip().startswith("Activity: " + PACKAGE + "/") for x in out.splitlines()),
                    "launch not confirmed")
                time.sleep(2)
                foreground()

            def geometry():
                foreground()
                sizes = adb("shell", "wm", "size").splitlines()
                require(1 <= len(sizes) <= 2, "ambiguous geometry")
                m = re.fullmatch(r"(?:Physical|Override) size: (\d+)x(\d+)", sizes[-1])
                require(m is not None, "unrecognized geometry")
                w, h = map(int, m.groups())
                require(240 <= w <= 4096 and 320 <= h <= 4096 and h > w, "portrait geometry required")
                return w, h

            def capture():
                foreground()
                remote = "/data/local/tmp/mwd-quote-" + secrets.token_hex(16) + ".xml"
                try:
                    adb("shell", "uiautomator", "dump", remote)
                    raw = adb("exec-out", "cat", remote, binary=True)
                finally:
                    target()
                    adb("shell", "rm", "-f", remote)
                require(0 < len(raw) <= 2 * 1024 * 1024 and not re.search(br"<!\s*(DOCTYPE|ENTITY)", raw, re.I),
                        "invalid hierarchy")
                root = ET.fromstring(raw)
                require(root.tag == "hierarchy", "invalid UI root")
                nodes = list(root.iter("node"))
                require(0 < len(nodes) <= 5000, "invalid UI node count")
                return raw, [n for n in nodes if n.get("package") == PACKAGE]

            def labels(nodes):
                return {n.get("text", "") for n in nodes}

            def swipe(down):
                w, h = geometry()
                y1, y2 = (h//4, h*3//4) if down else (h*3//4, h//4)
                adb("shell", "input", "swipe", str(w//2), str(y1), str(w//2), str(y2), "450")
                time.sleep(0.8)

            def top():
                for _ in range(12):
                    _, nodes = capture()
                    if {TOP, "DEMO — SIN DINERO REAL"} <= labels(nodes):
                        return
                    swipe(True)
                raise ValueError("top of DEMO not reached")

            def field(nodes):
                edits = [n for n in nodes if n.get("class", "").endswith("EditText")]
                require(len(edits) <= 1, "multiple editable controls")
                if not edits:
                    return None
                n = edits[0]
                require(n.get("content-desc") == FIELD and n.get("password") == "false",
                        "unexpected edit control")
                return n

            def edit(old, new):
                require(old in {x[1] for x in STATES} and new in {x[1] for x in STATES}, "nonfixture input")
                top()
                for _ in range(12):
                    _, nodes = capture()
                    n = field(nodes)
                    if n is not None:
                        require(n.get("text") == old, "previous amount mismatch")
                        m = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", n.get("bounds", ""))
                        require(m is not None, "missing field bounds")
                        x1, y1, x2, y2 = map(int, m.groups())
                        w, h = geometry()
                        require(0 <= x1 < x2 <= w and 0 <= y1 < y2 <= h, "invalid field bounds")
                        adb("shell", "input", "tap", str((x1+x2)//2), str((y1+y2)//2))
                        time.sleep(1)
                        _, focused = capture()
                        q = field(focused)
                        require(q is not None and q.get("focused") == "true" and q.get("text") == old,
                                "input focus not established")
                        adb("shell", "input", "keyevent", "KEYCODE_MOVE_END")
                        for _ in old:
                            foreground()
                            adb("shell", "input", "keyevent", "KEYCODE_DEL")
                        foreground()
                        adb("shell", "input", "text", new)
                        time.sleep(1)
                        _, changed = capture()
                        q = field(changed)
                        require(q is not None and q.get("text") == new, "new input not confirmed")
                        ime = adb("shell", "dumpsys", "input_method")
                        if re.search(r"\bmInputShown=true\b", ime):
                            foreground()
                            adb("shell", "input", "keyevent", "KEYCODE_BACK")
                            time.sleep(1)
                            foreground()
                        return
                    swipe(False)
                raise ValueError("amount field not found")

            def review_phase(phase):
                top()
                items = []
                for i in range(12):
                    raw, nodes = capture()
                    path = a.evidence_dir / ("%s-%02d.xml" % (phase, i))
                    with path.open("xb") as f:
                        f.write(raw)
                    w, h = geometry()
                    png = adb("exec-out", "screencap", "-p", binary=True)
                    require(33 <= len(png) <= 32*1024*1024 and png[:8] == b"\x89PNG\r\n\x1a\n",
                            "invalid screenshot")
                    require(png[12:16] == b"IHDR" and
                            (int.from_bytes(png[16:20], "big"), int.from_bytes(png[20:24], "big")) == (w,h),
                            "screenshot geometry mismatch")
                    raw_after, _ = capture()
                    require(raw_after == raw, "hierarchy changed during screenshot")
                    shot = a.evidence_dir / ("%s-%02d.png" % (phase, i))
                    with shot.open("xb") as f:
                        f.write(png)
                    items.append((str(path), digest(raw)))
                    evidence.append({"phase": phase, "index": i, "xml": path.name,
                                     "xml_sha256": digest(raw), "png": shot.name,
                                     "png_sha256": digest(png), "width": w, "height": h})
                    print(phase, i, "XML SHA256", digest(raw), "PNG SHA256", digest(png))
                    if BOTTOM in labels(nodes):
                        break
                    swipe(False)
                count = reviewer["review_phase"](phase, items, used)
                print(phase, "structural labels verified:", count)
                require(PACKAGE not in adb("logcat", "-b", "crash", "-d", "-v", "threadtime"),
                        "candidate crash-buffer entry; inspect privately")

            installed_digest()
            os.umask(0o077)
            a.evidence_dir.mkdir(mode=0o700, exist_ok=False)
            used = set()
            evidence = []
            # Start a clean process. Do not clear app storage or modify settings.
            adb("shell", "am", "force-stop", PACKAGE)
            launch()
            review_phase("initial")
            old = "100.00"
            for phase, new in STATES[1:-1]:
                edit(old, new)
                review_phase(phase)
                old = new
            foreground()
            adb("shell", "am", "force-stop", PACKAGE)
            require(not adb("shell", "pidof", PACKAGE, allowed=(0, 1)), "process stop not verified")
            launch()
            review_phase("restart")
            installed_digest()
            manifest = {"revision": REVISION, "apk_sha256": a.apk_sha256,
                        "signer_sha256": a.signer_sha256, "review_blob": REVIEW_BLOB,
                        "status": "STRUCTURAL_INTERACTION_CHECKS_COMPLETE",
                        "captures": evidence, "independent_acceptance": False}
            require({x["phase"] for x in evidence} == {x[0] for x in STATES},
                    "incomplete phase manifest")
            for entry in evidence:
                for kind in ("xml", "png"):
                    f = a.evidence_dir / entry[kind]
                    require(f.is_file() and not f.is_symlink() and
                            digest(f.read_bytes()) == entry[kind+"_sha256"],
                            "capture changed before manifest")
            encoded = (json.dumps(manifest, sort_keys=True, indent=2) + "\n").encode("utf-8")
            with (a.evidence_dir / "capture-manifest.json").open("xb") as f:
                f.write(encoded)
            print("Private capture manifest SHA256:", digest(encoded))
            print("PASS: six interactive fixture states and same installed APK digest.")
            print("PENDING: independent screenshot, ANR, capture provenance and runtime acceptance review.")
    except (OSError, ValueError, subprocess.SubprocessError, ET.ParseError) as exc:
        p.exit(1, "STOP: " + str(exc) + "\n")

if __name__ == "__main__":
    main()
