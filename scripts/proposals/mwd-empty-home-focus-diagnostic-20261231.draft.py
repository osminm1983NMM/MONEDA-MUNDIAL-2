"""INACTIVE targeted empty guest HOME navigation diagnostic; separate authorization required.
No Moneda Mundial build, APK, installation, UI suite or claim of runtime acceptance.
Do not execute directly: a separately pinned isolated launcher is required.
"""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time

AUTH = "MWD_EMPTY_HOME_FOCUS_DIAGNOSTIC_AUTHORIZED"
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

def verify_radio_readonly(guard):
    """Recheck restrictions without toggling Settings after HOME navigation."""
    guard.verify_host_network()
    require(guard.shell("settings", "get", "global", "airplane_mode_on") == "1",
            "Airplane mode not proven")
    require(guard.shell("settings", "get", "global", "wifi_on") == "0",
            "Wi-Fi not proven disabled")
    phone = guard.shell("service", "check", "phone")
    require(phone in ("Service phone: found", "Service phone: not found"),
            "Unexpected phone service state")
    if phone == "Service phone: found":
        require(guard.shell("settings", "get", "global", "mobile_data") == "0",
                "Mobile data not proven disabled")
    require(not guard.package_is_present(), "Candidate must remain absent")
    guard.verify_host_network()

def focus_resolved_home(guard, home):
    # Only the independently resolved default HOME component is eligible.
    verify_radio_readonly(guard)
    rows = guard.shell("cmd", "package", "resolve-activity", "--brief",
                       "-a", "android.intent.action.MAIN", "-c",
                       "android.intent.category.HOME", timeout=30).splitlines()
    component = rows[-1].strip() if rows else ""
    match = re.fullmatch(r"([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)+)/[A-Za-z0-9_.$]+",
                         component)
    require(match is not None and match[1] == home and home != guard.PACKAGE,
            "Resolved HOME component changed")
    raw, rc = guard.adb("shell", "am", "start", "-W", "-a",
                        "android.intent.action.MAIN", "-c",
                        "android.intent.category.HOME", "-n", component,
                        timeout=45, check=False)
    status_ok = bool(re.search(r"^Status:\s*ok\s*$", raw, re.M | re.I))
    emit("MWD_EMPTY_HOME_INTENT", {"returncode": rc, "status_ok": status_ok})
    require(rc == 0 and status_ok, "HOME intent unsuccessful")
    # No raw window dump, resolved component, or device identifiers in logs.
    deadline = time.monotonic() + 120
    stable = 0
    for attempt in range(1, 5):
        if time.monotonic() >= deadline:
            break
        verify_radio_readonly(guard)
        focus = guard._window_focus_roles(home)
        ready = focus.get("window_focus") == "home" and focus.get("focused_app") == "home"
        stable = stable + 1 if ready else 0
        emit("MWD_EMPTY_HOME_FOCUS", {"attempt": attempt, "focus": focus,
                                      "stable_samples": stable})
        if stable == 2 and time.monotonic() <= deadline:
            return
        time.sleep(min(5, max(0, deadline - time.monotonic())))
    raise RuntimeError("Resolved HOME focus not established; no hierarchy attempt")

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
        focus_resolved_home(guard, home)
        assess(guard, "post_explicit_home_intent", home)
        for attempt in range(1, 4):
            verify_radio_readonly(guard)
            focus_before = guard._window_focus_roles(home)
            require(focus_before.get("window_focus") == "home" and
                    focus_before.get("focused_app") == "home", "HOME focus lost before dump")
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
            verify_radio_readonly(guard)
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
    print("MWD_EMPTY_HOME_FOCUS_DIAGNOSTIC_OK: clean focused HOME, no APK", flush=True)

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        # Report bounded classification rather than raw device output.
        print("MWD_GUEST_READINESS_BLOCKED: " + type(exc).__name__, file=sys.stderr, flush=True)
        sys.exit(1)
