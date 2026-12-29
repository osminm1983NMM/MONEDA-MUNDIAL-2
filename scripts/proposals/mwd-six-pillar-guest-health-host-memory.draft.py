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

# Draft integration; existing pinned workflow remains unchanged.
from importlib.machinery import SourceFileLoader

AUTH = "MWD_SIX_PILLAR_GUEST_HEALTH_DIAGNOSTIC_AUTHORIZED"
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
    for name in ("activity", "window", "accessibility"):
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

def load_host_memory():
    path = Path(__file__).with_name("mwd-host-memory-evidence.draft.py")
    loader = SourceFileLoader("mwd_host_memory", str(path))
    spec = importlib.util.spec_from_loader(loader.name, loader)
    module = importlib.util.module_from_spec(spec)
    loader.exec_module(module)
    return module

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
    require(not guard.package_is_present(), "Moneda Mundial must be absent")
    guard.verify_disconnected_avd()
    home = guard._resolved_home_package()
    host_memory = load_host_memory()
    passed = False
    try:
        emit("MWD_GUEST_HEALTH_INITIAL", {"memory":memory(guard),
             "services":service_state(guard),"focus":guard._window_focus_roles(home),
             "events":event_evidence(guard)})
        deadline = time.monotonic()+150
        # Wait for real WindowManager focus, without tapping or dismissing
        # dialogs. A null focus does not by itself prove an application bug.
        for attempt in range(1, 7):
            if time.monotonic() >= deadline:
                break
            guard.verify_host_network()
            focus = guard._window_focus_roles(home)
            emit("MWD_GUEST_HEALTH_FOCUS_POLL", {"attempt":attempt,**focus})
            if focus["window_focus"] == "home" and focus["focused_app"] == "home":
                break
            time.sleep(min(5,max(0,deadline-time.monotonic())))
        # Reproduce the same hierarchy request at most three times, collecting
        # memory and process-termination signals around it. No installation.
        for attempt in range(1, 4):
            guard.verify_host_network()
            require(not guard.package_is_present(), "Moneda Mundial unexpectedly present")
            host_before = host_memory.snapshot()
            before = memory(guard)
            evidence = {"attempt":attempt}
            ready = False
            try:
                root = guard.dump(attempts=1,deadline=time.monotonic()+55,evidence=evidence)
                roles = guard._ui_roles(root,home)
                evidence["package_roles"] = roles
                visible_home = any(n.get("package")==home and guard.bounds(n)
                                   for n in root.iter("node"))
                ready = bool(visible_home and set(roles)<={"home","system_ui","empty"})
            except (RuntimeError, subprocess.TimeoutExpired):
                pass
            evidence["fresh_home_visible"] = ready
            evidence["memory_before"] = before
            evidence["memory_after"] = memory(guard)
            host_after = host_memory.snapshot()
            evidence["host_memory_before"] = host_before
            evidence["host_memory_after"] = host_after
            evidence["host_memory_event_delta"] = host_memory.event_delta(host_before, host_after)
            evidence["focus"] = guard._window_focus_roles(home)
            evidence["events"] = event_evidence(guard)
            emit("MWD_GUEST_HEALTH_DUMP", evidence)
            if ready:
                passed = True
                break
            if attempt < 3:
                time.sleep(5)
    finally:
        guard.verify_host_network()
        guard.shell("rm","-f",guard.UI_XML,check=False)
        require(not guard.package_is_present(), "Moneda Mundial must remain absent")
        guard.verify_host_network()
        print("MWD_GUEST_HEALTH_NO_APK: no build, installation or app tests",flush=True)
    require(passed,"Clean HOME hierarchy unavailable; guest-only diagnosis blocked")
    print("MWD_GUEST_HEALTH_HOME_OK: clean HOME hierarchy without APK",flush=True)

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("MWD_GUEST_HEALTH_BLOCKED: " + str(exc),file=sys.stderr,flush=True)
        sys.exit(1)
