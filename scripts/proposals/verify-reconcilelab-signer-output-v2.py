#!/usr/bin/env python3
"""Strict certificate identity check for verified apksigner verbose output.
Only parse output of a successful apksigner verify --verbose --print-certs.
Never substitutes the observed digest for the independently expected digest.
"""
import argparse
import re
from pathlib import Path

def signer_matches(output, expected):
    if not re.fullmatch(r"[0-9a-f]{64}", expected):
        return False
    lines = output.splitlines()
    if lines.count("Verifies") != 1:
        return False
    counts = [line for line in lines if line.startswith("Number of signers:")]
    if counts != ["Number of signers: 1"]:
        return False
    records = [line for line in lines if "certificate SHA-256 digest:" in line]
    if len(records) != 1:
        return False
    # Legacy format and observed Build Tools 37.0.0 format only.
    match = re.fullmatch(
        r"(?:Signer #1 certificate|V3\.0 Signer: certificate) SHA-256 digest: ([0-9a-fA-F]{64})",
        records[0],
    )
    return match is not None and match.group(1).lower() == expected

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("verified_output", type=Path)
    p.add_argument("expected_certificate_sha256")
    a = p.parse_args()
    if not signer_matches(a.verified_output.read_text(encoding="utf-8"),
                          a.expected_certificate_sha256):
        raise SystemExit("REJECT: invalid or unexpected signer")
    print("PASS: exactly one verified signer matches independent certificate SHA-256")

if __name__ == "__main__":
    main()
