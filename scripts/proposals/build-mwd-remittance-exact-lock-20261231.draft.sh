#!/usr/bin/env bash
# Exact 2026-12-31 remittance candidate with independently verified audited lock overlay. Build only after explicit owner approval.
# Does not invoke the frozen or additional UI harnesses.
# No artifact upload, installation, publication, hosted credentials or funds.
set -euo pipefail
umask 077
[[ $# == 2 && "$1" == MWD_EXACT_LOCK_BUILD_AUTHORIZED ]] || exit 2
proof="$(realpath "$2")"
[[ -f "$proof" && ! -L "$2" ]] || exit 2
jq -e '.schema=="MWD_EXACT_SDK54_COMPATIBILITY_BUILD_PREREQUISITE_V1" and .status=="PASSED_COMPATIBILITY_ONLY" and .repository=="osminm1983NMM/MONEDA-MUNDIAL-2" and .workflowRunId==53001830725 and .workflowJobId==164109688705 and .activationCommit=="a9a9a985c683d7aaf83795f951682d28a8c99fef" and .packageBlob=="645ad7ab3a393f288eed3636c729a37adc3346d8" and .lockBlob=="9f69a9ad7cb8a5c254ea5c180af70fa1427d7e58" and .packageSha256=="a88610558d3a0342d0b25c98fe69896e722a36e477a5a6ab9e64ddc69a8cdad9" and .lockSha256=="27bc34075ab2f0ccd475b5d15f3945e4c2e5759e524be364554d620d66d7da79" and .checksTotal==43 and .baselineChecks==14 and .scopedChecks==29 and .artifactCount==0 and .auditTotal==0 and .buildAuthorized==false and .productionReady==false and .runtimeVerified==false' "$proof" >/dev/null
: "${RUNNER_TEMP:?}" "${JAVA_HOME:?}" "${ANDROID_HOME:?}"
work="$(pwd -P)"
[[ "$work" == "$(realpath "$RUNNER_TEMP")"/mwd-tracking-build.* ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || exit 2
[[ "$(id -u)" != 0 && -z "$(git remote)" && -z "$(git status --porcelain --untracked-files=all)" ]] || exit 2
[[ "$(node --version)" == v22.24.0 ]] || exit 2
test "$(git rev-parse HEAD)" = 97ff1913d9e46ee1618490ccd5bf0ae3a99f70a0
test "$(git rev-parse HEAD^{tree})" = 56fdc4fa7bf4c1744cd2e2e21679a49d3b8cf6dd
src=scripts/proposals
test "$(git hash-object --no-filters "$src/mwd-draft-generation-source-gate-20261231.draft.cjs")" = a0ae40d8af4a19350d21399042689b36f2f26c05
node "$src/mwd-draft-generation-source-gate-20261231.draft.cjs" MWD_DRAFT_GENERATION_SOURCE_GATE_AUTHORIZED
test "$(git hash-object --no-filters "$src/adapt-expo54-tar8.manual.cjs")" = 3264e183ebdd011a6ce6c99c13d03b20a03aebb3
test "$(git hash-object --no-filters "$src/verify-mwd-expo-prebuild-package-transition.manual.cjs")" = d08a14fa099018bd373add3140d584e08241de8b
test "$(git hash-object --no-filters "$src/inspect-mwd-tracking-apk.manual.py")" = 27a69e566587823394db187efeb199278325fe3d
# The frozen 59-input source gate was run against the original clean checkout.
# Overlay only the two separately audited and compatibility-verified files.
test "$(git hash-object --no-filters package.json)" = 0c1e8693590d1c3dc5208d15571f6bbe35647cc4
test "$(git hash-object --no-filters package-lock.json)" = ca9d2c51ca4e07ed9cf4c9ed17add4b9cb10bc76
proposal=a9a9a985c683d7aaf83795f951682d28a8c99fef
git show "$proposal:scripts/proposals/mwd-scoped-dependency-package-20261231.draft.json" > package.json
git show "$proposal:scripts/proposals/mwd-scoped-dependency-lock-exact-20261231.draft.json" > package-lock.json
test "$(git hash-object --no-filters package.json)" = 645ad7ab3a393f288eed3636c729a37adc3346d8
test "$(git hash-object --no-filters package-lock.json)" = 9f69a9ad7cb8a5c254ea5c180af70fa1427d7e58
test "$(git diff --name-only | LC_ALL=C sort)" = $'package-lock.json\npackage.json'
printf '%s  package.json\n' a88610558d3a0342d0b25c98fe69896e722a36e477a5a6ab9e64ddc69a8cdad9 | sha256sum -c -
echo 'MWD_EXACT_LOCK_OVERLAY_VERIFIED'
printf '%s  package-lock.json\n' 27bc34075ab2f0ccd475b5d15f3945e4c2e5759e524be364554d620d66d7da79 | sha256sum -c -
sha256sum \
  "App.js" \
  "OfflineDigitalAssetScenarioLab.draft.jsx" \
  "OfflineRemittanceReviewPreview.draft.jsx" \
  "OfflineSixPillarRemittanceWithReview.draft.jsx" \
  "OfflineSixPillarWithReviewApp.draft.jsx" \
  "OfflineThreePillarScenarioLab.draft.jsx" \
  "app.json" \
  "demo-data-boundary.js" \
  "docs/reviews/mwd-remittance-draft-generation-32-evidence-20261231.md" \
  "eas.json" \
  "intelligence/budget.js" \
  "intelligence/goalPlan.js" \
  "intelligence/scenario.js" \
  "nexus/allocation.js" \
  "nexus/commitment.js" \
  "nexus/consentPreview.js" \
  "nexus/request.js" \
  "package-lock.json" \
  "pay/recipientInput.js" \
  "pay/transferIntent.js" \
  "remittances/quoteConfirmation.js" \
  "remittances/quotePreview.js" \
  "remittances/quoteReview.js" \
  "remittances/quoteReviewSession.draft.js" \
  "remittances/recipientDraft.js" \
  "remittances/trackingReviewBinding.draft.js" \
  "remittances/transferAcknowledgment.js" \
  "remittances/transferDraft.js" \
  "scripts/proposals/adapt-expo54-tar8.manual.cjs" \
  "scripts/proposals/check-mwd-remittance-draft-generation-20261231.manual.cjs" \
  "scripts/proposals/check-mwd-remittance-interaction-state-20261230.manual.cjs" \
  "scripts/proposals/check-mwd-remittance-order-receipts-20261230.manual.cjs" \
  "scripts/proposals/inspect-mwd-tracking-apk.manual.py" \
  "scripts/proposals/mwd-asset-example-projection.draft.cjs" \
  "scripts/proposals/mwd-asset-scenario-ui-cases.draft.py" \
  "scripts/proposals/mwd-draft-generation-source-gate-20261231.draft.cjs" \
  "scripts/proposals/mwd-draft-generation-source-manifest-20261231.draft.json" \
  "scripts/proposals/mwd-future-remittance-review-ui-checks.draft.py" \
  "scripts/proposals/mwd-interactive-pillar-examples.draft.js" \
  "scripts/proposals/mwd-interactive-pillar-ui-cases.draft.py" \
  "scripts/proposals/mwd-parallel-financial-boundaries.manual.cjs" \
  "scripts/proposals/mwd-remittance-complete-reconciliation.manual.cjs" \
  "scripts/proposals/mwd-remittance-draft-generation-ui-cases-20261231.draft.py" \
  "scripts/proposals/mwd-remittance-dual-reconciliation.manual.cjs" \
  "scripts/proposals/mwd-remittance-fixture-snapshot.manual.cjs" \
  "scripts/proposals/mwd-remittance-funding-reconciliation.manual.cjs" \
  "scripts/proposals/mwd-remittance-fx-arithmetic.manual.cjs" \
  "scripts/proposals/mwd-remittance-interaction-state.manual.cjs" \
  "scripts/proposals/mwd-remittance-order-lifecycle.manual.cjs" \
  "scripts/proposals/mwd-remittance-order-receipts.manual.cjs" \
  "scripts/proposals/mwd-remittance-payout-reconciliation.manual.cjs" \
  "scripts/proposals/mwd-remittance-receipt-session.manual.cjs" \
  "scripts/proposals/mwd-remittance-refund-reconciliation.manual.cjs" \
  "scripts/proposals/mwd-remittance-tracking-view.manual.cjs" \
  "scripts/proposals/mwd-six-pillar-host-runtime.draft.py" \
  "scripts/proposals/mwd-stable-redemption-transition.manual.cjs" \
  "scripts/proposals/mwd-tracking-decimal-quote.manual.cjs" \
  "scripts/proposals/mwd-tracking-scenario-accounting.manual.cjs" \
  "scripts/proposals/mwd-variable-allocation-transition.manual.cjs" \
  "scripts/proposals/verify-mwd-expo-prebuild-package-transition.manual.cjs" > reviewed-inputs.sha256
mkdir "$work/clean-home"
touch "$work/clean-home/user.npmrc" "$work/clean-home/global.npmrc"
clean=(env -i "PATH=$PATH" "HOME=$work/clean-home" "JAVA_HOME=$JAVA_HOME" "ANDROID_HOME=$ANDROID_HOME" "ANDROID_SDK_ROOT=$ANDROID_HOME" CI=1 EXPO_NO_TELEMETRY=1 EXPO_NO_DOTENV=1 LC_ALL=C "npm_config_userconfig=$work/clean-home/user.npmrc" "npm_config_globalconfig=$work/clean-home/global.npmrc")
# Exact audited and compatibility-verified lock; require fresh strict audit before lifecycle or application build.
"${clean[@]}" npm ci --ignore-scripts --engine-strict --no-audit --no-fund --registry=https://registry.npmjs.org
printf '%s  package.json\n' a88610558d3a0342d0b25c98fe69896e722a36e477a5a6ab9e64ddc69a8cdad9 | sha256sum -c -
sha256sum --check --strict reviewed-inputs.sha256
"${clean[@]}" npm audit --package-lock-only --omit=dev --audit-level=low --registry=https://registry.npmjs.org --json > "$work/exact-audit.json"
jq -e '.error==null and .metadata.vulnerabilities.total==0 and (.vulnerabilities|length)==0' "$work/exact-audit.json" >/dev/null
printf '%s  package.json\n' a88610558d3a0342d0b25c98fe69896e722a36e477a5a6ab9e64ddc69a8cdad9 | sha256sum -c -
sha256sum --check --strict reviewed-inputs.sha256
echo 'MWD_DRAFT_GENERATION_BUILD_AUDIT_PASSED'
"${clean[@]}" npm rebuild --no-audit --no-fund --registry=https://registry.npmjs.org
sha256sum --check --strict reviewed-inputs.sha256
test "$(sha256sum node_modules/expo/node_modules/@expo/cli/build/src/utils/npm.js | cut -d ' ' -f 1)" = 2d2e70e60b45b7a6f5e5ca8b950a7daa40ca2004632bedf77f1f78323d84ebc7
"${clean[@]}" node "$src/adapt-expo54-tar8.manual.cjs" "$work"
test "$(sha256sum node_modules/expo/node_modules/@expo/cli/build/src/utils/npm.js | cut -d ' ' -f 1)" = f78ec524734ffd16d35a3addeb98d24108b31afd21b6a210bec8c48103f7905f
echo "MWD_DRAFT_GENERATION_BUILD_ADAPTER_PASSED"
test "$(git hash-object --no-filters package.json)" = 645ad7ab3a393f288eed3636c729a37adc3346d8
cp package.json "$work/package-before-prebuild.json"
sha256sum --check --strict reviewed-inputs.sha256
"${clean[@]}" ./node_modules/.bin/expo prebuild --platform android --no-install
test "$(git hash-object --no-filters package-before-prebuild.json)" = 645ad7ab3a393f288eed3636c729a37adc3346d8
sha256sum --check --strict reviewed-inputs.sha256
"${clean[@]}" node "$src/verify-mwd-expo-prebuild-package-transition.manual.cjs" MWD_PREBUILD_PACKAGE_TRANSITION_AUTHORIZED "$work/package-before-prebuild.json" package.json
sha256sum package.json >> reviewed-inputs.sha256
sha256sum --check --strict reviewed-inputs.sha256
# Dependency and Android toolchain downloads may be needed in this temporary job.
echo "MWD_DRAFT_GENERATION_BUILD_PREBUILD_PASSED"
(cd android && "${clean[@]}" ./gradlew :app:assembleRelease --no-daemon -PreactNativeArchitectures=arm64-v8a,x86_64)
sha256sum --check --strict reviewed-inputs.sha256
echo "MWD_DRAFT_GENERATION_BUILD_GRADLE_PASSED"
apk=android/app/build/outputs/apk/release/app-release.apk
test -s "$apk" && test ! -L "$apk"
mapfile -t tools < <(find "$ANDROID_HOME/build-tools" -mindepth 2 -maxdepth 2 -type f -name apksigner -executable | sort -V)
test "${#tools[@]}" -gt 0
signer="${tools[-1]}"
analyzer="$ANDROID_HOME/cmdline-tools/latest/bin/apkanalyzer"
test -x "$analyzer"
# Internal-only disposable certificate, not a release identity.
export MWD_KEY_PASS="$(openssl rand -hex 24)"
keytool -genkeypair -keystore "$work/internal.p12" -storetype PKCS12 -storepass:env MWD_KEY_PASS -keypass:env MWD_KEY_PASS -alias internal -keyalg RSA -keysize 2048 -validity 365 -dname 'CN=Moneda Mundial Remittance DEMO Internal Only'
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
echo 'PASS: exact remittance draft generation internal APK built, signed and statically inspected. Not uploaded, retained, installed, published or runtime-accepted.'
