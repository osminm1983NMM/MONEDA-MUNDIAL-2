#!/usr/bin/env bash
# Manual binary inspection only; does not build, install, sign or contact a service.
set -euo pipefail
if [[ $# != 5 || "$1" != MWD_ANDROID_BINARY_REVIEW_AUTHORIZED ]]; then
  echo 'Usage: verifier AUTHORIZATION apk expected_sha256 expected_cert_sha256 trusted_build_tools_dir' >&2
  exit 64
fi
apk="$2"; digest="$3"; cert="$4"; tools="$5"
[[ "$digest" =~ ^[0-9a-f]{64}$ && "$cert" =~ ^[0-9a-f]{64}$ ]]
test -f "$apk" && test ! -L "$apk" && test -s "$apk"
test -x "$tools/aapt" && test -x "$tools/apksigner"
export LC_ALL=C
here="$(cd "$(dirname "$0")" && pwd)"
test "$(git hash-object "$here/verify-reconcilelab-signer-output-v2.py")" = f63d329545cb75d9b1c713eb00868e8597bb5014
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
source_apk="$apk"
# Inspect a private snapshot rather than repeatedly reopening a mutable input path.
cp -- "$source_apk" "$stage/candidate.apk"
chmod 400 "$stage/candidate.apk"
apk="$stage/candidate.apk"
actual="$(sha256sum -- "$apk" | cut -d ' ' -f 1)"
test "$actual" = "$digest"
"$tools/apksigner" verify --verbose --print-certs "$apk" > "$stage/signature"
python3 "$here/verify-reconcilelab-signer-output-v2.py" "$stage/signature" "$cert"
"$tools/aapt" dump badging "$apk" > "$stage/badging"
"$tools/aapt" dump permissions "$apk" > "$stage/permissions"
"$tools/aapt" dump xmltree "$apk" AndroidManifest.xml > "$stage/manifest"
python3 - "$stage" "$cert" <<'PY'
import sys, re
from pathlib import Path
root, expected = Path(sys.argv[1]), sys.argv[2]
def require(ok, label):
    if not ok:
        raise SystemExit('REJECT: '+label)
badging = (root/'badging').read_text()
manifest = (root/'manifest').read_text()
permissions = (root/'permissions').read_text()
package = re.findall(r"^package: name='([^']+)'", badging, re.M)
require(package==['com.monedamundial.app.reconcilelab'],'wrong package')
def bool_attr(name):
    return re.findall(r'^\s*A: android:'+name+r'(?:\(0x[0-9a-fA-F]+\))?=\(type 0x12\)0x([0-9a-fA-F]+)\s*$',manifest,re.M)
backup=bool_attr('allowBackup')
debug=bool_attr('debuggable')
require(len(backup)==1 and int(backup[0],16)==0,'backup restriction missing')
require('android:debuggable' not in manifest or (len(debug)==1 and int(debug[0],16)==0),'debuggable or ambiguous manifest')
blocked=('SYSTEM_ALERT_WINDOW','READ_EXTERNAL_STORAGE','WRITE_EXTERNAL_STORAGE','RECORD_AUDIO','CAMERA','READ_CONTACTS','ACCESS_FINE_LOCATION','ACCESS_COARSE_LOCATION')
for permission in blocked:
    require(not re.search(r'android\.permission\.'+permission+r'\b',permissions),'blocked permission '+permission)
require("'arm64-v8a'" in badging and "'x86_64'" in badging,'required native architectures missing')
print('PASS: package, expected signer, backup restriction, debug restriction, selected permissions and architectures')
PY
test "$(sha256sum -- "$apk" | cut -d ' ' -f 1)" = "$digest"
test "$(sha256sum -- "$source_apk" | cut -d ' ' -f 1)" = "$digest"
printf 'APK SHA-256: %s\nExpected signing certificate SHA-256: %s\n' "$digest" "$cert"
printf '%s\n' 'Binary inspection only. Build provenance, offline startup and emulator/physical acceptance still required.'
