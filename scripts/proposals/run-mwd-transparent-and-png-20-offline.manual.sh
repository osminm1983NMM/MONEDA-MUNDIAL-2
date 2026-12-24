#!/usr/bin/env bash
# Run only in an already established, administrator-approved offline disposable environment.
# Does not create namespaces, change permissions, install dependencies or access financial services.
set -euo pipefail
umask 077
[[ $# == 1 && "$1" == MWD_TRANSPARENT_AND_PNG_20_AUTHORIZED ]] || exit 2
[[ "$(id -u)" != 0 ]] || exit 2
[[ ! -e /dev/bus/usb && ! -L /dev/bus/usb ]] || exit 2
[[ "$(ls -1 /sys/class/net)" == lo ]] || { echo 'BLOCKED: no isolated environment'; exit 2; }
[[ -z "$(ip -4 route show table all)" && -z "$(ip -6 route show table all)" ]] || exit 2
[[ "$(git rev-parse HEAD)" == 128c93c4c61e84a4948fa94a81b17e1e4ae36e13 ]] || exit 2
[[ -z "$(git status --porcelain --untracked-files=all)" ]] || exit 2
while read -r digest path; do
  [[ -f "$path" && ! -L "$path" ]] || exit 2
  [[ "$(git hash-object --no-filters "$path")" == "$digest" ]] || exit 2
done <<'INPUTS'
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
5cd8dc2c3568fc6d55d523e6eecb0ea11f206be5 scripts/proposals/mwd-integrated-quote-view.manual.cjs
d015234fcb1be9ead752a9c2fdf6d724d5ccc3cf scripts/proposals/check-mwd-integrated-quote-view-12.manual.cjs
595ac8b799659f6f9f75978ef49ce8f88b3e52f0 scripts/proposals/mwd-remittance-quote-input.manual.cjs
74ebc52151d1054d06b936f0d41bcd68afbe40ef scripts/proposals/MwdIntegratedQuotePreviewApp.manual.jsx
d8ec21c7d686a630ab3cc60635789575b57efee0 scripts/proposals/check-mwd-transparent-quote-12.manual.cjs
3f879e71ac55b3c5dc24857a6690adcb8bb689fa scripts/proposals/mwd-transparent-quote-view.manual.cjs
bbdf938a884fbc086e4d67092c84de0222d11d1d scripts/proposals/MwdTransparentQuotePreviewApp.manual.jsx
24eb5797cd049afed33e4aa60596bf6dd74b0a41 scripts/proposals/check-mwd-png-scanline-8.manual.py
26cade28714b6170ca7a5ff38db889b41b12c2a5 scripts/proposals/audit-mwd-combined-capture-bundle-v2.manual.py
INPUTS
echo '35 frozen references verified.'
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
node="$(command -v node)"
python="$(command -v python3)"
[[ -x "$node" && -x "$python" ]] || exit 2
# Independent suites run concurrently with separate logs. Capture both exit statuses.
env -i PATH=/usr/bin:/bin HOME="$work" LC_ALL=C.UTF-8 timeout 120s "$node" --test --test-reporter=tap scripts/proposals/check-mwd-transparent-quote-12.manual.cjs >"$work/financial.log" 2>&1 &
finance=$!
env -i PATH=/usr/bin:/bin HOME="$work" LC_ALL=C.UTF-8 timeout 120s "$python" -I -B scripts/proposals/check-mwd-png-scanline-8.manual.py >"$work/png.log" 2>&1 &
png=$!
f=0; p=0
wait "$finance" || f=$?
wait "$png" || p=$?
cat "$work/financial.log" "$work/png.log"
[[ "$f" == 0 && "$p" == 0 ]] || exit 1
for expected in '# tests 12' '# pass 12' '# fail 0' '# cancelled 0' '# skipped 0' '# todo 0'; do
  grep -Fxq "$expected" "$work/financial.log"
done
grep -Eq '^Ran 8 tests in [0-9.]+s$' "$work/png.log"
grep -Fxq 'OK' "$work/png.log"
[[ "$(grep -Ec '^test_[0-9]{2}.* \.\.\. ok$' "$work/png.log")" == 8 ]] || exit 1
[[ -z "$(git status --porcelain --untracked-files=all)" ]] || exit 2
echo 'PASS: 12 synthetic financial and 8 synthetic image checks; no UI rendering, APK, or real financial operations.'
