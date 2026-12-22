#!/usr/bin/env bash
# Manually authorized, combined synthetic preflight on a disposable, offline VM.
# Existing trusted local Node 22/PostgreSQL 17 images required. No APK build,
# emulator, hosted RPC, credentials, deployment or financial operations.
set -euo pipefail
umask 077
if [[ $# != 5 || "$1" != MWD_FULL_137_SYNTHETIC_PREFLIGHT_AUTHORIZED ]]; then
  echo 'Usage: script MWD_FULL_137_SYNTHETIC_PREFLIGHT_AUTHORIZED reviewed_revision node_image_id postgres_image_id new_evidence_directory' >&2
  exit 64
fi
revision="$2"; node_image="$3"; pg_image="$4"
[[ "$revision" =~ ^[0-9a-f]{40}$ ]]
[[ "$node_image" =~ ^sha256:[0-9a-f]{64}$ && "$pg_image" =~ ^sha256:[0-9a-f]{64}$ ]]
test "$node_image" != "$pg_image"
export GIT_NO_LAZY_FETCH=1
root="$(git rev-parse --show-toplevel)"
cd "$root"
check_checkout() {
  test "$(git rev-parse HEAD)" = "$revision"
  test -z "$(git status --porcelain --untracked-files=all)"
}
check_checkout
git merge-base --is-ancestor ac8547b8d127671b4467e7247942515527c800bf "$revision"
# Both child gates independently check the remaining source/test blobs.
while read -r sha file; do
  test -f "$file" && test ! -L "$file"
  test "$(git rev-parse "$revision:$file")" = "$sha"
  test "$(git hash-object "$file")" = "$sha"
done <<'MANIFEST'
84c5ac0f723458cf4d570628de7602e2d926dbec scripts/proposals/run-android-64-synthetic.manual.sh
edd03a9f246e6cac67d49fabd85fd29d16bdf46b scripts/proposals/run-candidate-integrated-synthetic.manual.sh
MANIFEST
output="$(realpath -m -- "$5")"
case "$output/" in "$root/"*) echo 'Evidence must be outside repository' >&2; exit 64;; esac
test ! -e "$output" && test ! -L "$output"
mkdir -- "$output"
printf '%s\n' 'INCOMPLETE: combined preflight not passed.' > "$output/result.txt"
trap 'rc=$?; if (( rc != 0 )); then printf "FAILED: combined preflight exited %s\n" "$rc" > "$output/result.txt"; fi' EXIT
printf 'checkout=%s\nnode_image=%s\npostgres_image=%s\nscope=synthetic_only\n' "$revision" "$node_image" "$pg_image" > "$output/scope.txt"
# Run cheaper parser checks first; a failure stops the financial rehearsal.
bash scripts/proposals/run-android-64-synthetic.manual.sh MWD_ANDROID_64_SYNTHETIC_AUTHORIZED "$revision" "$output/android"
check_checkout
bash scripts/proposals/run-candidate-integrated-synthetic.manual.sh MWD_INTEGRATED_SYNTHETIC_VALIDATION_AUTHORIZED "$node_image" "$pg_image" "$output/financial"
check_checkout
# Fixed manifest file sets, not arbitrary paths supplied by evidence.
verify_manifest() {
  local dir="$1"; shift
  local expected
  expected="$(cd "$dir" && sha256sum -- "$@")"
  test "$(cat "$dir/SHA256SUMS")" = "$expected"
  (cd "$dir" && sha256sum --check --strict SHA256SUMS)
}
verify_manifest "$output/android" scope.txt python-version.txt evidence-parser.log package-parser.log offline-ui-parser.log abi-parser.log result.txt
verify_manifest "$output/financial" scope.txt javascript.log accounting.log result.txt
test "$(head -n 1 "$output/android/scope.txt")" = "checkout=$revision"
test "$(head -n 1 "$output/financial/scope.txt")" = "checkout=$revision"
test "$(cat "$output/android/result.txt")" = 'PASS: 64 synthetic parser regression methods only. No APK, build, emulator, financial service or hosted validation.'
test "$(cat "$output/financial/result.txt")" = 'PASS: combined synthetic gate only. Hosted functionality, APK build and emulator acceptance remain unverified.'
printf '%s\n' 'PASS: combined synthetic preflight only (64 Python methods, 73 JavaScript tests and isolated accounting rehearsal). No APK, connected server or real-money acceptance.' > "$output/result.txt"
(cd "$output" && sha256sum scope.txt android/SHA256SUMS financial/SHA256SUMS result.txt > SHA256SUMS)
cat "$output/result.txt"
echo 'Independent evidence review required. The existing build gate accepts the financial subdirectory manifest, not this top-level manifest.'
