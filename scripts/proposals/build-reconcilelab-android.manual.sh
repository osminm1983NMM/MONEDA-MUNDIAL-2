#!/usr/bin/env bash
# Manual preparation/build only, on a disposable VM with no project credentials.
# Requires separately approved synthetic test evidence for the reviewed source.
# Does not publish, install, or invoke EAS; dependency downloads require network.
set -euo pipefail
umask 077
if [[ $# != 5 || "$1" != MWD_ANDROID_BUILD_AUTHORIZED ]]; then
  echo 'Usage: script MWD_ANDROID_BUILD_AUTHORIZED reviewed_revision new_output_directory evidence_directory independently_approved_manifest_sha256' >&2
  exit 64
fi
revision="$2"
[[ "$revision" =~ ^[0-9a-f]{40}$ ]]
root="$(git rev-parse --show-toplevel)"
cd "$root"
export GIT_NO_LAZY_FETCH=1
test -z "$(git status --porcelain --untracked-files=all)"
test "$(git rev-parse HEAD)" = "$revision"
git merge-base --is-ancestor 4dd3f1ec38f83f102d89caeb3c9b73964951a068 "$revision"
test "$(git rev-parse "$revision:App.js")" = d812dbf5cda15534be034ce7501f1e4eab0fdc52
test "$(git rev-parse "$revision:app.json")" = 6c698661419ff56f55fb4b6f4852766eabf759a0
test "$(git rev-parse "$revision:package-lock.json")" = 4f5077ce746b0f042e7ce88b85d9212f0b81bb9b
test "$(git rev-parse "$revision:package.json")" = 7bc12777e85d0c6bc94c6d223715faf7d092c865
test "$(git rev-parse "$revision:PartnerRegistryScreen.js")" = c5fb5bc30550b835a9fb87bc2afdb3e49342687a
test "$(git rev-parse "$revision:auth-storage.js")" = 56c08654c79860615322084e3f6e64af11684263
test "$(git rev-parse "$revision:candidate-financial-guards.js")" = fc311951064c2335a117a5c86e985296f3e3568b
test "$(git rev-parse "$revision:candidate-receipt-reader.js")" = a687d02f8bf83ffc47d50645d31b8f0db3c6084b
output="$(realpath -m -- "$3")"
case "$output/" in "$root/"*) echo 'Output must be outside repository' >&2; exit 64;; esac
test ! -e "$output" && test ! -L "$output"
stage="$(mktemp -d)"
delivery_stage=''
cleanup() {
  rm -rf -- "$stage"
  if [[ -n "$delivery_stage" ]]; then rm -rf -- "$delivery_stage"; fi
}
trap cleanup EXIT
mkdir "$stage/source" "$stage/home" "$stage/evidence"
# The manifest digest must come from an independently reviewed, trusted validation
# run. A locally computed digest alone is not approval or authentication.
evidence="$(realpath -e -- "$4")"
approved_manifest="$5"
[[ "$approved_manifest" =~ ^[0-9a-f]{64}$ ]]
case "$evidence/" in "$root/"*) echo 'Evidence must be outside repository' >&2; exit 64;; esac
test -d "$evidence"
# Read a private snapshot of only the fixed evidence files, not arbitrary manifest paths.
python3 -I - "$evidence" "$stage/evidence" "$approved_manifest" "$revision" <<'PY'
import hashlib, os, re, stat, sys
from pathlib import Path
source, target = map(Path, sys.argv[1:3])
approved, revision = sys.argv[3:5]
def require(ok, why):
    if not ok:
        raise SystemExit('REJECT EVIDENCE: '+why)
names = ('scope.txt', 'javascript.log', 'accounting.log', 'result.txt')
def snapshot(name, limit):
    fd = os.open(source/name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as f:
        require(stat.S_ISREG(os.fstat(f.fileno()).st_mode), 'not a regular file: '+name)
        data = f.read(limit+1)
    require(len(data)<=limit, 'oversized '+name)
    (target/name).write_bytes(data)
    return data
manifest = snapshot('SHA256SUMS', 4096)
require(hashlib.sha256(manifest).hexdigest()==approved, 'manifest differs from independently approved digest')
entries = {}
for line in manifest.decode('ascii').splitlines():
    m = re.fullmatch(r'([0-9a-f]{64})  ([a-zA-Z.]+)', line)
    require(m is not None, 'invalid manifest entry')
    digest, name = m.groups()
    require(name in names and name not in entries, 'unexpected or repeated manifest entry')
    entries[name] = digest
require(set(entries)==set(names), 'manifest missing required files')
contents = {}
for name in names:
    data = snapshot(name, 16*1024*1024)
    require(hashlib.sha256(data).hexdigest()==entries[name], 'hash mismatch: '+name)
    contents[name] = data.decode('utf-8')
scope = contents['scope.txt'].splitlines()
require(len(scope)==4 and scope[0]=='checkout='+revision, 'evidence is not for exact build revision')
require(scope[1]=='javascript_source=79e82a34b0b1a446bf05af1e57e39f2933674f4a', 'unexpected reviewed JavaScript source')
require(re.fullmatch(r'node_image=sha256:[0-9a-f]{64}', scope[2]) is not None, 'missing Node image identity')
require(re.fullmatch(r'postgres_image=sha256:[0-9a-f]{64}', scope[3]) is not None, 'missing PostgreSQL image identity')
require(scope[2].split('=',1)[1]!=scope[3].split('=',1)[1], 'identical image IDs')
require(contents['result.txt'].splitlines()==['PASS: combined synthetic gate only. Hosted functionality, APK build and emulator acceptance remain unverified.'], 'integrated gate did not pass')
js = contents['javascript.log'].splitlines()
for label, expected in (('tests', 73), ('pass', 73), ('fail', 0), ('skipped', 0), ('cancelled', 0), ('todo', 0)):
    marker = f'# {label} {expected}'
    # Reject contradictory or malformed counters as well as repeated exact lines.
    candidates = [line for line in js if re.match(r'^\s*#\s*'+label+r'\b', line)]
    require(candidates == [marker], 'missing or ambiguous summary: '+marker)
require('Rehearsal: baseline, mismatch rejection, restoration and transfer replay completed. No real server or RPC tested.' in contents['accounting.log'].splitlines(), 'missing accounting completion')
print('PASS: reviewed evidence integrity and exact revision binding; not hosted or APK acceptance.')
PY
# Only reviewed build inputs; no git metadata, CI files, project credentials or SQL.
git archive "$revision" App.js PartnerRegistryScreen.js auth-storage.js candidate-financial-guards.js candidate-receipt-reader.js app.json package.json package-lock.json | tar -xf - -C "$stage/source"
cd "$stage/source"
for gate in 'const DEMO_NETWORK_APPROVED = false;' 'const DEMO_RECEIPT_HISTORY_ENABLED = false;' 'const supabase = null;'; do
  grep -Fxq "$gate" App.js
done
lock_before="$(sha256sum package-lock.json | cut -d ' ' -f 1)"
# Snapshot the reviewed application/configuration files before running third-party tools.
sha256sum App.js PartnerRegistryScreen.js auth-storage.js candidate-financial-guards.js candidate-receipt-reader.js app.json package-lock.json > "$stage/source-inputs.sha256"
cp -- package.json "$stage/reviewed-package.json"
check_reviewed_inputs() {
  sha256sum --check --strict "$stage/source-inputs.sha256"
  # Expo prebuild may add npm scripts; it must not silently change dependency
  # declarations, overrides, or the JavaScript entry point of the reviewed build.
  "${clean[@]}" node - "$stage/reviewed-package.json" "$stage/source/package.json" <<'NODE'
const fs = require('node:fs');
const assert = require('node:assert/strict');
const before = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const after = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
for (const key of ['name', 'version', 'private', 'main', 'dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies', 'overrides', 'resolutions']) {
  assert.deepStrictEqual(after[key], before[key], 'Reviewed package field changed: '+key);
}
NODE
}
: "${ANDROID_HOME:?Configure trusted Android SDK in disposable VM}"
: "${JAVA_HOME:?Configure trusted JDK 17 in disposable VM}"
# Fresh HOME and a minimal environment; never pass tokens or existing signing keys.
clean=(env -i "PATH=$PATH" "HOME=$stage/home" "ANDROID_HOME=$ANDROID_HOME" "ANDROID_SDK_ROOT=$ANDROID_HOME" "JAVA_HOME=$JAVA_HOME" CI=1 EXPO_NO_TELEMETRY=1 LC_ALL=C)
"${clean[@]}" node -e 'if(process.versions.node.split(".")[0]!=="22")process.exit(1)'
{
  "${clean[@]}" node --version
  "${clean[@]}" npm --version
} > "$stage/javascript-toolchain.txt"
check_reviewed_inputs
"${clean[@]}" java -version 2>"$stage/java-version"
grep -Eq 'version "17([.]|")' "$stage/java-version"
"${clean[@]}" npm ci --no-audit --no-fund --engine-strict
check_reviewed_inputs
audit_rc=0
"${clean[@]}" npm audit --package-lock-only --omit=dev --audit-level=low --json > "$stage/audit.json" || audit_rc=$?
"${clean[@]}" node - "$stage/audit.json" "$audit_rc" <<'NODE'
const fs=require('node:fs');
const report=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
console.log(JSON.stringify({audit_exit:Number(process.argv[3]),error:report.error||null,counts:report.metadata?.vulnerabilities,findings:Object.keys(report.vulnerabilities||{})},null,2));
if(process.argv[3]!=='0'||report.error||report.metadata?.vulnerabilities?.total!==0||Object.keys(report.vulnerabilities||{}).length)process.exit(1);
NODE
"${clean[@]}" ./node_modules/.bin/expo install --check
"${clean[@]}" ./node_modules/.bin/expo export --platform android --output-dir "$stage/bundle"
check_reviewed_inputs
"${clean[@]}" ./node_modules/.bin/expo prebuild --platform android --no-install
check_reviewed_inputs
(cd android && "${clean[@]}" ./gradlew :app:assembleRelease --no-daemon)
check_reviewed_inputs
test "$(sha256sum package-lock.json | cut -d ' ' -f 1)" = "$lock_before"
apk=android/app/build/outputs/apk/release/app-release.apk
test -f "$apk" && test -s "$apk" && test ! -L "$apk"
# Prepare the complete internal package on the destination filesystem, then
# rename only after all fixed evidence files and checksums are written.
# A failed copy must not leave a seemingly complete final output directory.
delivery_stage="$(mktemp -d -- "${output}.partial.XXXXXXXX")"
cp -- "$apk" "$delivery_stage/candidate-INTERNAL-NOT-VALIDATED.apk"
cp -- "$stage/audit.json" "$stage/java-version" "$stage/javascript-toolchain.txt" "$stage/source-inputs.sha256" "$stage/reviewed-package.json" "$delivery_stage/"
cp -R -- "$stage/evidence" "$delivery_stage/synthetic-evidence"
printf '%s\n' "$approved_manifest" > "$delivery_stage/approved-evidence-manifest.sha256"
printf '%s\n' "$revision" > "$delivery_stage/revision.txt"
printf '%s\n' "$lock_before" > "$delivery_stage/dependency-lock.sha256"
printf '%s\n' 'INTERNAL ONLY: binary inspection and emulator acceptance pending.' > "$delivery_stage/STATUS.txt"
(
  cd "$delivery_stage"
  sha256sum candidate-INTERNAL-NOT-VALIDATED.apk > SHA256SUMS
  sha256sum candidate-INTERNAL-NOT-VALIDATED.apk SHA256SUMS audit.json java-version \
    javascript-toolchain.txt source-inputs.sha256 reviewed-package.json \
    approved-evidence-manifest.sha256 revision.txt dependency-lock.sha256 STATUS.txt \
    synthetic-evidence/{SHA256SUMS,scope.txt,javascript.log,accounting.log,result.txt} > PACKAGE-SHA256SUMS
  sha256sum --check --strict PACKAGE-SHA256SUMS
)
# Never overwrite an existing final directory, including one created concurrently.
mv -T --no-clobber -- "$delivery_stage" "$output"
test ! -e "$delivery_stage" && test ! -L "$delivery_stage"
delivery_stage=''
echo 'Internal build only. Do not distribute: signer, manifest and emulator acceptance are pending.'
