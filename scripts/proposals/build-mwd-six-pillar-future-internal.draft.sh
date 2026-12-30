#!/usr/bin/env bash
# HARDENED FUTURE candidate draft build only after separate explicit owner approval.
# Does not invoke the frozen or additional UI harnesses.
# No artifact upload, installation, publication, hosted credentials or funds.
set -euo pipefail
umask 077
[[ $# == 1 && "$1" == MWD_FUTURE_OFFLINE_BUILD_AUTHORIZED ]] || exit 2
: "${RUNNER_TEMP:?}" "${JAVA_HOME:?}" "${ANDROID_HOME:?}"
work="$(pwd -P)"
[[ "$work" == "$(realpath "$RUNNER_TEMP")"/mwd-tracking-build.* ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || exit 2
[[ "$(id -u)" != 0 && -z "$(git remote)" && -z "$(git status --porcelain --untracked-files=all)" ]] || exit 2
[[ "$(node --version)" == v22.24.0 ]] || exit 2
src=scripts/proposals
test "$(git hash-object --no-filters "$src/mwd-future-offline-source-gate.draft.cjs")" = a35c40d60e5dd5414eaec0bae3a4b02fb30ce590
node "$src/mwd-future-offline-source-gate.draft.cjs" MWD_FUTURE_OFFLINE_SOURCE_GATE_AUTHORIZED
test "$(git hash-object --no-filters "$src/adapt-expo54-tar8.manual.cjs")" = 5958c79465d0d2162c8338bddb94623abc6adb8a
test "$(git hash-object --no-filters "$src/verify-mwd-expo-prebuild-package-transition.manual.cjs")" = d08a14fa099018bd373add3140d584e08241de8b
test "$(git hash-object --no-filters "$src/inspect-mwd-tracking-apk.manual.py")" = 27a69e566587823394db187efeb199278325fe3d
test "$(git hash-object --no-filters package.json)" = ab6a7c6c173b46a6e0e6271e1a879d8553cc70f0
printf '%s  package-lock.json\n' 1a956117d2153e261013e78d99e65e711ae798fdfc403813ac209e89ef1af764 | sha256sum -c -
sha256sum \
  "App.js" \
  "demo-data-boundary.js" \
  "OfflineDigitalAssetScenarioLab.draft.jsx" \
  "OfflineRemittanceReviewPreview.draft.jsx" \
  "OfflineSixPillarRemittanceWithReview.draft.jsx" \
  "OfflineSixPillarWithReviewApp.draft.jsx" \
  "OfflineThreePillarScenarioLab.draft.jsx" \
  "intelligence/budget.js" \
  "intelligence/goalPlan.js" \
  "intelligence/scenario.js" \
  "nexus/allocation.js" \
  "nexus/commitment.js" \
  "nexus/consentPreview.js" \
  "nexus/request.js" \
  "pay/recipientInput.js" \
  "pay/transferIntent.js" \
  "remittances/quoteConfirmation.js" \
  "remittances/quotePreview.js" \
  "remittances/quoteReview.js" \
  "remittances/quoteReviewSession.draft.js" \
  "remittances/recipientDraft.js" \
  "remittances/transferAcknowledgment.js" \
  "remittances/transferDraft.js" \
  "remittances/trackingReviewBinding.draft.js" \
  "scripts/proposals/mwd-asset-example-projection.draft.cjs" \
  "scripts/proposals/mwd-interactive-pillar-examples.draft.js" \
  "scripts/proposals/mwd-parallel-financial-boundaries.manual.cjs" \
  "scripts/proposals/mwd-remittance-complete-reconciliation.manual.cjs" \
  "scripts/proposals/mwd-remittance-dual-reconciliation.manual.cjs" \
  "scripts/proposals/mwd-remittance-fixture-snapshot.manual.cjs" \
  "scripts/proposals/mwd-remittance-funding-reconciliation.manual.cjs" \
  "scripts/proposals/mwd-remittance-fx-arithmetic.manual.cjs" \
  "scripts/proposals/mwd-remittance-order-lifecycle.manual.cjs" \
  "scripts/proposals/mwd-remittance-payout-reconciliation.manual.cjs" \
  "scripts/proposals/mwd-remittance-receipt-session.manual.cjs" \
  "scripts/proposals/mwd-remittance-refund-reconciliation.manual.cjs" \
  "scripts/proposals/mwd-remittance-tracking-view.manual.cjs" \
  "scripts/proposals/mwd-stable-redemption-transition.manual.cjs" \
  "scripts/proposals/mwd-tracking-decimal-quote.manual.cjs" \
  "scripts/proposals/mwd-tracking-scenario-accounting.manual.cjs" \
  "scripts/proposals/mwd-variable-allocation-transition.manual.cjs" \
  "app.json" \
  "package-lock.json" \
  "eas.json" \
  "scripts/proposals/adapt-expo54-tar8.manual.cjs" \
  "scripts/proposals/verify-mwd-expo-prebuild-package-transition.manual.cjs" \
  "scripts/proposals/inspect-mwd-tracking-apk.manual.py" \
  "scripts/proposals/mwd-six-pillar-host-runtime.draft.py" \
  "scripts/proposals/mwd-future-remittance-review-ui-checks.draft.py" \
  "scripts/proposals/mwd-interactive-pillar-ui-cases.draft.py" \
  "scripts/proposals/mwd-asset-scenario-ui-cases.draft.py" \
  "scripts/proposals/mwd-future-offline-source-manifest.draft.json" \
  "scripts/proposals/mwd-future-offline-source-gate.draft.cjs" \
  "scripts/proposals/build-mwd-six-pillar-future-internal.draft.sh" > reviewed-inputs.sha256
mkdir "$work/clean-home"
clean=(env -i "PATH=$PATH" "HOME=$work/clean-home" "JAVA_HOME=$JAVA_HOME" "ANDROID_HOME=$ANDROID_HOME" "ANDROID_SDK_ROOT=$ANDROID_HOME" CI=1 EXPO_NO_TELEMETRY=1 EXPO_NO_DOTENV=1 LC_ALL=C)
# Existing lock and proven SDK54/tar8 build adapter; do not adopt the draft lock.
"${clean[@]}" npm ci --ignore-scripts --no-audit --no-fund
"${clean[@]}" npm audit --package-lock-only --omit=dev --audit-level=low
"${clean[@]}" npm rebuild --no-audit --no-fund
sha256sum --check --strict reviewed-inputs.sha256
test "$(sha256sum node_modules/expo/node_modules/@expo/cli/build/src/utils/npm.js | cut -d ' ' -f 1)" = 2d2e70e60b45b7a6f5e5ca8b950a7daa40ca2004632bedf77f1f78323d84ebc7
"${clean[@]}" node "$src/adapt-expo54-tar8.manual.cjs" "$work"
test "$(sha256sum node_modules/expo/node_modules/@expo/cli/build/src/utils/npm.js | cut -d ' ' -f 1)" = f78ec524734ffd16d35a3addeb98d24108b31afd21b6a210bec8c48103f7905f
cp package.json "$work/package-before-prebuild.json"
sha256sum --check --strict reviewed-inputs.sha256
"${clean[@]}" ./node_modules/.bin/expo prebuild --platform android --no-install
test "$(git hash-object --no-filters package-before-prebuild.json)" = ab6a7c6c173b46a6e0e6271e1a879d8553cc70f0
sha256sum --check --strict reviewed-inputs.sha256
"${clean[@]}" node "$src/verify-mwd-expo-prebuild-package-transition.manual.cjs" MWD_PREBUILD_PACKAGE_TRANSITION_AUTHORIZED "$work/package-before-prebuild.json" package.json
sha256sum package.json >> reviewed-inputs.sha256
sha256sum --check --strict reviewed-inputs.sha256
# Dependency and Android toolchain downloads may be needed in this temporary job.
(cd android && "${clean[@]}" ./gradlew :app:assembleRelease --no-daemon -PreactNativeArchitectures=arm64-v8a,x86_64)
sha256sum --check --strict reviewed-inputs.sha256
apk=android/app/build/outputs/apk/release/app-release.apk
test -s "$apk" && test ! -L "$apk"
mapfile -t tools < <(find "$ANDROID_HOME/build-tools" -mindepth 2 -maxdepth 2 -type f -name apksigner -executable | sort -V)
test "${#tools[@]}" -gt 0
signer="${tools[-1]}"
analyzer="$ANDROID_HOME/cmdline-tools/latest/bin/apkanalyzer"
test -x "$analyzer"
# Internal-only disposable certificate, not a release identity.
export MWD_KEY_PASS="$(openssl rand -hex 24)"
keytool -genkeypair -keystore "$work/internal.p12" -storetype PKCS12 -storepass:env MWD_KEY_PASS -keypass:env MWD_KEY_PASS -alias internal -keyalg RSA -keysize 2048 -validity 365 -dname 'CN=Moneda Mundial Future DEMO Internal Only'
"$signer" sign --ks "$work/internal.p12" --ks-key-alias internal --ks-pass env:MWD_KEY_PASS --key-pass env:MWD_KEY_PASS --out "$work/internal.apk" "$apk"
unset MWD_KEY_PASS
rm -f "$work/internal.p12"
sha256sum internal.apk > apk.sha256
"$signer" verify --verbose --print-certs internal.apk > signature.txt
cat signature.txt
grep -Fxq Verifies signature.txt
grep -Fxq 'Number of signers: 1' signature.txt
grep -Eq '^Verified using v2 scheme .*: true$' signature.txt
grep -Eq '^Verified using v3 scheme .*: true$' signature.txt
"$analyzer" manifest print internal.apk > manifest.xml
"${clean[@]}" python3 -I -B "$src/inspect-mwd-tracking-apk.manual.py" MWD_TRACKING_APK_INSPECTION_AUTHORIZED manifest.xml internal.apk
sha256sum --check --strict apk.sha256
cat apk.sha256
stat -c 'APK bytes: %s' internal.apk
echo 'PASS: future six-pillar internal APK built, signed and statically inspected. Not uploaded, retained, installed, published or runtime-accepted.'
