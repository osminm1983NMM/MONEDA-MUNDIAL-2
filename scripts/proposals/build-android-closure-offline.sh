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
 !c.android.blockedPermissions?.includes('android.permission.INTERNET') ||
 c.extra?.eas?.projectId || c.extra?.mwdVariant!=='closure-local') throw Error('UNSAFE_CANDIDATE_CONFIG');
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
if grep -Fq 'android.permission.INTERNET' /tmp/mwd-closure-permissions.txt; then
  echo 'REJECTED: INTERNET permission present' >&2; exit 1
fi
mkdir -p closure-artifacts
cp "$apk" closure-artifacts/moneda-mundial-lab-cierre.apk
"$tools/apksigner" verify --print-certs closure-artifacts/moneda-mundial-lab-cierre.apk > closure-artifacts/signature.txt
cp /tmp/mwd-closure-badging.txt closure-artifacts/badging.txt
cp /tmp/mwd-closure-permissions.txt closure-artifacts/permissions.txt
printf '%s\n' "$revision" > closure-artifacts/source-commit.txt
(cd closure-artifacts && sha256sum moneda-mundial-lab-cierre.apk > SHA256SUMS)
echo 'Candidate built and inspected. Not installed, published or accepted for financial operations.'
