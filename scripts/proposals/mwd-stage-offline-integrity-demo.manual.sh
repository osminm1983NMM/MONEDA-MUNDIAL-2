#!/usr/bin/env bash
# Stage only inside a disposable checkout; never run against the installed app.
set -euo pipefail
[[ $# == 1 && "$1" == MWD_STAGE_OFFLINE_INTEGRITY_DEMO_AUTHORIZED ]] || exit 2
: "${RUNNER_TEMP:?runner temporary directory required}"
root="$(pwd -P)"
temp="$(realpath "$RUNNER_TEMP")"
[[ "$root" == "$temp"/mwd-offline-demo.* ]] || { echo 'BLOCKED: not disposable checkout'; exit 2; }
[[ -f package.json && -f App.js && -f app.json && ! -e android ]] || exit 2
[[ -z "$(git status --porcelain)" ]] || exit 2
[[ "$(git rev-parse HEAD)" == e2829b5ee609e973597358020b13b5e1ec6ba93c ]] || { echo "BLOCKED: unexpected candidate source"; exit 2; }
src=scripts/proposals
for f in mwd-offline-support-demo.manual.cjs mwd-remittance-support-view.manual.cjs MwdOfflineIntegrityDemoApp.manual.jsx MwdOfflineIntegrityFinancialPreview.manual.jsx mwd-offline-support-integrity-preview.manual.cjs mwd-remittance-batch-integrity.manual.cjs mwd-offline-financial-demo.manual.cjs mwd-offline-financial-fixture.manual.cjs mwd-remittance-complete-reconciliation.manual.cjs mwd-remittance-dual-reconciliation.manual.cjs mwd-remittance-funding-reconciliation.manual.cjs mwd-remittance-payout-reconciliation.manual.cjs mwd-remittance-refund-reconciliation.manual.cjs mwd-remittance-order-lifecycle.manual.cjs mwd-remittance-fixture-snapshot.manual.cjs mwd-parallel-financial-boundaries.manual.cjs mwd-stable-redemption-transition.manual.cjs mwd-variable-allocation-transition.manual.cjs mwd-offline-demo-app-config.manual.json; do
  [[ -f "$src/$f" && ! -L "$src/$f" ]] || exit 2
done
cp "$src/mwd-offline-demo-app-config.manual.json" app.json
printf '%s\n' "export {default} from './scripts/proposals/MwdOfflineIntegrityDemoApp.manual.jsx';" > App.js
echo 'Staged independent offline integrity DEMO entry and configuration; no build or installation performed.'
