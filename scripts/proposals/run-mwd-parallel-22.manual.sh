#!/usr/bin/env bash
# Draft only; not executed. Run solely after separate owner approval in a
# disposable Linux environment without financial credentials or devices.
set -euo pipefail
umask 077
[[ $# == 1 && "$1" == MWD_PARALLEL_22_AUTHORIZED ]] || exit 2
[[ "$(id -u)" != 0 ]] || { echo 'BLOCKED: root execution'; exit 2; }
root="$(git rev-parse --show-toplevel)"
cd "$root"
[[ "$(git rev-parse HEAD)" == 2845dc024a22711d50c703f65fc31fe04cb2af42 ]] || { echo 'BLOCKED: wrong reviewed revision'; exit 2; }
[[ -z "$(git status --porcelain --untracked-files=all)" ]] || exit 2
# This script is intended to be invoked from a separately reviewed harness
# outside the frozen application checkout. No network namespace is created here.
# Operator must independently verify external isolation and disposable runner.
links="$(ip -o link show)"
routes4="$(ip -4 route show table all)"
routes6="$(ip -6 route show table all)"
[[ "$links" =~ ^[0-9]+:[[:space:]]lo: && "$links" != *
[[ ! -e /dev/bus/usb ]] || { echo 'BLOCKED: USB device bus exposed'; exit 2; }
timeout_bin="$(command -v timeout)"
node="$(command -v node)"
python="$(command -v python3)"
[[ "$node" = /* && "$python" = /* && "$timeout_bin" = /* ]] || exit 2
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/financial-home" "$tmp/ui-home"
scripts="$root/scripts/proposals"
env -i PATH=/usr/bin:/bin HOME="$tmp/financial-home" LC_ALL=C "$timeout_bin" --kill-after=5s 120s "$node" "$scripts/check-mwd-offline-independent-accounting.manual.cjs" MWD_INDEPENDENT_ACCOUNTING_AUTHORIZED > "$tmp/financial.log" 2>&1 &
financial=$!
env -i PATH=/usr/bin:/bin HOME="$tmp/ui-home" LC_ALL=C "$timeout_bin" --kill-after=5s 120s "$python" -I -B "$scripts/check-mwd-support-ui-bounds.manual.py" MWD_SUPPORT_UI_BOUNDS_AUTHORIZED > "$tmp/ui.log" 2>&1 &
ui=$!
f_status=0
u_status=0
wait "$financial" || f_status=$?
wait "$ui" || u_status=$?
cat "$tmp/financial.log" "$tmp/ui.log"
[[ "$f_status" == 0 && "$u_status" == 0 ]] || { echo 'REJECT: one or more suites failed'; exit 1; }
grep -Eq '^# tests 16$' "$tmp/financial.log"
grep -Eq '^# pass 16$' "$tmp/financial.log"
grep -Eq '^# fail 0$' "$tmp/financial.log"
grep -Fxq 'PASS: six synthetic bounds checks only; not runtime acceptance.' "$tmp/ui.log"
[[ -z "$(git status --porcelain --untracked-files=all)" ]] || exit 2
echo 'PASS: 16 financial + 6 synthetic UI checks only; no runtime or distribution acceptance.'
\n'* && -z "$routes4" && -z "$routes6" ]] || { echo 'BLOCKED: loopback-only isolated namespace with no routes required'; exit 2; }
[[ ! -e /dev/bus/usb ]] || { echo 'BLOCKED: USB device bus exposed'; exit 2; }
node="$(command -v node)"
python="$(command -v python3)"
[[ "$node" = /* && "$python" = /* ]] || exit 2
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/financial-home" "$tmp/ui-home"
scripts="$root/scripts/proposals"
env -i PATH=/usr/bin:/bin HOME="$tmp/financial-home" LC_ALL=C "$node" "$scripts/check-mwd-offline-independent-accounting.manual.cjs" MWD_INDEPENDENT_ACCOUNTING_AUTHORIZED > "$tmp/financial.log" 2>&1 &
financial=$!
env -i PATH=/usr/bin:/bin HOME="$tmp/ui-home" LC_ALL=C "$python" -I -B "$scripts/check-mwd-support-ui-bounds.manual.py" MWD_SUPPORT_UI_BOUNDS_AUTHORIZED > "$tmp/ui.log" 2>&1 &
ui=$!
f_status=0
u_status=0
wait "$financial" || f_status=$?
wait "$ui" || u_status=$?
cat "$tmp/financial.log" "$tmp/ui.log"
[[ "$f_status" == 0 && "$u_status" == 0 ]] || { echo 'REJECT: one or more suites failed'; exit 1; }
grep -Eq '^# tests 16$' "$tmp/financial.log"
grep -Eq '^# pass 16$' "$tmp/financial.log"
grep -Eq '^# fail 0$' "$tmp/financial.log"
grep -Fxq 'PASS: six synthetic bounds checks only; not runtime acceptance.' "$tmp/ui.log"
[[ -z "$(git status --porcelain --untracked-files=all)" ]] || exit 2
echo 'PASS: 16 financial + 6 synthetic UI checks only; no runtime or distribution acceptance.'
