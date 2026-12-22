#!/usr/bin/env bash
# One manual gate for 64 synthetic Android parser regression methods.
# Run only in a disposable Linux VM with network disabled, no project credentials,
# trusted Git and Python 3.11+. No APK, SDK, ADB, database or build is invoked.
set -euo pipefail
umask 077
if [[ $# != 3 || "$1" != MWD_ANDROID_64_SYNTHETIC_AUTHORIZED ]]; then
  echo 'Usage: script MWD_ANDROID_64_SYNTHETIC_AUTHORIZED reviewed_revision new_evidence_directory' >&2
  exit 64
fi
revision="$2"
[[ "$revision" =~ ^[0-9a-f]{40}$ ]]
export GIT_NO_LAZY_FETCH=1
root="$(git rev-parse --show-toplevel)"
cd "$root"
test "$(git rev-parse HEAD)" = "$revision"
test -z "$(git status --porcelain --untracked-files=all)"
git merge-base --is-ancestor 11b3fbac03d180749d76ca836c57a46c004cf332 "$revision"
output="$(realpath -m -- "$3")"
case "$output/" in "$root/"*) echo 'Evidence must be outside repository' >&2; exit 64;; esac
test ! -e "$output" && test ! -L "$output"
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
mkdir "$stage/source" "$stage/home" "$stage/tmp"
# Copy only reviewed scripts from the exact revision, not repository metadata.
while read -r sha file; do
  test "$(git rev-parse "$revision:$file")" = "$sha"
  test "$(git cat-file -t "$sha")" = blob
  test "$(git ls-tree "$revision" -- "$file" | cut -d ' ' -f 1)" = 100644 || \
    test "$(git ls-tree "$revision" -- "$file" | cut -d ' ' -f 1)" = 100755
  mkdir -p -- "$stage/source/$(dirname "$file")"
  git cat-file blob "$sha" > "$stage/source/$file"
  test "$(git hash-object "$stage/source/$file")" = "$sha"
done <<'MANIFEST'
19f68389e207aae3a5387615d873446ebcc5ebde scripts/proposals/android-evidence-gate.manual.test.py
3c48459c6d62a15c75d879f86c7ec24f567f462d scripts/tests/test-reconcilelab-delivery-integrity.py
5b1fa753dd90f0e95d2e0002242c84eee346589c scripts/proposals/offline-ui-review.manual.test.py
edb19f46db96bfb454a6e50cf350a97128239589 scripts/proposals/build-reconcilelab-android.manual.sh
de6df84cd5459a626b3961a6e3d20cdcf5a78f58 scripts/proposals/verify-reconcilelab-delivery.py
800a956390d8e8a370a770e4b7bdee49f8744d80 scripts/proposals/review-reconcilelab-offline-ui.py
d0ed2bdd2d1a57391404a2517e14a310444ffec1 scripts/proposals/inspect-reconcilelab-apk.py
4c5f68f623af9b66e8b4b7edab6ef177878eab9f scripts/proposals/android-abi-gate.manual.test.py
MANIFEST
clean=(env -i PATH=/usr/bin:/bin "HOME=$stage/home" "TMPDIR=$stage/tmp" LC_ALL=C.UTF-8)
"${clean[@]}" python3 -I -B -c 'import sys; assert sys.version_info >= (3, 11)'
mkdir -- "$output"
printf '%s\n' 'INCOMPLETE: Android synthetic parser gate has not passed.' > "$output/result.txt"
trap 'rc=$?; if (( rc != 0 )); then printf "FAILED: synthetic parser gate exited %s\n" "$rc" > "$output/result.txt"; fi; rm -rf -- "$stage"' EXIT
printf 'checkout=%s\nscope=synthetic_android_parsers_only\n' "$revision" > "$output/scope.txt"
"${clean[@]}" python3 --version > "$output/python-version.txt"
cd "$stage/source"
run_suite() {
  local file="$1" token="$2" expected="$3" log="$4"
  "${clean[@]}" python3 -I -B "$file" "$token" 2>&1 | tee "$output/$log"
  test "$(grep -Ec '^Ran [0-9]+ tests? in ' "$output/$log")" = 1
  grep -Eq "^Ran ${expected} tests in [0-9]+([.][0-9]+)?s$" "$output/$log"
  test "$(grep -Fxc OK "$output/$log")" = 1
  # Exact OK disallows skipped tests, expected failures and unexpected successes.
  test "$(tail -n 1 "$output/$log")" = OK
}
run_suite scripts/proposals/android-evidence-gate.manual.test.py MWD_EVIDENCE_GATE_TESTS_AUTHORIZED 18 evidence-parser.log
run_suite scripts/tests/test-reconcilelab-delivery-integrity.py MWD_SYNTHETIC_ONLY 23 package-parser.log
run_suite scripts/proposals/offline-ui-review.manual.test.py MWD_OFFLINE_UI_TESTS_AUTHORIZED 12 offline-ui-parser.log
run_suite scripts/proposals/android-abi-gate.manual.test.py MWD_ABI_SYNTHETIC_AUTHORIZED 11 abi-parser.log
cd "$root"
test "$(git rev-parse HEAD)" = "$revision"
test -z "$(git status --porcelain --untracked-files=all)"
printf '%s\n' 'PASS: 64 synthetic parser regression methods only. No APK, build, emulator, financial service or hosted validation.' > "$output/result.txt"
(cd "$output" && sha256sum scope.txt python-version.txt evidence-parser.log package-parser.log offline-ui-parser.log abi-parser.log result.txt > SHA256SUMS)
cat "$output/result.txt"
