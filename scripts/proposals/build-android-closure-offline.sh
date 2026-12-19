#!/usr/bin/env bash
# Explicitly authorized candidate build only. No EAS, deployment, install or signing credentials.
# Run in a disposable checkout of the exact approved revision with Android SDK, JDK 17, Node 22.
set -euo pipefail
if [[ $# != 2 || "$1" != --compile-offline || ! "$2" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Usage: $0 --compile-offline <approved-commit>" >&2; exit 64
fi
revision="$2"
test "$(git rev-parse HEAD)" = "$revision"
test -z "$(git status --porcelain)"
test ! -e android
test "$(node -p 'process.versions.node.split(".")[0]')" = 22
: "${ANDROID_HOME:?Android SDK required}"
export MWD_ANDROID_VARIANT=closure-local EXPO_PUBLIC_MWD_CLOSURE_OFFLINE=1 EXPO_NO_DOTENV=1 CI=1
# Only the public dependency registry/build repositories are needed for this build.
npm ci --no-audit --no-fund
npx --no-install expo config --type public --json > /tmp/mwd-closure-config.json
node - <<'NODE'
const c=require('/tmp/mwd-closure-config.json');
if(c.android?.package!=='com.monedamundial.labclosure' ||
 c.android.allowBackup!==false ||
 !['INTERNET','READ_EXTERNAL_STORAGE','WRITE_EXTERNAL_STORAGE','SYSTEM_ALERT_WINDOW'].every(p=>c.android.blockedPermissions?.includes('android.permission.'+p)) ||
 c.extra?.eas?.projectId || c.extra?.mwdVariant!=='closure-local') throw Error('UNSAFE_CANDIDATE_CONFIG');
NODE
# Reuse the version-checked build-only adapter from the historical privacy APK workflow.
node <<'NODE'
const fs=require('node:fs'),path=require('node:path');
const cli=path.join(process.cwd(),'node_modules/expo/node_modules/@expo/cli');
const tar=path.join(process.cwd(),'node_modules/tar');
if(JSON.parse(fs.readFileSync(path.join(cli,'package.json'),'utf8')).version!=='54.0.28'||JSON.parse(fs.readFileSync(path.join(tar,'package.json'),'utf8')).version!=='8.0.2')throw Error('UNREVIEWED_EXPO_OR_TAR_VERSION');
const target=path.join(cli,'build/src/utils/npm.js');
const source=fs.readFileSync(target,'utf8');
const pattern=/^async function extractNpmTarballAsync\(stream, props\) \{[\s\S]*?^\}/gm;
const matches=[...source.matchAll(pattern)];
if(matches.length!==1||!['createEntryResolver','checksumAlgorithm','pipeline','extract','fileList','ensureDirectoryAsync'].every(x=>matches[0][0].includes(x)))throw Error('UNREVIEWED_EXPO_EXTRACTION_SOURCE');
// Preserve checksum, entry renaming, filters, and default extraction protections.
const replacement=`async function extractNpmTarballAsync(stream, props) {
    const { cwd, strip, name, fileList = [], filter } = props;
    await require('./dir').ensureDirectoryAsync(cwd);
    const hash = require('node:crypto').createHash(props.checksumAlgorithm ?? 'md5');
    async function* input() {
        for await (const chunk of stream) {
            hash.update(chunk);
            yield chunk;
        }
    }
    await require('tar').extract({
        cwd, filter, onEntry: require('./createFileTransform').createEntryResolver(name),
        strip: strip ?? 1, input: input()
    }, fileList);
    return hash.digest('hex');
}`;
fs.writeFileSync(target,source.replace(pattern,()=>replacement));
console.log('Applied scoped build-only adapter for Expo 54.0.28 / tar 8.0.2');
NODE
npx --no-install expo prebuild --platform android --no-install
(cd android && ./gradlew --no-daemon :app:assembleRelease)
apk=android/app/build/outputs/apk/release/app-release.apk
test -s "$apk"
tools="$(find "$ANDROID_HOME/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -1)"
test -x "$tools/aapt" && test -x "$tools/apksigner"
"$tools/aapt" dump badging "$apk" > /tmp/mwd-closure-badging.txt
grep -q "^package: name='com.monedamundial.labclosure'" /tmp/mwd-closure-badging.txt
"$tools/aapt" dump permissions "$apk" > /tmp/mwd-closure-permissions.txt
for permission in INTERNET READ_EXTERNAL_STORAGE WRITE_EXTERNAL_STORAGE SYSTEM_ALERT_WINDOW; do
  if grep -Fq "android.permission.$permission'" /tmp/mwd-closure-permissions.txt; then
    echo "REJECTED: $permission permission present" >&2; exit 1
  fi
done
"$tools/aapt" dump xmltree "$apk" AndroidManifest.xml > /tmp/mwd-closure-manifest.txt
python3 - <<'PY'
import re
from pathlib import Path
manifest=Path('/tmp/mwd-closure-manifest.txt').read_text()
def attr(name):
    return re.findall(r'^\s*A: android:'+name+r'(?:\(0x[0-9a-fA-F]+\))?=\(type 0x12\)0x([0-9a-fA-F]+)\s*
mkdir -p closure-artifacts
cp "$apk" closure-artifacts/moneda-mundial-lab-cierre.apk
"$tools/apksigner" verify --print-certs closure-artifacts/moneda-mundial-lab-cierre.apk > closure-artifacts/signature.txt
cp /tmp/mwd-closure-badging.txt closure-artifacts/badging.txt
cp /tmp/mwd-closure-permissions.txt closure-artifacts/permissions.txt
cp /tmp/mwd-closure-manifest.txt closure-artifacts/manifest.txt
printf '%s\n' "$revision" > closure-artifacts/source-commit.txt
(cd closure-artifacts && sha256sum moneda-mundial-lab-cierre.apk > SHA256SUMS)
echo 'Candidate built and inspected. Not installed, published or accepted for financial operations.'
,manifest,re.M)
backup=attr('allowBackup')
assert len(backup)==1 and int(backup[0],16)==0, 'Backup restriction missing'
assert all(int(v,16)==0 for v in attr('debuggable')), 'Debuggable APK'
print('PASS offline permission, backup and debuggability checks')
PY
mkdir -p closure-artifacts
cp "$apk" closure-artifacts/moneda-mundial-lab-cierre.apk
"$tools/apksigner" verify --print-certs closure-artifacts/moneda-mundial-lab-cierre.apk > closure-artifacts/signature.txt
cp /tmp/mwd-closure-badging.txt closure-artifacts/badging.txt
cp /tmp/mwd-closure-permissions.txt closure-artifacts/permissions.txt
printf '%s\n' "$revision" > closure-artifacts/source-commit.txt
(cd closure-artifacts && sha256sum moneda-mundial-lab-cierre.apk > SHA256SUMS)
echo 'Candidate built and inspected. Not installed, published or accepted for financial operations.'
