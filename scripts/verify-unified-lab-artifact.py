#!/usr/bin/env python3
"""Read-only checks of an independently identified, verified LAB artifact ZIP.
No extraction, no execution, no secrets. Does not replace apksigner or physical acceptance.
"""
import argparse
import hashlib
import json
import re
import stat
import zipfile
from pathlib import Path

APK = 'MonedaMundial-LAB-Unificado.apk'
MEMBERS = {APK, 'SHA256SUMS', 'revision.txt', 'emulator-validation.txt',
           'dependency-lock.sha256', 'npm-audit.json', 'unified-badging.txt',
           'unified-signature.txt', 'unified-manifest.txt', 'unified-permissions.txt'}
HEX64 = r'[0-9a-f]{64}'
HEX40 = r'[0-9a-f]{40}'
MAX_APK = 200 * 1024 * 1024
MAX_REPORT = 2 * 1024 * 1024


def require(condition, message):
    if not condition:
        raise ValueError(message)


def hash_stream(stream):
    h = hashlib.sha256()
    for chunk in iter(lambda: stream.read(1024 * 1024), b''):
        h.update(chunk)
    return h.hexdigest()


def verify(archive, *, zip_sha, revision, run_id, attempt, lock_sha):
    require(bool(re.fullmatch(HEX64, zip_sha) and re.fullmatch(HEX40, revision)
                 and re.fullmatch(HEX64, lock_sha)), 'invalid independently supplied digests')
    require(bool(re.fullmatch(r'[1-9][0-9]*', run_id) and re.fullmatch(r'[1-9][0-9]*', attempt)), 'invalid run identity')
    archive = Path(archive)
    require(archive.is_file() and not archive.is_symlink(), 'invalid archive file')
    require(0 < archive.stat().st_size <= MAX_APK + 16 * MAX_REPORT, 'archive size outside limits')
    with archive.open('rb') as source:
        require(hash_stream(source) == zip_sha, 'archive digest mismatch')
        source.seek(0)
        with zipfile.ZipFile(source) as z:
            infos = z.infolist()
            require(len(infos) == len(MEMBERS) and {i.filename for i in infos} == MEMBERS, 'unexpected, missing or duplicate members')
            for info in infos:
                mode = (info.external_attr >> 16) & 0xffff
                require(not info.is_dir() and stat.S_IFMT(mode) in (0, stat.S_IFREG) and not info.flag_bits & 1, 'non-regular or encrypted member')
                require(0 < info.file_size <= (MAX_APK if info.filename == APK else MAX_REPORT), 'member size outside limits')
            def read(name):
                return z.read(name).decode('utf-8', errors='strict')
            require(read('revision.txt') == revision + '\n', 'revision mismatch')
            expected = f'revision={revision}\nrun_id={run_id}\nrun_attempt={attempt}\nandroid_api=35\nsmoke=passed\n'
            require(read('emulator-validation.txt') == expected, 'emulator evidence mismatch')
            require(read('dependency-lock.sha256') == lock_sha + '  package-lock.json\n', 'dependency lock report mismatch')
            audit = json.loads(read('npm-audit.json'))
            require(isinstance(audit, dict) and not audit.get('error') and type(audit.get('metadata', {}).get('vulnerabilities', {}).get('total')) is int and audit['metadata']['vulnerabilities']['total'] == 0 and audit.get('vulnerabilities') == {}, 'dependency audit not clear')
            manifest = re.fullmatch(r'('+HEX64+r')  '+re.escape(APK)+r'\n', read('SHA256SUMS'))
            require(manifest is not None, 'APK manifest invalid')
            with z.open(APK) as apk:
                apk_digest = hash_stream(apk)
            require(apk_digest == manifest.group(1), 'APK digest mismatch')
            badging = read('unified-badging.txt')
            packages = [line for line in badging.splitlines() if line.startswith('package:')]
            require(len(packages) == 1 and bool(re.match(r"^package: name='com\.monedamundial\.unifiedlab'(?:\s|$)", packages[0])), 'package report mismatch')
            abi = [line for line in badging.splitlines() if line.startswith('native-code:')]
            require(len(abi) == 1 and "'arm64-v8a'" in abi[0] and "'x86_64'" in abi[0], 'ABI report mismatch')
            signature = read('unified-signature.txt')
            v2 = [line.strip() for line in signature.splitlines() if line.startswith('Verified using v2 scheme ')]
            require(v2 == ['Verified using v2 scheme (APK Signature Scheme v2): true'], 'v2 signature report missing or ambiguous')
            permissions = read('unified-permissions.txt')
            require(bool(re.search(r'(?<![\w.])android\.permission\.INTERNET(?![\w.])', permissions)) and all('android.permission.'+p not in permissions for p in ('SYSTEM_ALERT_WINDOW','READ_EXTERNAL_STORAGE','WRITE_EXTERNAL_STORAGE')), 'permission report mismatch')
            xml = read('unified-manifest.txt')
            def attrs(name):
                return re.findall(r'^\s*A: android:'+name+r'(?:\(0x[0-9a-fA-F]+\))?=\(type 0x12\)0x([0-9a-fA-F]+)\s*$', xml, re.M)
            backup = attrs('allowBackup')
            debug = attrs('debuggable')
            def occurrences(name):
                return len(re.findall(r'^\s*A: android:'+name+r'(?=\(|=|\s|$)', xml, re.M))
            require(occurrences('allowBackup') == len(backup) == 1 and int(backup[0],16) == 0 and occurrences('debuggable') == len(debug) <= 1 and all(int(v,16) == 0 for v in debug), 'manifest report mismatch')
            return {'revision':revision,'run_id':run_id,'attempt':attempt,'apk_sha256':apk_digest,'apk_bytes':z.getinfo(APK).file_size,'zip_sha256':zip_sha,'scope':'ZIP, checksums and CI report consistency only; not independent signature or physical acceptance'}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive'); p.add_argument('--zip-sha', required=True); p.add_argument('--revision', required=True)
    p.add_argument('--run-id', required=True); p.add_argument('--attempt', required=True); p.add_argument('--lock-sha', required=True)
    a = p.parse_args()
    try:
        print(json.dumps(verify(a.archive, zip_sha=a.zip_sha, revision=a.revision, run_id=a.run_id, attempt=a.attempt, lock_sha=a.lock_sha), indent=2))
    except (OSError, ValueError, TypeError, AttributeError, KeyError, RuntimeError, zipfile.BadZipFile) as e:
        p.exit(1, f'FAIL: {e}\n')


if __name__ == '__main__':
    main()
