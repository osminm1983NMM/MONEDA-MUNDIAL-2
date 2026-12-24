#!/usr/bin/env bash
# Draft only. Stage a frozen offline DEMO candidate in a disposable checkout.
# Calling workflow must independently verify owner approval and successful validation run.
# Never runs tests, installs dependencies, builds, signs or installs APKs.
set -euo pipefail
umask 077
[[ $# == 1 ]] || exit 2
case "$1" in MWD_QUOTE_VERIFY_AUTHORIZED|MWD_QUOTE_STAGE_AUTHORIZED) ;; *) exit 2 ;; esac
[[ "$(id -u)" != 0 ]] || exit 2
: "${RUNNER_TEMP:?runner temporary directory required}"
root="$(pwd -P)"
temp="$(realpath "$RUNNER_TEMP")"
[[ "$root" == "$temp"/mwd-offline-demo.* ]] || exit 2
[[ "$(git rev-parse --show-toplevel)" == "$root" ]] || exit 2
[[ "$(git rev-parse HEAD)" == 3dba852b7baa502a59d37c95b643fb01465a690d ]] || exit 2
[[ -z "$(git status --porcelain --untracked-files=all)" ]] || exit 2
[[ -z "$(git remote)" ]] || exit 2
[[ ! -e android && ! -L android && ! -e node_modules && ! -L node_modules ]] || exit 2
count=0
while read -r expected path; do
  [[ -f "$path" && ! -L "$path" ]] || exit 2
  [[ "$(git hash-object --no-filters "$path")" == "$expected" ]] || { echo "REJECT: $path"; exit 1; }
  count=$((count+1))
done <<'REVIEWED_INPUTS'
a3d248013bcfaafd0251a72f06be368c8189c0b2 scripts/proposals/check-mwd-integrated-display-12.manual.cjs
eb5eb2d926930751266ee1bb57eefdba83497a4b scripts/proposals/MwdIntegratedFinancialPreviewApp.manual.jsx
dde7dc2014166b898a5664329f4ead2f02279c8b scripts/proposals/mwd-integrated-display-gate.manual.cjs
974bfba2e650da7fad8af6d8eb550f8b4bcbc0c0 scripts/proposals/mwd-fx-preview-projection.manual.cjs
38628736884e3417f10efaefa8e3a0aa9b0d3e1d scripts/proposals/mwd-digital-preview-projection.manual.cjs
cf5b9490b67db9401e8518909ddcc4522c29a7b5 scripts/proposals/mwd-remittance-fixture-snapshot.manual.cjs
fa38fce9cf381e0b9013f373db44cb2b6686162f scripts/proposals/mwd-offline-financial-fixture.manual.cjs
bda0dff69055e8801f073eb57e46cb72a16f91dc scripts/proposals/mwd-remittance-fx-batch-reconciliation.manual.cjs
b4a67545cbf7d519b6d9be912af5d284ef6f6c50 scripts/proposals/mwd-remittance-quoted-order.manual.cjs
5ab2bb073f4659244e718341365782be5e9919be scripts/proposals/mwd-refund-disclosure.manual.cjs
3422930059efad188b8ec9bb549e02730fa03b62 scripts/proposals/mwd-digital-scenario-sequences.manual.cjs
c2dcfb36f8433c451f657fa5cd13fbd98f25e27f scripts/proposals/mwd-remittance-batch-integrity.manual.cjs
1ca10b376c5d758576966552ad91a11994e164dc scripts/proposals/mwd-remittance-complete-reconciliation.manual.cjs
1ef4522d705bf2d9cdb7c7391fb5e6b8fd88ff41 scripts/proposals/mwd-remittance-fx-arithmetic.manual.cjs
7943e0b04b654aede686505315fa79aae28fbb7d scripts/proposals/mwd-remittance-order-lifecycle.manual.cjs
679915427cbb16c9a4f159bf543dde97464db3e4 scripts/proposals/mwd-offline-support-integrity-preview.manual.cjs
19e01ff4c2bc638ae097e9c99d763d9e3dbcf00b scripts/proposals/mwd-parallel-financial-boundaries.manual.cjs
882c4df4f8a51e9e6c820a2b0750eb4b6f0e8cfc scripts/proposals/mwd-stable-redemption-transition.manual.cjs
f799951a31e9366bd8ddca45b297fb9d129235bf scripts/proposals/mwd-variable-allocation-transition.manual.cjs
2774e7b780ab3e1d7160ce5fc8b1705ffe141b90 scripts/proposals/mwd-remittance-dual-reconciliation.manual.cjs
73aacbdd5130fdc21a02febb6094d36ef7183a97 scripts/proposals/mwd-remittance-refund-reconciliation.manual.cjs
076370252160cf29c1839003aa6b5e8c545cc439 scripts/proposals/mwd-offline-support-demo.manual.cjs
0052376b7637fa3bfba5b5be75b925bf3bf69034 scripts/proposals/mwd-remittance-funding-reconciliation.manual.cjs
73466ffb8b98d1a1c5de83b637e4163b479fefe3 scripts/proposals/mwd-remittance-payout-reconciliation.manual.cjs
92afd00704d27717fd658c9da4259a160ce5373b scripts/proposals/mwd-offline-financial-demo.manual.cjs
983438b32c480afbba7b2cfe187b39bafc7c5c85 scripts/proposals/mwd-remittance-support-view.manual.cjs
d812dbf5cda15534be034ce7501f1e4eab0fdc52 App.js
6c698661419ff56f55fb4b6f4852766eabf759a0 app.json
7bc12777e85d0c6bc94c6d223715faf7d092c865 package.json
4f5077ce746b0f042e7ce88b85d9212f0b81bb9b package-lock.json
bd41598f580fa0b9521fe2aa3835d5a11906f902 scripts/proposals/mwd-offline-demo-app-config.manual.json
191c92cfd916f354886c87d83100fa2e7fa35a47 scripts/proposals/inspect-mwd-offlinedemo-manifest.manual.py
5cd8dc2c3568fc6d55d523e6eecb0ea11f206be5 scripts/proposals/mwd-integrated-quote-view.manual.cjs
d015234fcb1be9ead752a9c2fdf6d724d5ccc3cf scripts/proposals/check-mwd-integrated-quote-view-12.manual.cjs
595ac8b799659f6f9f75978ef49ce8f88b3e52f0 scripts/proposals/mwd-remittance-quote-input.manual.cjs
74ebc52151d1054d06b936f0d41bcd68afbe40ef scripts/proposals/MwdIntegratedQuotePreviewApp.manual.jsx
REVIEWED_INPUTS
[[ "$count" == 36 ]] || exit 2
echo 'PASS: 36 pinned input references match; no functional validation performed.'
if [[ "$1" == MWD_QUOTE_STAGE_AUTHORIZED ]]; then
  cp -- scripts/proposals/mwd-offline-demo-app-config.manual.json app.json
  printf '%s\n' "export {default} from './scripts/proposals/MwdIntegratedQuotePreviewApp.manual.jsx';" > App.js
  [[ "$(git diff --name-only | sort)" == "$(printf '%s\n' App.js app.json)" ]] || exit 2
  [[ -z "$(git ls-files --others --exclude-standard)" ]] || exit 2
  echo 'Integrated offline entry staged in disposable checkout only; no APK built or installed.'
fi
