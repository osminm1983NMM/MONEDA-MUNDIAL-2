#!/usr/bin/env python3
"""Read-only diagnostic proposal. No tests, network connections, or host changes.
Run only on a separately approved disposable runner. Compare independent views
of interfaces without publishing interface names, IP addresses, or host IDs.
"""
import argparse
import json
import os
import re
import socket
import subprocess
import sys
from pathlib import Path

def read(path):
    return Path(path).read_text(encoding="utf-8")

def ip(*args):
    p = subprocess.run(["/usr/sbin/ip", "-j", *args], capture_output=True,
                       text=True, timeout=10, check=True,
                       env={"PATH":"/usr/bin:/bin","LC_ALL":"C"})
    data=json.loads(p.stdout)
    if not isinstance(data,list):
        raise ValueError("unexpected ip response")
    return data

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("authorization",choices=["MWD_ISOLATION_VIEW_DIAGNOSTIC_AUTHORIZED"])
    p.add_argument("--parent-netns",required=True)
    p.add_argument("--confirm-disposable-host",required=True,action="store_true")
    a=p.parse_args()
    if not re.fullmatch(r"net:\[\d+\]",a.parent_netns):
        p.exit(2,"invalid namespace reference\n")
    try:
        status=dict(line.split(":",1) for line in read("/proc/self/status").splitlines() if ":" in line)
        ns=os.readlink("/proc/self/ns/net")
        names={name for _,name in socket.if_nameindex()}
        ip_names={x["ifname"] for x in ip("link","show")}
        sys_names=set(os.listdir("/sys/class/net"))
        proc_names={line.split(":",1)[0].strip() for line in read("/proc/net/dev").splitlines()[2:] if ":" in line}
        ipv4=ip("-4","route","show","table","all")
        ipv6=ip("-6","route","show","table","all")
        summary={
            "nonroot":os.geteuid()!=0,
            "namespace_distinct":ns!=a.parent_netns,
            "kernel_interface_count":len(names),
            "kernel_loopback_only":names=={"lo"},
            "netlink_loopback_only":ip_names=={"lo"},
            "proc_loopback_only":proc_names=={"lo"},
            "sysfs_loopback_only":sys_names=={"lo"},
            "kernel_views_agree":names==ip_names==proc_names,
            "sysfs_agrees":sys_names==names,
            "ipv4_routes_empty":not ipv4,
            "ipv6_routes_empty":not ipv6,
            "effective_caps_zero":int(status["CapEff"],16)==0,
            "permitted_caps_zero":int(status["CapPrm"],16)==0,
            "no_new_privs":status["NoNewPrivs"].strip()=="1",
            "usb_absent":not os.path.lexists("/dev/bus/usb"),
            "tests_executed":0,
            "network_connections_attempted":False,
            "permissions_changed":False,
        }
        # Keep all existing conditions, including sysfs consistency. A discrepancy
        # is diagnostic information, never permission to run the financial suites.
        passed=all(summary[k] for k in (
            "nonroot","namespace_distinct","kernel_loopback_only",
            "netlink_loopback_only","proc_loopback_only","sysfs_loopback_only",
            "kernel_views_agree","sysfs_agrees","ipv4_routes_empty",
            "ipv6_routes_empty","effective_caps_zero","permitted_caps_zero",
            "no_new_privs","usb_absent"))
        summary["status"]="ISOLATION_CHECKS_MATCH" if passed else "ISOLATION_CHECKS_INCOMPLETE"
        print(json.dumps(summary,sort_keys=True))
        return 0 if passed else 2
    except (OSError,ValueError,KeyError,subprocess.SubprocessError):
        print(json.dumps({"status":"DIAGNOSTIC_BLOCKED","tests_executed":0,
                          "permissions_changed":False}))
        return 2
if __name__=="__main__":
    sys.exit(main())
