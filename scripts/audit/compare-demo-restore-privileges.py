#!/usr/bin/env python3
"""Compare private CSV outputs of demo-restore-effective-privilege-comparison.sql.

Export each independently identified DEMO database using psql -X --csv -q
-v ON_ERROR_STOP=1 -f scripts/audit/demo-restore-effective-privilege-comparison.sql.
Store both outputs outside the repository in a private directory. Do not put
connection strings or passwords in command history. This tool never connects
to a database, restores data, prints digests or modifies inputs.

Exit 0: all 20 groups match. Exit 1: mismatch. Exit 2: invalid input.
A match is limited to catalog privilege fingerprints; it is not a backup
restore certificate, RLS behavioral test, accounting or Auth verification.
"""
import argparse
import csv
import re
import sys
from pathlib import Path

HEADER = ["category", "role_name", "object_count", "comparison_digest"]
EXPECTED = {(c, r) for c in ("schema", "relation", "column", "sequence", "routine")
            for r in ("anon", "authenticated", "authenticator", "service_role")}
MAX_BYTES = 65536


def load_capture(path):
    path = Path(path)
    if path.is_symlink() or not path.is_file():
        raise ValueError("not a regular capture file")
    with path.open("rb") as f:
        data = f.read(MAX_BYTES + 1)
    if not data or len(data) > MAX_BYTES:
        raise ValueError("capture size invalid")
    import io
    reader = csv.reader(io.StringIO(data.decode("utf-8"), newline=""), strict=True)
    if next(reader, None) != HEADER:
        raise ValueError("unexpected header")
    groups = {}
    for row in reader:
        if len(row) != 4:
            raise ValueError("invalid record")
        category, role, count, digest = row
        key = category, role
        if key not in EXPECTED or key in groups:
            raise ValueError("unexpected or duplicate group")
        if not re.fullmatch(r"[1-9][0-9]{0,18}", count):
            raise ValueError("invalid object count")
        if not re.fullmatch(r"[0-9a-f]{64}", digest):
            raise ValueError("invalid fingerprint")
        groups[key] = (int(count), digest)
    if set(groups) != EXPECTED:
        raise ValueError("incomplete capture")
    return groups


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source")
    parser.add_argument("restored")
    args = parser.parse_args()
    try:
        if Path(args.source).samefile(args.restored):
            raise ValueError("inputs must be separate files")
        source = load_capture(args.source)
        restored = load_capture(args.restored)
    except (OSError, ValueError, csv.Error):
        print("INVALID: separate, complete private captures required.", file=sys.stderr)
        return 2
    differences = [key for key in sorted(EXPECTED) if source[key] != restored[key]]
    if differences:
        for category, role in differences:
            print(f"MISMATCH: {category}/{role}")
        print("FAIL: privilege fingerprints differ; do not approve recovery.")
        return 1
    print("MATCH: 20 catalog privilege groups; other recovery gates remain required.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
