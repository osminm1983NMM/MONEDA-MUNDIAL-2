"""INACTIVE empty Android framework / radio phase diagnostic; separate approval.
No HOME launch, UI hierarchy, Moneda Mundial build, package installation or UI test.
Use only an independently pinned, isolated disposable emulator launcher.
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

AUTH = "MWD_EMPTY_FRAMEWORK_RADIO_PHASE_DIAGNOSTIC_AUTHORIZED"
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

def assess(guard, stage):
    data = {"stage": stage, "memory": memory(guard),
            "services": service_state(guard), "events": event_evidence(guard)}
    emit("MWD_GUEST_READINESS_SNAPSHOT", data)
    return data

def identity(guard):
    # Never emit actual PIDs or raw system output. Require a single process.
    try:
        raw = guard.shell("pidof", "system_server", timeout=15).strip()
        boot = guard.shell("getprop", "sys.boot_completed", timeout=15)
        if re.fullmatch(r"[1-9][0-9]*", raw) and boot == "1":
            return raw
    except (RuntimeError, subprocess.TimeoutExpired):
        pass
    return None

def stable_framework(guard):
    # Two short samples were insufficient in previous run. Require a sustained
    # observation of the same system_server, not just an initial boot property.
    deadline = time.monotonic()+480
    stable = 0
    first = None
    last_identity = None
    for attempt in range(1,25):
        if time.monotonic() >= deadline:
            break
        guard.verify_host_network()
        before = identity(guard)
        services = service_state(guard)
        after = identity(guard)
        ready = before is not None and before == after and all(v is True for v in services.values())
        changed = last_identity is not None and before is not None and before != last_identity
        if ready and before == last_identity and first is not None:
            stable += 1
        elif ready:
            stable = 1
            first = time.monotonic()
        else:
            stable = 0
            first = None
        last_identity = after if ready else None
        age = int(time.monotonic()-first) if first is not None else 0
        emit("MWD_EMPTY_FRAMEWORK_STABILITY", {"attempt":attempt,"services":services,
             "identity_available":before is not None and after is not None,
             "identity_changed":changed or (before is not None and after is not None and before != after),
             "stable_samples":stable,"stable_seconds":age})
        if ready and stable >= 4 and age >= 45 and time.monotonic() <= deadline:
            return after
        time.sleep(min(10,max(0,deadline-time.monotonic())))
    raise RuntimeError("Framework stability not established")

def candidate_absence(guard):
    # A zero exit with unexpected text is not a package-list proof. Do not log
    # any installed package identifiers (only the boolean and bounded state).
    result = subprocess.run(["adb","-s",guard.SERIAL,"shell","pm","list","packages","-3"],
                            capture_output=True,text=True,encoding="utf-8",errors="strict",timeout=30)
    require(result.returncode==0 and not result.stderr.strip(), "Package list command failed")
    rows = result.stdout.splitlines()
    require(all(re.fullmatch(r"package:[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+", row)
                for row in rows), "Unexpected package-list output")
    require(guard.PACKAGE=="com.monedamundial.app.reconcilelab","Unexpected candidate package")
    return "package:"+guard.PACKAGE not in rows

def assert_framework(guard, expected, phase):
    # Observe each condition independently. No retries, no weakened guard,
    # no identity, package names or raw shell diagnostics written to logs.
    facts={"identity_before_available":None,"identity_before_matches":None,
           "services":None,"identity_after_available":None,"identity_after_matches":None,
           "candidate_absent":None,"host_pre_verified":False,"host_post_verified":False}
    condition="host_pre"
    try:
        guard.verify_host_network()
        facts["host_pre_verified"]=True
        condition="identity_before"
        before=identity(guard)
        facts["identity_before_available"]=before is not None
        facts["identity_before_matches"]=before == expected
        require(before == expected,"Framework identity before observation failed")
        condition="services"
        services=service_state(guard)
        facts["services"]=services
        require(all(v is True for v in services.values()),"Framework services unavailable")
        condition="identity_after"
        after=identity(guard)
        facts["identity_after_available"]=after is not None
        facts["identity_after_matches"]=after == expected
        require(after == expected,"Framework identity after observation failed")
        condition="package_absence"
        facts["candidate_absent"]=candidate_absence(guard)
        require(facts["candidate_absent"],"Candidate must remain absent")
        condition="host_post"
        guard.verify_host_network()
        facts["host_post_verified"]=True
    except Exception as exc:
        emit("MWD_EMPTY_FRAMEWORK_GUARD_PHASE",{"phase":phase,"passed":False,
             "failed_condition":condition,"error_type":type(exc).__name__,"facts":facts})
        raise
    emit("MWD_EMPTY_FRAMEWORK_GUARD_PHASE",{"phase":phase,"passed":True,
         "failed_condition":None,"error_type":None,"facts":facts})

def radio_step(guard, expected, label, args, accepted=None):
    # No arbitrary command input. Callers below provide fixed guest-only commands.
    assert_framework(guard, expected, "before_"+label)
    result = None
    flags = {"timeout":False,"broken_pipe":False,"service_missing":False,
             "permission_error":False, "other_error":False}
    try:
        result = subprocess.run(["adb","-s",guard.SERIAL,"shell",*args],
            capture_output=True,text=True,encoding="utf-8",errors="replace",timeout=30)
        combined=(result.stdout+"\n"+result.stderr).lower()
        flags["broken_pipe"]="broken pipe" in combined
        flags["service_missing"]=bool(re.search(r"can't find service|service .* not found|service not available",combined))
        # The literal service-check response for absent optional telephony is
        # acceptable only at the explicit phone lookup and not for other steps.
        if label=="phone_service" and result.stdout.strip()=="Service phone: not found":
            flags["service_missing"]=False
        flags["permission_error"]=bool(re.search(r"permission denial|securityexception|permission denied",combined))
        flags["other_error"]=bool(re.search(r"\bfailure\b|\bexception\b|\berror:\s",combined))
        ok=(result.returncode==0 and not any(flags.values()) and
            (accepted is None or result.stdout.strip() in accepted))
        emit("MWD_EMPTY_RADIO_STEP",{"step":label,"returncode":result.returncode,
             "expected_readback":None if accepted is None else result.stdout.strip() in accepted,
             "error_flags":flags,"passed":ok})
        require(ok,"Radio step failed: "+label)
    except subprocess.TimeoutExpired:
        flags["timeout"]=True
        emit("MWD_EMPTY_RADIO_STEP",{"step":label,"returncode":None,
             "expected_readback":False if accepted is not None else None,"error_flags":flags,"passed":False})
        raise RuntimeError("Radio step timeout")
    # Guard exceptions are not misreported as a second radio-command timeout.
    assert_framework(guard, expected, "after_"+label)
    return result.stdout.strip()


def diagnose_radio(guard, expected):
    radio_step(guard,expected,"enable_airplane",["cmd","connectivity","airplane-mode","enable"])
    radio_step(guard,expected,"disable_wifi",["svc","wifi","disable"])
    phone=radio_step(guard,expected,"phone_service",["service","check","phone"],
                     {"Service phone: found","Service phone: not found"})
    if phone=="Service phone: found":
        radio_step(guard,expected,"disable_mobile_data",["svc","data","disable"])
        radio_step(guard,expected,"mobile_data_readback",["settings","get","global","mobile_data"],{"0"})
    time.sleep(2)
    radio_step(guard,expected,"airplane_readback",["settings","get","global","airplane_mode_on"],{"1"})
    radio_step(guard,expected,"wifi_readback",["settings","get","global","wifi_on"],{"0"})
    assert_framework(guard, expected, "final_radio_readback")
    emit("MWD_EMPTY_RADIO_RESTRICTIONS_OK",{"airplane":True,"wifi_disabled":True,
         "phone_service":"present" if phone.endswith(": found") else "unavailable"})

def main():
    require(len(sys.argv)==3 and sys.argv[1]==AUTH,"Separate diagnostic approval required")
    require(os.environ.get("GITHUB_ACTIONS")=="true" and
            os.environ.get("RUNNER_ENVIRONMENT")=="github-hosted","Disposable runner required")
    guard=load_guard(sys.argv[2])
    guard.verify_host_network()
    devices=guard.run("adb","devices")[0].splitlines()[1:]
    require([r.split() for r in devices if r.strip()]==[[guard.SERIAL,"device"]],"Exactly one emulator required")
    require(guard.shell("getprop","ro.kernel.qemu")=="1","Not emulator")
    require(guard.shell("getprop","ro.build.version.sdk")=="35","Wrong API")
    require(guard.adb("emu","avd","name")[0].splitlines()[0]==guard.AVD,"Wrong AVD")
    absence=False
    try:
        assess(guard,"pre_framework_stability")
        expected=stable_framework(guard)
        assert_framework(guard, expected, "initial_candidate_absence")
        absence=True
        try:
            diagnose_radio(guard,expected)
        except (RuntimeError,subprocess.TimeoutExpired):
            guard.verify_host_network()
            assess(guard,"framework_or_radio_failure")
            raise
        assess(guard,"stable_radio_readback")
    finally:
        guard.verify_host_network()
        if absence:require(candidate_absence(guard),"Candidate absence not retained")
        emit("MWD_EMPTY_FRAMEWORK_NO_APK",{"absence_verified":absence,
          "home_invoked":False,"dump_invoked":False,"build_invoked":False,
          "install_invoked":False,"app_suite_invoked":False})
    print("MWD_EMPTY_FRAMEWORK_RADIO_OK: sustained framework and radio proof only",flush=True)

if __name__=="__main__":
    try:
        main()
    except Exception as exc:
        # Bounded error type. Per-condition bounded classification is emitted above.
        print("MWD_EMPTY_FRAMEWORK_RADIO_BLOCKED: "+type(exc).__name__,file=sys.stderr,flush=True)
        sys.exit(1)
