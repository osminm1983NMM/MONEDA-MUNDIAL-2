#!/usr/bin/env bash
# Unexecuted private-host adaptation of the protected cloud build.
# Run only with explicit approval on a trusted, disposable Ubuntu build environment.
# Requires network for reviewed dependencies; no production credentials or device access.
set -euo pipefail
umask 077
[[ $# == 3 && "$1" == MWD_PRIVATE_INTEGRITY_BUILD_AUTHORIZED ]] || exit 2
[[ "$(id -u)" != 0 && "$(uname -s)" == Linux && -z "${CI:-}" && -z "${GITHUB_ACTIONS:-}" ]] || exit 2
src="$(realpath -e "$2")"
out="$(realpath -e "$3")"
[[ -d "$out" && "$(stat -c %u "$out")" == "$(id -u)" && "$(stat -c %a "$out")" == 700 ]] || exit 2
[[ "$src" != "$out" && "$out" != "$src/"* ]] || exit 2
[[ -d "$src/.git" && -z "$(git -C "$src" status --porcelain --untracked-files=all)" ]] || exit 2
: "${ANDROID_HOME:?Existing trusted SDK required}" "${JAVA_HOME:?Existing JDK 17 required}"
[[ "$(node --version)" == v22.24.0 ]]
"$JAVA_HOME/bin/java" -version 2>&1 | grep -Eq 'version "17([.]|")'
for var in ANDROID_SERIAL ADB_SERVER_SOCKET ANDROID_ADB_SERVER_ADDRESS ANDROID_ADB_SERVER_PORT; do
  [[ -z "${!var:-}" ]] || exit 2
done
RUNNER_TEMP="$(mktemp -d "$out/.mwd-private-work.XXXXXXXX")"
export RUNNER_TEMP
trap 'rm -rf -- "$RUNNER_TEMP"' EXIT
GITHUB_WORKSPACE="$RUNNER_TEMP/harness"
git clone --local --no-hardlinks --no-checkout "$src" "$GITHUB_WORKSPACE"
git -C "$GITHUB_WORKSPACE" checkout --detach 4e5d5675e64767c8a13ec297eff208e4682a673c
git -C "$GITHUB_WORKSPACE" remote remove origin
git -C "$src" show 261c6ebd3f4ff59aa931218b002451534ea1dcd5:scripts/proposals/mwd-private-apk-handoff.manual.py > "$RUNNER_TEMP/handoff.py"
[[ "$(git -C "$src" hash-object "$RUNNER_TEMP/handoff.py")" == 4300e16c9b17b2b5910719db88ea44f4da984faa ]]
cd "$GITHUB_WORKSPACE"
test "$(git rev-parse HEAD)" = 4e5d5675e64767c8a13ec297eff208e4682a673c
test -z "$(git status --porcelain --untracked-files=all)"
test "$(git hash-object scripts/proposals/verify-mwd-integrity-candidate-inputs.manual.sh)" = 68c33896bb0c625760e90e938171f6a009cd5f02
test "$(git hash-object scripts/proposals/mwd-stage-offline-integrity-demo.manual.sh)" = c231c3da0b56c5bbfa147810417f09de18a2ce84
work="$(mktemp -d "$RUNNER_TEMP/mwd-offline-demo.XXXXXXXX")"
git clone --local --no-hardlinks --no-checkout "$GITHUB_WORKSPACE" "$work"
cd "$work"
git checkout --detach e2829b5ee609e973597358020b13b5e1ec6ba93c
git remote remove origin
bash "$GITHUB_WORKSPACE/scripts/proposals/verify-mwd-integrity-candidate-inputs.manual.sh" MWD_INTEGRITY_CANDIDATE_VERIFY_AUTHORIZED
bash "$GITHUB_WORKSPACE/scripts/proposals/mwd-stage-offline-integrity-demo.manual.sh" MWD_STAGE_OFFLINE_INTEGRITY_DEMO_AUTHORIZED
test "$(git hash-object scripts/proposals/inspect-mwd-offlinedemo-manifest.manual.py)" = 191c92cfd916f354886c87d83100fa2e7fa35a47
# Prior synthetic results are evidence at the frozen revision, not runtime acceptance.
git show 10dc55eef277e4cd3444ad2c553f09eb8fae542d:scripts/proposals/adapt-expo54-tar8.manual.cjs > adapter.cjs
test "$(git hash-object adapter.cjs)" = 5958c79465d0d2162c8338bddb94623abc6adb8a
printf '%s  package-lock.json\n' 8e0a63d582d673daf85ef3d0411af5c538c9031ef0178edd26c102d4f6362d08 | sha256sum -c -
sha256sum App.js app.json package-lock.json scripts/proposals/*.manual.cjs scripts/proposals/*.manual.jsx scripts/proposals/inspect-mwd-offlinedemo-manifest.manual.py scripts/proposals/check-mwd-offlinedemo-manifest-12.manual.py > reviewed-inputs.sha256
mkdir "$work/clean-home"
clean=(env -i "PATH=$PATH" "HOME=$work/clean-home" "JAVA_HOME=$JAVA_HOME" "ANDROID_HOME=$ANDROID_HOME" "ANDROID_SDK_ROOT=$ANDROID_HOME" CI=1 EXPO_NO_TELEMETRY=1 LC_ALL=C)
"${clean[@]}" npm ci --ignore-scripts --no-audit --no-fund
"${clean[@]}" npm audit --package-lock-only --omit=dev --audit-level=low
"${clean[@]}" npm rebuild --no-audit --no-fund
test "$(sha256sum node_modules/expo/node_modules/@expo/cli/build/src/utils/npm.js | cut -d ' ' -f 1)" = 2d2e70e60b45b7a6f5e5ca8b950a7daa40ca2004632bedf77f1f78323d84ebc7
"${clean[@]}" node adapter.cjs "$work"
test "$(sha256sum node_modules/expo/node_modules/@expo/cli/build/src/utils/npm.js | cut -d ' ' -f 1)" = f78ec524734ffd16d35a3addeb98d24108b31afd21b6a210bec8c48103f7905f
test "$(git hash-object "$GITHUB_WORKSPACE/scripts/proposals/verify-mwd-expo-prebuild-package-transition.manual.cjs")" = d08a14fa099018bd373add3140d584e08241de8b
test "$(git hash-object package.json)" = 7bc12777e85d0c6bc94c6d223715faf7d092c865
cp package.json "$work/package-before-prebuild.json"
"${clean[@]}" ./node_modules/.bin/expo prebuild --platform android --no-install
"${clean[@]}" node "$GITHUB_WORKSPACE/scripts/proposals/verify-mwd-expo-prebuild-package-transition.manual.cjs" MWD_PREBUILD_PACKAGE_TRANSITION_AUTHORIZED "$work/package-before-prebuild.json" package.json
sha256sum package.json >> reviewed-inputs.sha256
sha256sum --check --strict reviewed-inputs.sha256
# Native dependency resolution requires network; no production credentials or endpoints.
(cd android && "${clean[@]}" ./gradlew :app:assembleRelease --no-daemon -PreactNativeArchitectures=arm64-v8a,x86_64)
sha256sum --check --strict reviewed-inputs.sha256
apk=android/app/build/outputs/apk/release/app-release.apk
test -s "$apk" && test ! -L "$apk"
mapfile -t tools < <(find "$ANDROID_HOME/build-tools" -mindepth 2 -maxdepth 2 -type f -name apksigner -executable | sort -V)
test "${#tools[@]}" -gt 0
signer="${tools[-1]}"
analyzer="$ANDROID_HOME/cmdline-tools/latest/bin/apkanalyzer"
test -x "$analyzer"
# Replace any template debug signing with a disposable internal-only certificate.
export MWD_KEY_PASS="$(openssl rand -hex 24)"
keytool -genkeypair -keystore "$work/internal.p12" -storetype PKCS12 -storepass:env MWD_KEY_PASS -keypass:env MWD_KEY_PASS -alias internal -keyalg RSA -keysize 2048 -validity 365 -dname 'CN=Moneda Mundial DEMO Internal Only'
"$signer" sign --ks "$work/internal.p12" --ks-key-alias internal --ks-pass env:MWD_KEY_PASS --key-pass env:MWD_KEY_PASS --out "$work/internal.apk" "$apk"
unset MWD_KEY_PASS
rm -f "$work/internal.p12"
sha256sum internal.apk > apk.sha256
"$signer" verify --verbose --print-certs internal.apk > signature.txt
cat signature.txt
grep -Fxq Verifies signature.txt
grep -Fxq 'Number of signers: 1' signature.txt
grep -Eq '^Verified using v[23] scheme .*: true$' signature.txt
"$analyzer" manifest print internal.apk > manifest.xml
# Explicit restricted policy: actual subset must be reviewed against this list.
python3 -I -B - <<'PY'
import runpy, pathlib, xml.etree.ElementTree as ET, zipfile
ns='{http://schemas.android.com/apk/res/android}'
data=pathlib.Path('manifest.xml').read_bytes()
root=ET.fromstring(data)
actual={e.get(ns+'name','') for e in root if e.tag.startswith('uses-permission')}
policy={'android.permission.VIBRATE','com.monedamundial.app.offlinedemo.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'}
if not actual<=policy: raise SystemExit('Unexpected permissions: '+str(sorted(actual-policy)))
inspect=runpy.run_path('scripts/proposals/inspect-mwd-offlinedemo-manifest.manual.py')['inspect_manifest']
print('Manifest package and restricted permissions verified:',inspect(data,actual))
with zipfile.ZipFile('internal.apk') as z:
    entries=z.infolist()
    names={e.filename for e in entries}
    if len(names)!=len(entries) or not {'AndroidManifest.xml','classes.dex'}<=names or z.testzip() is not None:
        raise SystemExit('Invalid APK archive')
    for abi,machine in [('arm64-v8a',183),('x86_64',62)]:
        libs=[e for e in entries if e.filename.startswith('lib/'+abi+'/') and e.filename.endswith('.so')]
        if not libs: raise SystemExit('Missing ABI '+abi)
        for e in libs:
            with z.open(e) as f: h=f.read(64)
            if len(h)!=64 or h[:7]!=b'\x7fELF\x02\x01\x01' or int.from_bytes(h[18:20],'little')!=machine: raise SystemExit('Invalid ABI '+abi)
        print('Verified ELF64 ABI:',abi,len(libs))
PY
sha256sum --check --strict apk.sha256
cat apk.sha256
sha256sum manifest.xml
stat -c 'APK bytes: %s' internal.apk
cert="$(sed -n 's/^Signer #1 certificate SHA-256 digest: //p' signature.txt)"
digest="$(cut -d ' ' -f 1 apk.sha256)"
[[ "$cert" =~ ^[a-f0-9]{64}$ && "$digest" =~ ^[a-f0-9]{64}$ ]]
env -i PATH="$PATH" HOME="$work/clean-home" LC_ALL=C python3 -I -B "$RUNNER_TEMP/handoff.py" MWD_PRIVATE_APK_HANDOFF_AUTHORIZED --apk "$work/internal.apk" --sha256 "$digest" --signer-sha256 "$cert" --revision e2829b5ee609e973597358020b13b5e1ec6ba93c --output-parent "$out" --confirm-private-local-host
echo 'Local handoff complete; runtime acceptance remains pending. No APK installed or published.'
