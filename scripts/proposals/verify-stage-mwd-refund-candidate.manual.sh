#!/usr/bin/env bash
# Draft, not executed. External harness for a frozen, disposable checkout.
# Verifies exact inputs, optionally stages the offline app. Never runs tests or compiles.
set -euo pipefail
[[ $# == 1 ]] || exit 2
case "$1" in MWD_REFUND_VERIFY_AUTHORIZED|MWD_REFUND_STAGE_AUTHORIZED) ;; *) exit 2 ;; esac
[[ "$(id -u)" != 0 ]] || exit 2
: "${RUNNER_TEMP:?runner temporary directory required}"
root="$(pwd -P)"
temp="$(realpath "$RUNNER_TEMP")"
[[ "$root" == "$temp"/mwd-offline-demo.* ]] || exit 2
[[ "$(git rev-parse --show-toplevel)" == "$root" ]] || exit 2
[[ "$(git rev-parse HEAD)" == 8a367f713bf7989d0cb5b41e826b772c88642d48 ]] || exit 2
[[ -z "$(git status --porcelain --untracked-files=all)" ]] || exit 2
[[ ! -e android && ! -L android && ! -e node_modules && ! -L node_modules ]] || exit 2
while read -r expected path; do
  [[ -f "$path" && ! -L "$path" ]] || exit 2
  [[ "$(git hash-object -- "$path")" == "$expected" ]] || { echo "REJECT: $path"; exit 1; }
done <<'REVIEWED_INPUTS'
d812dbf5cda15534be034ce7501f1e4eab0fdc52 App.js
6c698661419ff56f55fb4b6f4852766eabf759a0 app.json
4f5077ce746b0f042e7ce88b85d9212f0b81bb9b package-lock.json
7bc12777e85d0c6bc94c6d223715faf7d092c865 package.json
cc1e53b52e3f4fdb369bf29ce84ea1b32b894159 scripts/proposals/MwdOfflineIntegrityDemoApp.manual.jsx
31b05067524549cf95322fb69f1f218975ddbd6a scripts/proposals/MwdOfflineIntegrityFinancialPreview.manual.jsx
c3ed9f22b68c569bff2efce7c30ecbeb11566cc8 scripts/proposals/check-mwd-offline-support-integrity-preview-12.manual.cjs
38e49069847493b7525585562e5f90b30ab9101e scripts/proposals/check-mwd-offlinedemo-manifest-12.manual.py
e9a8d7fad443a7990c65e3a26c5a002308724461 scripts/proposals/check-mwd-refund-disclosure-12.manual.cjs
191c92cfd916f354886c87d83100fa2e7fa35a47 scripts/proposals/inspect-mwd-offlinedemo-manifest.manual.py
bd41598f580fa0b9521fe2aa3835d5a11906f902 scripts/proposals/mwd-offline-demo-app-config.manual.json
92afd00704d27717fd658c9da4259a160ce5373b scripts/proposals/mwd-offline-financial-demo.manual.cjs
fa38fce9cf381e0b9013f373db44cb2b6686162f scripts/proposals/mwd-offline-financial-fixture.manual.cjs
076370252160cf29c1839003aa6b5e8c545cc439 scripts/proposals/mwd-offline-support-demo.manual.cjs
679915427cbb16c9a4f159bf543dde97464db3e4 scripts/proposals/mwd-offline-support-integrity-preview.manual.cjs
19e01ff4c2bc638ae097e9c99d763d9e3dbcf00b scripts/proposals/mwd-parallel-financial-boundaries.manual.cjs
5ab2bb073f4659244e718341365782be5e9919be scripts/proposals/mwd-refund-disclosure.manual.cjs
c2dcfb36f8433c451f657fa5cd13fbd98f25e27f scripts/proposals/mwd-remittance-batch-integrity.manual.cjs
1ca10b376c5d758576966552ad91a11994e164dc scripts/proposals/mwd-remittance-complete-reconciliation.manual.cjs
2774e7b780ab3e1d7160ce5fc8b1705ffe141b90 scripts/proposals/mwd-remittance-dual-reconciliation.manual.cjs
cf5b9490b67db9401e8518909ddcc4522c29a7b5 scripts/proposals/mwd-remittance-fixture-snapshot.manual.cjs
0052376b7637fa3bfba5b5be75b925bf3bf69034 scripts/proposals/mwd-remittance-funding-reconciliation.manual.cjs
7943e0b04b654aede686505315fa79aae28fbb7d scripts/proposals/mwd-remittance-order-lifecycle.manual.cjs
73466ffb8b98d1a1c5de83b637e4163b479fefe3 scripts/proposals/mwd-remittance-payout-reconciliation.manual.cjs
73aacbdd5130fdc21a02febb6094d36ef7183a97 scripts/proposals/mwd-remittance-refund-reconciliation.manual.cjs
983438b32c480afbba7b2cfe187b39bafc7c5c85 scripts/proposals/mwd-remittance-support-view.manual.cjs
882c4df4f8a51e9e6c820a2b0750eb4b6f0e8cfc scripts/proposals/mwd-stable-redemption-transition.manual.cjs
f799951a31e9366bd8ddca45b297fb9d129235bf scripts/proposals/mwd-variable-allocation-transition.manual.cjs
REVIEWED_INPUTS
echo 'PASS: 28 frozen inputs match. No functional validation performed.'
if [[ "$1" == MWD_REFUND_STAGE_AUTHORIZED ]]; then
  cp scripts/proposals/mwd-offline-demo-app-config.manual.json app.json
  printf '%s\n' "export {default} from './scripts/proposals/MwdOfflineIntegrityDemoApp.manual.jsx';" > App.js
  echo 'Offline entry staged in temporary checkout only. No build or installation.'
fi
