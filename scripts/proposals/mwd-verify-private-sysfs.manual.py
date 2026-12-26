#!/usr/bin/env python3
"""Proposed read-only prerequisite for the frozen network-view diagnostic.

Run only after separate approval in an administrator-provisioned disposable
Linux environment. This program never creates namespaces, mounts sysfs,
changes host permissions, installs packages, or starts financial tests.
It is intentionally not attached to an automatic workflow.
"""
import argparse
import hashlib
import json
import os
import re
import stat
import sys
from pathlib import Path

PINNED_DIAGNOSTIC = "a1098a84a877b7dbb017244b0b896f0a268284b7"
ALLOWED_ENV = {"PATH", "HOME", "LC_ALL", "LC_CTYPE", "LANG"}
DEVICE_PATHS = ("/dev/bus/usb", "/dev/kvm", "/dev/dri", "/dev/net/tun")
SAFE_NODES = {"null":(1,3), "zero":(1,5), "full":(1,7), "random":(1,8), "urandom":(1,9)}
SAFE_SYMLINKS = {"fd":"/proc/self/fd","stdin":"/proc/self/fd/0",
                 "stdout":"/proc/self/fd/1","stderr":"/proc/self/fd/2"}

def read(path):
    return Path(path).read_text(encoding="utf-8")

def distinct_namespace(kind, parent):
    if not re.fullmatch(rf"{kind}:\[\d+\]", parent):
        raise ValueError("invalid namespace reference")
    return os.readlink(f"/proc/self/ns/{kind}") != parent

def visible_sysfs():
    # Match mountinfo to the device of the actual visible /sys, not a
    # possibly hidden old mount. Ambiguity is a stop, not a fallback.
    dev = os.stat("/sys").st_dev
    dev_id = f"{os.major(dev)}:{os.minor(dev)}"
    matches = []
    for line in read("/proc/self/mountinfo").splitlines():
        before, after = line.split(" - ", 1)
        lhs, rhs = before.split(), after.split()
        if lhs[2] == dev_id and lhs[4] == "/sys":
            matches.append((lhs, rhs))
    if len(matches) != 1:
        return False, False, False
    lhs, rhs = matches[0]
    flags = set(lhs[5].split(","))
    private = not any(x.startswith(("shared:", "master:", "propagate_from:")) for x in lhs[6:])
    return rhs[0] == "sysfs", {"ro", "nosuid", "nodev", "noexec"} <= flags, private

def visible_private_dev():
    # The device view must be a separate private, read-only tmpfs with only
    # the five standard pseudo-devices and the four process-local FD links.
    dev = os.stat("/dev").st_dev
    dev_id = f"{os.major(dev)}:{os.minor(dev)}"
    matches = []
    for line in read("/proc/self/mountinfo").splitlines():
        before, after = line.split(" - ", 1)
        lhs, rhs = before.split(), after.split()
        if lhs[2] == dev_id and lhs[4] == "/dev":
            matches.append((lhs,rhs))
    if len(matches)!=1:
        return False, False, False
    lhs,rhs=matches[0]
    flags=set(lhs[5].split(","))
    private=not any(x.startswith(("shared:","master:","propagate_from:")) for x in lhs[6:])
    hardened=rhs[0]=="tmpfs" and "nodev" not in flags and {"ro","nosuid","noexec"}<=flags and private
    allowed=set(os.listdir("/dev")) == set(SAFE_NODES)|set(SAFE_SYMLINKS)
    entries_match=allowed
    if allowed:
        for name,(major,minor) in SAFE_NODES.items():
            d=os.lstat("/dev/"+name)
            entries_match=entries_match and stat.S_ISCHR(d.st_mode) and stat.S_IMODE(d.st_mode)==0o666 and os.major(d.st_rdev)==major and os.minor(d.st_rdev)==minor
        for name,target in SAFE_SYMLINKS.items():
            d=os.lstat("/dev/"+name)
            entries_match=entries_match and stat.S_ISLNK(d.st_mode) and os.readlink("/dev/"+name)==target
    return hardened,allowed,entries_match

def no_inherited_extra_fds():
    for fd in os.listdir("/proc/self/fd"):
        try:
            target = os.readlink(f"/proc/self/fd/{fd}")
        except FileNotFoundError:
            continue  # os.listdir's own transient descriptor
        if target.startswith("socket:") or int(fd) > 2:
            return False
    return True

def private_empty_home():
    home = Path(os.environ["HOME"])
    if not home.is_absolute() or home.is_symlink():
        return False
    details = home.stat()
    return (stat.S_ISDIR(details.st_mode) and details.st_uid == os.geteuid()
            and stat.S_IMODE(details.st_mode) & 0o077 == 0 and not any(home.iterdir()))

def diagnostic_bytes():
    path = Path(__file__).with_name("diagnose-mwd-isolation-views.manual.py")
    if not path.is_file() or path.is_symlink():
        raise ValueError("pinned diagnostic missing")
    payload = path.read_bytes()
    if len(payload) > 16384:
        raise ValueError("unexpected diagnostic size")
    header = f"blob {len(payload)}\0".encode()
    if hashlib.sha1(header + payload, usedforsecurity=False).hexdigest() != PINNED_DIAGNOSTIC:
        raise ValueError("diagnostic pin mismatch")
    return payload

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("authorization", choices=["MWD_PRIVATE_SYSFS_PREFLIGHT_AUTHORIZED"])
    parser.add_argument("--parent-netns", required=True)
    parser.add_argument("--parent-mountns", required=True)
    parser.add_argument("--confirm-disposable-host", required=True, action="store_true")
    args = parser.parse_args()
    try:
        status = dict(line.split(":", 1) for line in read("/proc/self/status").splitlines() if ":" in line)
        sysfs, hardened_flags, private_mount = visible_sysfs()
        payload = diagnostic_bytes()
        device_mount,device_names,device_entries=visible_private_dev()
        summary = {
            "nonroot": os.geteuid() != 0,
            "network_namespace_distinct": distinct_namespace("net", args.parent_netns),
            "mount_namespace_distinct": distinct_namespace("mnt", args.parent_mountns),
            "sysfs_is_visible_mount": sysfs,
            "sysfs_hardened_mount_flags": hardened_flags,
            "sysfs_private_propagation": private_mount,
            "all_capability_sets_empty": all(int(status[k], 16) == 0 for k in
                                             ("CapEff","CapPrm","CapInh","CapAmb","CapBnd")),
            "no_new_privs": status["NoNewPrivs"].strip() == "1",
            "no_inherited_extra_fds_or_sockets": no_inherited_extra_fds(),
            "environment_keys_allowlisted": set(os.environ) <= ALLOWED_ENV,
            "private_empty_home": private_empty_home(),
            "known_host_device_paths_absent": not any(os.path.lexists(p) for p in DEVICE_PATHS),
            "private_dev_tmpfs_hardened": device_mount,
            "device_entry_allowlist_only": device_names,
            "device_entry_types_match": device_entries,
            "pinned_diagnostic_intact": True,
        }
        passed = all(summary.values())
        summary.update(status="PREFLIGHT_READY" if passed else "PREFLIGHT_BLOCKED",
                       financial_tests_executed=0, permissions_changed=False,
                       mounts_changed=False, network_connections_attempted=False)
        print(json.dumps(summary, sort_keys=True), flush=True)
        if not passed:
            return 2
        # Run the exact verified bytes of the existing diagnostic in the same
        # process; do not import a different script or waive any of its gates.
        sys.argv = ["diagnose-mwd-isolation-views.manual.py",
                    "MWD_ISOLATION_VIEW_DIAGNOSTIC_AUTHORIZED",
                    "--parent-netns", args.parent_netns, "--confirm-disposable-host"]
        exec(compile(payload, sys.argv[0], "exec"), {"__name__":"__main__", "__file__":sys.argv[0]})
        return 2  # the pinned diagnostic must supply its own exit status
    except (OSError, ValueError, KeyError, TypeError):
        print(json.dumps({"status":"PREFLIGHT_BLOCKED","financial_tests_executed":0,
                          "permissions_changed":False,"mounts_changed":False}))
        return 2

if __name__ == "__main__":
    sys.exit(main())
