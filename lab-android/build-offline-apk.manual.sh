#!/usr/bin/env bash
# Explicit manual build only. Never run against the installed DEMO project.
# Requires Node 22, JDK 17, Android SDK/Gradle dependencies and both git cuts
# locally available. Dependency downloads may require internet; the resulting
# application uses local invented fixtures, not a financial backend.
set -euo pipefail
umask 077
[[ $# == 2 && "$1" == "--build-offline-lab-apk" ]] || {
  echo 'Usage: bash lab-android/build-offline-apk.manual.sh --build-offline-lab-apk /absolute/output-directory' >&2
  exit 2
}
repo="$(git rev-parse --show-toplevel)"
source=765248e04cf6f9a05df2a36b71d364caac10f183
deps=ab27747e04bd94bbe5ce63065baca74603738eca
[[ "$2" = /* && -d "$2" ]] || { echo 'Existing absolute output directory required' >&2; exit 2; }
output="$(cd "$2" && pwd -P)"
[[ "$output/" != "$repo/"* ]] || { echo 'Output must be outside the repository' >&2; exit 2; }
for file in Moneda-Mundial-LAB-offline.apk Moneda-Mundial-LAB-offline.sha256 Moneda-Mundial-LAB-offline-build.txt; do
  [[ ! -e "$output/$file" && ! -L "$output/$file" ]] || { echo 'Refusing to overwrite output' >&2; exit 2; }
done
[[ "$(node -p 'process.versions.node.split(".")[0]')" == 22 ]] || { echo 'Node 22 required' >&2; exit 2; }
java -version
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
[[ -n "$sdk" && -d "$sdk/build-tools" ]] || { echo 'Android SDK build-tools required' >&2; exit 2; }
git -C "$repo" cat-file -e "$source^{commit}"
git -C "$repo" cat-file -e "$deps^{commit}"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
copy_at(){
  local ref="$1" file="$2"
  mkdir -p "$stage/$(dirname "$file")"
  git -C "$repo" show "$ref:$file" > "$stage/$file"
}
copy_at "$deps" package.json
copy_at "$deps" package-lock.json
copy_at "$source" lab-android/App.js
for f in order-status-contract order-status-presentation identity-financial-wire-contract.draft; do
  copy_at "$source" "financial-sandbox/$f.cjs"
done
for f in async-host async-screen presentation; do
  copy_at "$source" "financial-sandbox/mobile/identity-financial-$f.draft.cjs"
done
printf '%s\n' "export {default} from './lab-android/App';" > "$stage/App.js"
printf '%s\n' '{"expo":{"name":"Moneda Mundial LAB Offline","slug":"moneda-mundial-lab-offline","version":"2.0.0","android":{"package":"com.monedamundial.laboffline"}}}' > "$stage/app.json"
cd "$stage"
export CI=1
npm ci --ignore-scripts --no-audit --no-fund
./node_modules/.bin/expo prebuild --platform android --no-install
test -f android/gradlew
# Release packaging bundles JS without depending on a Metro development server.
# Use the generated rehearsal signing configuration only; no store credentials.
(cd android && bash gradlew --no-daemon :app:assembleRelease)
apk="$stage/android/app/build/outputs/apk/release/app-release.apk"
test -s "$apk"
tools="$(find "$sdk/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -1)"
test -x "$tools/aapt"
test -x "$tools/apksigner"
"$tools/apksigner" verify --verbose "$apk"
actual="$("$tools/aapt" dump badging "$apk" | sed -n "s/^package: name='\([^']*\)'.*/\1/p")"
[[ "$actual" == com.monedamundial.laboffline ]] || { echo 'Unexpected APK identifier' >&2; exit 1; }
# Exclusive destination creation; do not install, publish or upload.
( set -o noclobber; cat "$apk" > "$output/Moneda-Mundial-LAB-offline.apk" )
(cd "$output" && set -o noclobber && sha256sum Moneda-Mundial-LAB-offline.apk > Moneda-Mundial-LAB-offline.sha256)
( set -o noclobber
  printf 'source=%s\ndependencies=%s\npackage=%s\nmode=offline synthetic UI rehearsal\n' "$source" "$deps" "$actual" > "$output/Moneda-Mundial-LAB-offline-build.txt"
)
echo 'Standalone rehearsal APK built and signature/package checked. No installation performed.'
