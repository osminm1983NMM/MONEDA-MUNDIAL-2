#!/usr/bin/env python3
"""Inactive host-side capacity/evidence observer. Never starts ADB or the emulator.
Runs outside the private mount namespace so the host cgroup tree remains visible.
Only numeric capacity, event counters and fixed classifications are logged.
"""
import json
import os
from pathlib import Path
import re
import signal
import sys
import time

ROOT = Path("/sys/fs/cgroup")
REQUIRED_BYTES = 6 * 1024**3  # 3 GiB guest plus 3 GiB minimum headroom
EVENTS = ("oom", "oom_kill", "max", "high")
STOP = False

def read(path):
    try:
        with path.open("r", encoding="ascii") as source:
            return source.read(16384)
    except (OSError, UnicodeError):
        return ""

def number(value):
    value = value.strip()
    return int(value) if value.isdecimal() else None

def cgroup_root_visible():
    # Reject a subtree/bind mount which would hide ancestor memory limits.
    rows = []
    for line in read(Path("/proc/self/mountinfo")).splitlines():
        before, sep, after = line.partition(" - ")
        fields, detail = before.split(), after.split()
        if sep and len(fields) >= 6 and fields[4] == str(ROOT):
            rows.append(fields[3] == "/" and bool(detail) and detail[0] == "cgroup2")
    return rows == [True]

def exposed_limit(path, root_visible):
    limit_text = read(path / "memory.max").strip()
    if limit_text == "max":
        return "max"
    value = number(limit_text)
    if value is not None:
        return value
    # The actual visible cgroup-v2 root may lack memory.max by design.
    # Missing or unreadable limits anywhere else remain unknown, not unlimited.
    if path == ROOT and root_visible:
        try:
            (path / "memory.max").stat()
        except FileNotFoundError:
            return "root_unlimited"
        except OSError:
            pass
    return None

def snapshot():
    available = re.search(r"^MemAvailable:\s+(\d+)\s+kB$", read(Path("/proc/meminfo")), re.M)
    oom = re.search(r"^oom_kill\s+(\d+)$", read(Path("/proc/vmstat")), re.M)
    root_visible = cgroup_root_visible()
    out = {"mem_available_kib": int(available[1]) if available else None,
           "host_vmstat_oom_kill": int(oom[1]) if oom else None,
           "cgroup_root_visible": root_visible, "cgroup_visible": False, "levels": []}
    entries = [line[4:] for line in read(Path("/proc/self/cgroup")).splitlines()
               if line.startswith("0::/")]
    if len(entries) != 1 or not ROOT.is_dir() or not root_visible:
        return out
    group = (ROOT / entries[0]).resolve()
    if not group.is_relative_to(ROOT):
        return out
    for level, p in enumerate((group, *group.parents)):
        if not p.is_relative_to(ROOT):
            break
        current = number(read(p / "memory.current"))
        limit = exposed_limit(p, root_visible)
        counters = {}
        for row in read(p / "memory.events").splitlines():
            fields = row.split()
            if len(fields) == 2 and fields[0] in EVENTS:
                counters[fields[0]] = number(fields[1])
        # Never log cgroup names, PIDs or command lines.
        out["levels"].append({"level":level,"root":p == ROOT,"current":current,"limit":limit,"events":counters})
        if p == ROOT:
            break
    out["cgroup_visible"] = bool(out["levels"] and out["levels"][-1]["root"] and
                                 isinstance(out["levels"][0]["current"],int))
    return out

def capacity(data):
    if not data["cgroup_root_visible"] or not data["cgroup_visible"]:
        return False
    for level in data["levels"]:
        limit, current = level["limit"], level["current"]
        if limit == "max" or (limit == "root_unlimited" and level["root"]):
            continue
        if not isinstance(limit, int) or not isinstance(current, int):
            return False
        if limit - current < REQUIRED_BYTES:
            return False
    return (isinstance(data["mem_available_kib"], int)
            and data["mem_available_kib"] * 1024 >= REQUIRED_BYTES)

def deltas(before, after):
    if len(before["levels"]) != len(after["levels"]):
        return None
    result = []
    for a, b in zip(before["levels"], after["levels"]):
        result.append({"level":a["level"], **{
            k: b["events"][k]-a["events"][k]
            if isinstance(a["events"].get(k),int) and isinstance(b["events"].get(k),int)
            and b["events"][k]>=a["events"][k] else None for k in EVENTS}})
    return result

def host_oom_delta(before, after):
    a, b = before["host_vmstat_oom_kill"], after["host_vmstat_oom_kill"]
    # A host-wide change is only a correlation signal, never attribution to the emulator.
    return b - a if isinstance(a,int) and isinstance(b,int) and b >= a else None

def emit(marker, data):
    print(marker+" "+json.dumps(data,sort_keys=True),flush=True)

def stop(_signal, _frame):
    global STOP
    STOP = True

def main():
    if len(sys.argv) != 2 or sys.argv[1] not in ("preflight", "observe"):
        raise SystemExit("Expected bounded host observation mode")
    if os.getuid() == 0 or os.environ.get("GITHUB_ACTIONS") != "true" or os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted":
        raise SystemExit("Disposable unprivileged host required")
    initial = snapshot()
    if sys.argv[1] == "preflight":
        ok = capacity(initial)
        emit("MWD_HOST_MEMORY_CAPACITY",{"ok":ok, "required_bytes":REQUIRED_BYTES, "snapshot":initial})
        if not ok:
            raise SystemExit(3)
        return
    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    deadline = time.monotonic()+3300
    emit("MWD_HOST_MEMORY_INITIAL",initial)
    next_report = time.monotonic()+15
    while not STOP and time.monotonic()<deadline:
        if time.monotonic() >= next_report:
            current=snapshot()
            emit("MWD_HOST_MEMORY_SAMPLE",{"snapshot":current,"event_delta":deltas(initial,current),
                                            "host_vmstat_oom_kill_delta":host_oom_delta(initial,current)})
            next_report=time.monotonic()+15
        time.sleep(1)
    final=snapshot()
    emit("MWD_HOST_MEMORY_FINAL",{"snapshot":final,"event_delta":deltas(initial,final),
                                   "host_vmstat_oom_kill_delta":host_oom_delta(initial,final)})

if __name__ == "__main__":
    main()
