"""Inactive guest-only diagnosis: no Moneda Mundial build, APK, installation or UI suite."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time

AUTH = "MWD_GUEST_READINESS_3072_DIAGNOSTIC_AUTHORIZED"
GUARD_BLOB = "c509964f22ceafd02d8f59125586eb8c7d86ec01"

def require(condition, message):
    if not condition:
        raise RuntimeError(message)

def emit(marker, data):
    print(marker + " " + json.dumps(data, sort_keys=True), flush=True)

def load_guard(path):
    path = Path(path).resolve(strict=True)
    require(path.name == "mwd-six-pillar-host-runtime-foreground-owner.draft.py",
            "Unexpected guard file")
    raw = path.read_bytes()
    require(hashlib.sha1(("blob %d\0" % len(raw)).encode() + raw).hexdigest()
            == GUARD_BLOB, "Guard content changed")
    spec = importlib.util.spec_from_file_location("mwd_guest_guard", path)
    require(spec is not None and spec.loader is not None, "Guard unavailable")
    guard = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(guard)
    guard.SERIAL = os.environ.get("ANDROID_SERIAL", "")
    require(guard.SERIAL == "emulator-5554", "Physical or unexpected device forbidden")
    return guard

def memory(guard):
    result = {}
    try:
        raw = guard.shell("cat", "/proc/meminfo", timeout=20)
        for field in ("MemTotal", "MemAvailable", "SwapTotal", "SwapFree"):
            match = re.search(r"^" + field + r":\s+(\d+)\s+kB\s*$", raw, re.M)
            result[field + "_kib"] = int(match[1]) if match else None
    except (RuntimeError, subprocess.TimeoutExpired):
        result["unavailable"] = True
    return result

def service_state(guard):
    result = {}
    for name in ("activity", "window", "accessibility", "settings", "package"):
        try:
            value = guard.shell("service", "check", name, timeout=15)
            result[name] = value == "Service " + name + ": found"
        except (RuntimeError, subprocess.TimeoutExpired):
            result[name] = None
    try:
        result["boot_animation_stopped"] = (
            guard.shell("getprop", "init.svc.bootanim", timeout=15) == "stopped")
    except (RuntimeError, subprocess.TimeoutExpired):
        result["boot_animation_stopped"] = None
    return result

def event_evidence(guard):
    # Use only bounded, sanitized count/boolean signals, not raw guest logs,
    # application labels, process IDs, account names, or other guest content.
    result = {}
    for buf in ("events", "system"):
        try:
            raw, code = guard.adb("logcat", "-b", buf, "-d", "-t", "1000",
                                  timeout=35, check=False)
            if code != 0:
                result[buf] = {"available":False}
                continue
            rows = raw.splitlines()
            kill = [x for x in rows if re.search(r"am_kill|am_proc_died|lmkd|lowmemorykiller|killing|killed", x, re.I)]
            ui = [x for x in kill if re.search(r"uiautomator|com\.android\.commands\.uiautomator", x, re.I)]
            mem = [x for x in rows if re.search(r"lowmemorykiller|lmkd|memory pressure|out of memory", x, re.I)]
            result[buf] = {"available":True,"kill_marker_count":len(kill),
                           "uiautomator_kill_marker_count":len(ui),
                           "memory_pressure_marker_count":len(mem)}
        except (RuntimeError, subprocess.TimeoutExpired):
            result[buf] = {"available":False}
    return result

def assess(guard, stage, home=None):
    data = {"stage": stage, "memory": memory(guard),
            "services": service_state(guard), "events": event_evidence(guard)}
    if home is not None:
        try:
            data["focus"] = guard._window_focus_roles(home)
        except (RuntimeError, subprocess.TimeoutExpired):
            data["focus"] = None
    emit("MWD_GUEST_READINESS_SNAPSHOT", data)
    return data

def wait_services(guard):
    deadline = time.monotonic() + 300
    stable = 0
    for attempt in range(1, 13):
        if time.monotonic() >= deadline:
            break
        guard.verify_host_network()
        services = service_state(guard)
        all_ready = all(value is True for value in services.values())
        stable = stable + 1 if all_ready else 0
        emit("MWD_GUEST_READINESS_SERVICES", {"attempt": attempt,
             "services": services, "stable_samples": stable})
        if stable == 2 and time.monotonic() <= deadline:
            return
        time.sleep(min(5, max(0, deadline-time.monotonic())))
    raise RuntimeError("Android framework services did not stabilize")

def main():
    require(len(sys.argv) == 3 and sys.argv[1] == AUTH,
            "Separate guest-only authorization required")
    require(os.environ.get("GITHUB_ACTIONS") == "true" and
            os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted",
            "Disposable GitHub-hosted runner required")
    guard = load_guard(sys.argv[2])
    guard.verify_host_network()
    devices = guard.run("adb", "devices")[0].splitlines()[1:]
    require([row.split() for row in devices if row.strip()] ==
            [[guard.SERIAL, "device"]], "Exactly one emulator required")
    require(guard.shell("getprop", "ro.kernel.qemu") == "1", "Not an emulator")
    require(guard.shell("getprop", "ro.build.version.sdk") == "35", "Wrong API")
    require(guard.shell("getprop", "sys.boot_completed") == "1", "Not booted")
    require(guard.adb("emu","avd","name")[0].splitlines()[0] == guard.AVD,
            "Wrong AVD")
    passed = False
    absent_verified = False
    try:
        # The host boundary is already proven. Read framework evidence before
        # radio configuration can fail; the private network remains enforced.
        assess(guard, "pre_guest_restrictions")
        wait_services(guard)
        require(not guard.package_is_present(), "Moneda Mundial must be absent")
        absent_verified = True
        try:
            guard.verify_disconnected_avd()
        except (RuntimeError, subprocess.TimeoutExpired):
            # An isolation failure is never reclassified as a guest failure.
            guard.verify_host_network()
            assess(guard, "guest_restrictions_failed")
            raise RuntimeError("Guest radio restrictions not proven")
        home = guard._resolved_home_package()
        assess(guard, "post_guest_restrictions", home)
        for attempt in range(1, 4):
            guard.verify_host_network()
            require(not guard.package_is_present(), "Moneda Mundial unexpectedly present")
            evidence = {"attempt": attempt, "memory_before": memory(guard)}
            ready = False
            try:
                root = guard.dump(attempts=1, deadline=time.monotonic()+55,
                                  evidence=evidence)
                roles = guard._ui_roles(root,home)
                evidence["package_roles"] = roles
                focus = guard._window_focus_roles(home)
                evidence["focus"] = focus
                ready = (focus.get("window_focus") == "home" and
                         focus.get("focused_app") == "home" and
                         any(n.get("package") == home and guard.bounds(n)
                             for n in root.iter("node")) and
                         set(roles) <= {"home", "system_ui", "empty"})
            except (RuntimeError, subprocess.TimeoutExpired):
                pass
            evidence["fresh_home_visible"] = bool(ready)
            evidence["memory_after"] = memory(guard)
            evidence["events"] = event_evidence(guard)
            emit("MWD_GUEST_READINESS_DUMP", evidence)
            if ready:
                passed = True
                break
            if attempt < 3:
                time.sleep(5)
    finally:
        guard.verify_host_network()
        if absent_verified:
            guard.shell("rm", "-f", guard.UI_XML, check=False)
            require(not guard.package_is_present(), "Candidate absence not preserved")
        guard.verify_host_network()
        emit("MWD_GUEST_READINESS_NO_APK", {"absence_verified": absent_verified,
             "build_invoked": False, "install_invoked": False, "app_suite_invoked": False})
    require(passed, "Clean HOME hierarchy unavailable; diagnosis blocked")
    print("MWD_GUEST_READINESS_HOME_OK: clean focused HOME, no APK", flush=True)

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        # Report bounded classification rather than raw device output.
        print("MWD_GUEST_READINESS_BLOCKED: " + type(exc).__name__, file=sys.stderr, flush=True)
        sys.exit(1)
