#!/usr/bin/env python3
"""Offline, private-station comparison of existing DEMO restoration evidence.

No database connection, backup creation, restoration, or transmission.
Only compare previously captured evidence from distinct authorized environments.
Usage:
  python3 -I scripts/audit/compare-demo-restore-integrated.py \
      SOURCE_PRIVATE_DIR RESTORE_PRIVATE_DIR
Each private directory must contain snapshot.json and the four files produced
by capture-demo-restore-permissions.py for the same declared recovery point.
Never copy these files into the repository or cloud workspace.
"""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import stat
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
COMPARATORS = {
    "scripts/compare-demo-restore.cjs": "bac7ee4e0bc8767b74345b82f2875341786ce609",
    "scripts/compare-demo-restore-permissions.py": "bf2f1f4fbee63f341e77a7ccae42bd1bbafffe5f",
}


def require_reviewed(relative):
    path = ROOT / relative
    if path.is_symlink():
        raise ValueError("Linked comparator")
    data = path.read_bytes()
    digest = hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
    if digest != COMPARATORS[relative]:
        raise ValueError("Unreviewed comparator")
    return path


def private_snapshot(directory):
    directory = directory.resolve(strict=True)
    if directory == ROOT or ROOT in directory.parents:
        raise ValueError("Private evidence must be outside repository")
    info = directory.stat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or stat.S_IMODE(info.st_mode) != 0o700:
        raise ValueError("Private evidence directory required")
    fd = os.open(directory / "snapshot.json", os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        before = os.fstat(stream.fileno())
        if (not stat.S_ISREG(before.st_mode) or before.st_uid != os.getuid()
                or stat.S_IMODE(before.st_mode) != 0o600 or before.st_nlink != 1
                or not 0 < before.st_size <= 8 * 1024 * 1024):
            raise ValueError("Private bounded snapshot required")
        data = stream.read(before.st_size + 1)
        after = os.fstat(stream.fileno())
        if len(data) != before.st_size or (before.st_size, before.st_mtime_ns, before.st_ctime_ns) != (after.st_size, after.st_mtime_ns, after.st_ctime_ns):
            raise ValueError("Snapshot changed during reading")
    value = json.loads(data.decode("utf-8"))
    if not isinstance(value, dict):
        raise ValueError("Invalid snapshot")
    return value


def compare_all(source, restored):
    js = require_reviewed("scripts/compare-demo-restore.cjs")
    py = require_reviewed("scripts/compare-demo-restore-permissions.py")
    spec = importlib.util.spec_from_file_location("mwd_reviewed_permissions", py)
    permissions = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(permissions)
    if source.samefile(restored):
        raise ValueError("Distinct directories required")
    a, am = permissions.read_directory(source, "source")
    b, bm = permissions.read_directory(restored, "isolated_restore")
    if am["recovery_point"] != bm["recovery_point"] or am["sql_sha256"] != bm["sql_sha256"]:
        raise ValueError("Incompatible permission capture")
    if am["cluster_digest"] == bm["cluster_digest"]:
        raise ValueError("Independent cluster not demonstrated")
    sa, sb = private_snapshot(source), private_snapshot(restored)
    for snap, manifest in ((sa, am), (sb, bm)):
        if (snap.get("recoveryPoint") != manifest["recovery_point"]
                or snap.get("environment") != manifest["environment"]):
            raise ValueError("Evidence recovery point or environment mismatch")
    if permissions.compare(a, b) != 0:
        raise ValueError("Permission comparison differs")
    # Supply already-read private JSON via stdin; never include it in arguments,
    # exception text, stdout, or files in the repository.
    program = """
const fs = require('node:fs');
try {
  const snapshots = JSON.parse(fs.readFileSync(0, 'utf8'));
  const result = require(process.argv[1]).compare(...snapshots);
  if (!result.pass) process.exit(1);
  console.log(JSON.stringify({compared:result.compared}));
} catch { process.exit(1); }
"""
    env = {k: v for k, v in os.environ.items()
           if k not in ("NODE_OPTIONS", "NODE_PATH")}
    result = subprocess.run(["node", "-e", program, str(js)],
                            input=json.dumps([sa, sb]), text=True, env=env,
                            capture_output=True, timeout=30, check=True)
    summary = json.loads(result.stdout)
    if not isinstance(summary.get("compared"), int) or summary["compared"] <= 0:
        raise ValueError("Invalid comparison result")
    print("PASS: data/structure/security comparison and 31 supplemental controls.")
    print("Scope: matching captured evidence only; not proof of full backup recovery.")
    print("Separate provenance, functional Auth/Storage and operator approval still required.")


if __name__ == "__main__":
    try:
        if (len(sys.argv) != 3 or os.name != "posix"
                or os.environ.get("CODESPACES") == "true"
                or os.environ.get("GITHUB_ACTIONS") == "true"):
            raise ValueError("Private local station required")
        sys.dont_write_bytecode = True
        compare_all(Path(sys.argv[1]), Path(sys.argv[2]))
    except (OSError, ValueError, RuntimeError, ImportError, subprocess.SubprocessError, UnicodeError):
        print("STOP: missing, incompatible or differing restoration evidence; inspect privately.", file=sys.stderr)
        sys.exit(1)
