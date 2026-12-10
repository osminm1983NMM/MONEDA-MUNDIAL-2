#!/usr/bin/env python3
"""Read-only preflight for the pinned LAB Android candidate. No installation."""
import argparse
import hashlib
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

PACKAGE = 'com.monedamundial.unifiedlab'
CERT = 'fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c'
APK_SHA = '1c41ff31f9860fc17bdc0d80a408dbbb7f8b076ad96e63a4c957b011fdf5dd36'


def run(*args):
    result = subprocess.run(args, capture_output=True, text=True, timeout=120)
    if result.returncode:
        raise ValueError(f'{Path(args[0]).name} failed; inspect locally, do not install')
    return result.stdout


def verify(signer, path):
    report = run(signer, 'verify', '--print-certs', str(path))
    fingerprints = re.findall(r'^Signer #\d+ certificate SHA-256 digest: ([0-9a-fA-F]{64})\s*$', report, re.M)
    if [v.lower() for v in fingerprints] != [CERT]:
        raise ValueError('Unexpected signing certificate or signer count')


def verify_version(aapt, path):
    report = run(aapt, 'dump', 'badging', str(path))
    lines = [line for line in report.splitlines() if line.startswith('package: ')]
    if len(lines) != 1:
        raise ValueError('Missing or ambiguous APK package metadata')
    fields = dict(re.findall(r"([A-Za-z][A-Za-z0-9]*)='([^']*)'", lines[0]))
    if fields.get('name') != PACKAGE or fields.get('versionCode') != '1' or fields.get('versionName') != '2.0.0':
        raise ValueError('Unexpected package or version; review before updating')
    if fields.get('versionCodeMajor', '0') != '0' or fields.get('split'):
        raise ValueError('Unexpected base APK metadata')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('candidate', type=Path, help='Extracted CI-approved APK, not internal artifact')
    parser.add_argument('--apksigner', default='apksigner', help='Android SDK build-tools apksigner executable')
    parser.add_argument('--aapt', default='aapt', help='Android SDK build-tools aapt executable')
    args = parser.parse_args()
    try:
        if not all(shutil.which(tool) for tool in ('adb', args.apksigner, args.aapt)):
            raise ValueError('adb and Android SDK apksigner/aapt are required')
        if not args.candidate.is_file() or args.candidate.stat().st_size > 128 * 1024 * 1024:
            raise ValueError('Missing or oversized candidate APK')
        if hashlib.sha256(args.candidate.read_bytes()).hexdigest() != APK_SHA:
            raise ValueError('Candidate SHA-256 mismatch')
        verify(args.apksigner, args.candidate)
        verify_version(args.aapt, args.candidate)
        devices = [line.split() for line in run('adb', 'devices').splitlines()[1:] if line.strip()]
        if len(devices) != 1 or len(devices[0]) != 2 or devices[0][1] != 'device':
            raise ValueError('Connect exactly one authorized Android device')
        serial = devices[0][0]
        if serial.startswith('-'):
            raise ValueError('Unexpected device identifier')
        adb = ('adb', '-s', serial)
        paths = run(*adb, 'shell', 'pm', 'path', PACKAGE).splitlines()
        if not paths or len(paths) > 100 or len(set(paths)) != len(paths):
            raise ValueError('Package absent or unexpected APK list')
        if any(not re.fullmatch(r'package:/[A-Za-z0-9_./+=~-]+\.apk', p) or '..' in p for p in paths):
            raise ValueError('Unexpected package path; stop')
        if sum(p.endswith('/base.apk') for p in paths) != 1:
            raise ValueError('Expected exactly one installed base APK')
        with tempfile.TemporaryDirectory(prefix='mwd-signature-') as temp:
            for i, item in enumerate(paths):
                dest = Path(temp) / f'installed-{i}.apk'
                run(*adb, 'pull', item.removeprefix('package:'), str(dest))
                verify(args.apksigner, dest)
                if item.endswith('/base.apk'):
                    verify_version(args.aapt, dest)
        print('PASS: pinned candidate and installed APK signatures and base metadata match.')
        print('Preflight only: actual update and recovery/account isolation remain unverified.')
        print('No installation or app data changes performed.')
        return 0
    except (OSError, ValueError, subprocess.TimeoutExpired) as exc:
        print(f'STOP: {exc}. Do not uninstall or force an update.')
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
