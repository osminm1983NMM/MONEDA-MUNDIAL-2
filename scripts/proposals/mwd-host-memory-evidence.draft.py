"""Inactive, read-only Linux memory evidence helper. No execution on import."""
from pathlib import Path
import re

def _read(path):
    try:
        with path.open("r", encoding="ascii") as stream:
            return stream.read(16384)
    except (OSError, UnicodeError):
        return ""

def snapshot():
    result = {"host_kib": {}, "cgroup_v2": {}}
    for key in ("MemAvailable", "SwapFree"):
        match = re.search(r"^" + key + r":\s+(\d+)\s+kB$", _read(Path("/proc/meminfo")), re.M)
        if match:
            result["host_kib"][key] = int(match.group(1))
    root = Path("/sys/fs/cgroup")
    for line in _read(Path("/proc/self/cgroup")).splitlines():
        if not line.startswith("0::/"):
            continue
        group = (root / line[4:].lstrip("/")).resolve()
        if not group.is_relative_to(root):
            break
        for name in ("memory.current", "memory.max"):
            value = _read(group / name).strip()
            if value.isdecimal():
                result["cgroup_v2"][name] = int(value)
            elif value == "max":
                result["cgroup_v2"][name] = value
        for line in _read(group / "memory.events").splitlines():
            fields = line.split()
            if len(fields) == 2 and fields[0] in ("oom", "oom_kill", "max", "high") and fields[1].isdecimal():
                result["cgroup_v2"][fields[0]] = int(fields[1])
        break
    return result

def event_delta(before, after):
    """Missing or reset counters remain unknown, never imply zero events."""
    a, b = before.get("cgroup_v2", {}), after.get("cgroup_v2", {})
    return {key: b[key] - a[key] if isinstance(a.get(key), int)
            and isinstance(b.get(key), int) and b[key] >= a[key] else None
            for key in ("oom", "oom_kill", "max", "high")}
