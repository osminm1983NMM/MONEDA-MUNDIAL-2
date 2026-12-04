#!/usr/bin/env python3
"""Read-only identity preflight for private logical recovery; never restores."""
import os
import re
import subprocess
import sys

SERVICES = ("mwd_demo_source", "mwd_demo_isolated_restore")
SQL = """BEGIN READ ONLY;
SET LOCAL statement_timeout='10s';
SET LOCAL search_path=pg_catalog;
SELECT system_identifier::text, current_setting('server_version_num'),
 current_setting('transaction_read_only')
FROM pg_catalog.pg_control_system();
COMMIT;
"""


def inspect(service):
    if service not in SERVICES:
        raise ValueError("Unexpected service")
    result = subprocess.run(
        ["psql", "-X", "-qAt", "-F", ",", "--no-password",
         "-v", "ON_ERROR_STOP=1", "--dbname=service=" + service],
        input=SQL, capture_output=True, text=True, timeout=20, check=True,
    )
    match = re.fullmatch(r"([1-9][0-9]{0,18}),([0-9]{6}),on\n?", result.stdout)
    if not match:
        raise ValueError("Unexpected identity response")
    ident, version = map(int, match.groups())
    if ident > 9223372036854775807:
        raise ValueError("Invalid cluster identifier")
    return ident, version // 10000


def check():
    if os.environ.get("CODESPACES") == "true" or os.environ.get("GITHUB_ACTIONS") == "true":
        raise ValueError("Private identity check prohibited in detected cloud environment")
    validate_pair(inspect(SERVICES[0]), inspect(SERVICES[1]))


def validate_pair(source_identity, target_identity):
    """Validate two observations, not the provenance of their connection."""
    source, source_major = source_identity
    target, target_major = target_identity
    if source == target:
        raise ValueError("Same cluster identifier: recovery blocked")
    if source_major != 17 or target_major != source_major:
        raise ValueError("PostgreSQL major mismatch: recovery blocked")


def main():
    if len(sys.argv) != 1:
        print("Usage: python3 scripts/check-demo-recovery-identity.py", file=sys.stderr)
        return 2
    try:
        check()
    except (ValueError, OSError, subprocess.SubprocessError):
        print("BLOCKED: identity check unavailable, unsafe or incompatible; inspect privately.", file=sys.stderr)
        return 1
    print("PASS: distinct PostgreSQL 17 cluster identifiers observed; not recovery authorization.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
