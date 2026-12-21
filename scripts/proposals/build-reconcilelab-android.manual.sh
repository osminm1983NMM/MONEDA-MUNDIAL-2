#!/usr/bin/env bash
# Manual preparation/build only, on a disposable VM with no project credentials.
# Requires separately approved synthetic test evidence for the reviewed source.
# Does not publish, install, or invoke EAS; dependency downloads require network.
set -euo pipefail
umask 077
if [[ $# != 3 || "$1" != MWD_ANDROID_BUILD_AUTHORIZED ]]; then
  echo 'Usage: script MWD_ANDROID_BUILD_AUTHORIZED reviewed_revision new_output_directory' >&2
  exit 64
fi
revision="$2"
[[ "$revision" =~ ^[0-9a-f]{40}$ ]]
root="$(git rev-parse --show-toplevel)"
cd "$root"
export GIT_NO_LAZY_FETCH=1
test -z "$(git status --porcelain --untracked-files=all)"
test "$(git rev-parse HEAD)" = "$revision"
git merge-base --is-ancestor 0653a6fa9d6eea7bf1fe98cbf3e8941b1f6cffc8 "$revision"
test "$(git rev-parse "$revision:App.js")" = d812dbf5cda15534be034ce7501f1e4eab0fdc52
test "$(git rev-parse "$revision:app.json")" = 6c698661419ff56f55fb4b6f4852766eabf759a0
test "$(git rev-parse "$revision:package-lock.json")" = 1d56d406edaeeceb1d948d3977ced2103f5eb45d
test "$(git rev-parse "$revision:package.json")" = 94970755e6e13ac9e7ed965e7f1543dbc7e17019
test "$(git rev-parse "$revision:PartnerRegistryScreen.js")" = c5fb5bc30550b835a9fb87bc2afdb3e49342687a
test "$(git rev-parse "$revision:auth-storage.js")" = 56c08654c79860615322084e3f6e64af11684263
test "$(git rev-parse "$revision:candidate-financial-guards.js")" = 9a5b5a28f08989aeafb282665f8d41d452c4e858
test "$(git rev-parse "$revision:candidate-receipt-reader.js")" = a687d02f8bf83ffc47d50645d31b8f0db3c6084b
output="$(realpath -m -- "$3")"
case "$output/" in "$root/"*) echo 'Output must be outside repository' >&2; exit 64;; esac
test ! -e "$output" && test ! -L "$output"
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
mkdir "$stage/source" "$stage/home"
# Only reviewed build inputs; no git metadata, CI files, project credentials or SQL.
git archive "$revision" App.js PartnerRegistryScreen.js auth-storage.js candidate-financial-guards.js candidate-receipt-reader.js app.json package.json package-lock.json | tar -xf - -C "$stage/source"
cd "$stage/source"
for gate in 'const DEMO_NETWORK_APPROVED = false;' 'const DEMO_RECEIPT_HISTORY_ENABLED = false;' 'const supabase = null;'; do
  grep -Fxq "$gate" App.js
done
lock_before="$(sha256sum package-lock.json | cut -d ' ' -f 1)"
: "${ANDROID_HOME:?Configure trusted Android SDK in disposable VM}"
: "${JAVA_HOME:?Configure trusted JDK 17 in disposable VM}"
# Fresh HOME and a minimal environment; never pass tokens or existing signing keys.
clean=(env -i "PATH=$PATH" "HOME=$stage/home" "ANDROID_HOME=$ANDROID_HOME" "ANDROID_SDK_ROOT=$ANDROID_HOME" "JAVA_HOME=$JAVA_HOME" CI=1 EXPO_NO_TELEMETRY=1 LC_ALL=C)
"${clean[@]}" node -e 'if(process.versions.node.split(".")[0]!=="22")process.exit(1)'
"${clean[@]}" java -version 2>"$stage/java-version"
grep -Eq 'version "17([.]|")' "$stage/java-version"
"${clean[@]}" npm ci --no-audit --no-fund --engine-strict
"${clean[@]}" npm audit --package-lock-only --omit=dev --audit-level=low --json > "$stage/audit.json"
node -e 'const a=require(process.argv[1]);if(a.error||a.metadata?.vulnerabilities?.total!==0)process.exit(1)' "$stage/audit.json"
"${clean[@]}" ./node_modules/.bin/expo install --check
"${clean[@]}" ./node_modules/.bin/expo export --platform android --output-dir "$stage/bundle"
"${clean[@]}" ./node_modules/.bin/expo prebuild --platform android --no-install
(cd android && "${clean[@]}" ./gradlew :app:assembleRelease --no-daemon)
test "$(sha256sum package-lock.json | cut -d ' ' -f 1)" = "$lock_before"
apk=android/app/build/outputs/apk/release/app-release.apk
test -f "$apk" && test -s "$apk" && test ! -L "$apk"
mkdir -- "$output"
cp -- "$apk" "$output/candidate-INTERNAL-NOT-VALIDATED.apk"
cp -- "$stage/audit.json" "$stage/java-version" "$output/"
printf '%s\n' "$revision" > "$output/revision.txt"
printf '%s\n' "$lock_before" > "$output/dependency-lock.sha256"
(cd "$output" && sha256sum candidate-INTERNAL-NOT-VALIDATED.apk > SHA256SUMS)
echo 'Internal build only. Do not distribute: signer, manifest and emulator acceptance are pending.'
