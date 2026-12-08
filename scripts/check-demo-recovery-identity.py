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
    if any(type(value) is not int or not 0 < value <= 9223372036854775807
           for value in (source, target)):
        raise ValueError("Invalid cluster identifier: recovery blocked")
    if type(source_major) is not int or type(target_major) is not int:
        raise ValueError("Invalid PostgreSQL major: recovery blocked")
    if source == target:
        raise ValueError("Same cluster identifier: recovery blocked")
    if source_major != 17 or target_major != source_major:
        raise ValueError("PostgreSQL major mismatch: recovery blocked")


def main():
    if sys.argv[1:] == ["--self-test"]:
        validate_pair((1, 17), (9223372036854775807, 17))
        for invalid in ((1, 17), (0, 17), (-1, 17), (True, 17),
                        (9223372036854775808, 17), (2, 18), (2, 17.0)):
            try:
                validate_pair((1, 17), invalid)
            except ValueError:
                continue
            raise AssertionError("Unsafe synthetic identity accepted")
        print("PASS: synthetic identity controls; no database connections.")
        return 0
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
