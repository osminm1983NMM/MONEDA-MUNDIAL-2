#!/usr/bin/env python3
"""Read-only upgrade preflight for two independently verified DEMO LAB APK files.

Run with trusted Android SDK build-tools. Never installs, uninstalls, contacts a
device, or modifies an APK. PASS is file compatibility evidence, not proof of
the installed phone's signing identity or successful physical acceptance.
"""
import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path

PACKAGE = 'com.monedamundial.unifiedlab'
HISTORICAL_SIGNER = 'fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def trusted_file(path):
    p = Path(path).expanduser()
    require(p.is_file() and not p.is_symlink(), 'Expected a regular non-symlink file')
    return p.resolve(strict=True)


def sha256(path):
    with path.open('rb') as stream:
        digest = hashlib.sha256()
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(block)
        return digest.hexdigest()


def run(tool, *args):
    result = subprocess.run([str(tool), *map(str, args)], capture_output=True,
                            text=True, encoding='utf-8', errors='strict',
                            timeout=120, check=True)
    return result.stdout


def inspect(path, expected_sha, apksigner, aapt):
    path = trusted_file(path)
    require(bool(re.fullmatch(r'[0-9a-f]{64}', expected_sha)), 'Invalid trusted APK digest')
    require(sha256(path) == expected_sha, 'APK digest mismatch')
    signature = run(apksigner, 'verify', '--verbose', '--print-certs', path)
    v2 = re.findall(r'^Verified using v2 scheme \(APK Signature Scheme v2\): (true|false)\s*$', signature, re.M)
    require(v2 == ['true'], 'APK v2 signature not verified')
    count = re.findall(r'^Number of signers:\s*(\d+)\s*$', signature, re.M)
    certs = re.findall(r'^Signer #(\d+) certificate SHA-256 digest:\s*([0-9a-fA-F]{64})\s*$', signature, re.M)
    require(count == ['1'] and len(certs) == 1 and certs[0][0] == '1',
            'Unexpected signing identities')
    cert = certs[0][1].lower()
    require(cert == HISTORICAL_SIGNER, 'Signer differs from historical verified DEMO APK')
    badging = run(aapt, 'dump', 'badging', path)
    packages = [line for line in badging.splitlines() if line.startswith('package:')]
    require(len(packages) == 1, 'Missing or ambiguous package identity')
    package = re.match(r"^package: name='([^']+)' versionCode='([0-9]+)'(?:\s|$)", packages[0])
    require(package is not None and package.group(1) == PACKAGE, 'Unexpected package')
    require(not re.search(r'^package:.*\bversionCodeMajor=', badging, re.M),
            'Extended version code requires separate review')
    code = int(package.group(2))
    require(0 < code <= 2100000000, 'Unexpected version code')
    abi = [line for line in badging.splitlines() if line.startswith('native-code:')]
    require(len(abi) == 1 and "'arm64-v8a'" in abi[0], 'ARM64 support missing')
    require(sha256(path) == expected_sha, 'APK changed during inspection')
    return {'sha256': expected_sha, 'package': PACKAGE, 'version_code': code,
            'signer_sha256': cert}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--previous', required=True)
    parser.add_argument('--previous-sha', required=True)
    parser.add_argument('--candidate', required=True)
    parser.add_argument('--candidate-sha', required=True)
    parser.add_argument('--apksigner', required=True, help='Trusted SDK apksigner path')
    parser.add_argument('--aapt', required=True, help='Trusted SDK aapt path')
    args = parser.parse_args()
    try:
        old_path, new_path = trusted_file(args.previous), trusted_file(args.candidate)
        require(not old_path.samefile(new_path), 'Use two distinct APK files')
        require(args.previous_sha != args.candidate_sha, 'Candidate is identical to previous APK')
        signer = Path(args.apksigner).expanduser().resolve(strict=True)
        aapt = Path(args.aapt).expanduser().resolve(strict=True)
        require(signer.is_file() and aapt.is_file(), 'Invalid SDK tool paths')
        old = inspect(old_path, args.previous_sha, signer, aapt)
        new = inspect(new_path, args.candidate_sha, signer, aapt)
        require(new['version_code'] >= old['version_code'], 'APK downgrade blocked')
        print(json.dumps({'status': 'PASS_FILE_PREFLIGHT_ONLY', 'previous': old,
                          'candidate': new, 'installed_device_verified': False,
                          'installation_authorized': False}, indent=2))
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        parser.exit(1, 'BLOCKED: ' + str(error) + '\n')


if __name__ == '__main__':
    main()
