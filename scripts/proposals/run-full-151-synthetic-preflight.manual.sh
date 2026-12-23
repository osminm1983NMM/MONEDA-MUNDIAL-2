#!/usr/bin/env bash
# Manual-only orchestration of 137 + 14 synthetic checks and accounting rehearsal.
# Run in a disposable offline VM with trusted local Node/PostgreSQL images.
# No APK build, hosted services, real balances, credentials or deployment.
set -euo pipefail
umask 077
if [[ $# != 5 || "$1" != MWD_FULL_151_SYNTHETIC_PREFLIGHT_AUTHORIZED ]]; then
  echo 'Usage: runner MWD_FULL_151_SYNTHETIC_PREFLIGHT_AUTHORIZED reviewed_commit node_image_id postgres_image_id new_evidence_directory' >&2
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
git merge-base --is-ancestor 6950b489d027a9debd7e4e4d06e55e065639e803 "$revision"
while read -r sha file; do
  test -f "$file" && test ! -L "$file"
  test "$(git rev-parse "$revision:$file")" = "$sha"
  test "$(git hash-object "$file")" = "$sha"
done <<'MANIFEST'
95edcb878d18a76124cd27a59cd0654a1b23b971 scripts/proposals/run-full-137-synthetic-preflight.manual.sh
3c7b2e2b9986cf3b3d2181f88755d7b90515bd99 scripts/proposals/run-android-14-regressions.manual.sh
MANIFEST
test ! -e "$5" && test ! -L "$5"
output="$(realpath -m -- "$5")"
case "$output/" in "$root/"*) echo 'Evidence must be outside repository' >&2; exit 64;; esac
mkdir -- "$output"
printf '%s\n' 'INCOMPLETE: 151-check preflight not passed.' > "$output/result.txt"
trap 'rc=$?; if (( rc != 0 )); then printf "FAILED: 151-check preflight exited %s\n" "$rc" > "$output/result.txt"; fi' EXIT
printf 'checkout=%s\nnode_image=%s\npostgres_image=%s\nscope=151_synthetic_checks_and_accounting_rehearsal_only\n' "$revision" "$node_image" "$pg_image" > "$output/scope.txt"
# Fail fast on the inexpensive 14 integrity checks, then run the existing 137 gate.
bash scripts/proposals/run-android-14-regressions.manual.sh MWD_FULL_EVIDENCE_REGRESSION_AUTHORIZED "$revision" "$output/additional"
check_checkout
bash scripts/proposals/run-full-137-synthetic-preflight.manual.sh MWD_FULL_137_SYNTHETIC_PREFLIGHT_AUTHORIZED "$revision" "$node_image" "$pg_image" "$output/integrated"
check_checkout
# Recompute only the reviewed manifest sets and require exact matches.
verify_manifest() {
  local dir="$1"; shift
  local expected
  expected="$(cd "$dir" && sha256sum -- "$@")"
  test "$(cat "$dir/SHA256SUMS")" = "$expected"
  (cd "$dir" && sha256sum --check --strict SHA256SUMS)
}
verify_manifest "$output/additional" scope.txt python-version.txt regressions.log result.txt
verify_manifest "$output/integrated/android" scope.txt python-version.txt evidence-parser.log package-parser.log offline-ui-parser.log abi-parser.log result.txt
verify_manifest "$output/integrated/financial" scope.txt javascript.log accounting.log result.txt
verify_manifest "$output/integrated" scope.txt android/SHA256SUMS financial/SHA256SUMS result.txt
test "$(cat "$output/additional/scope.txt")" = "$(printf 'checkout=%s\nscope=14_synthetic_full_evidence_gate_regressions_only\nbuilder_blob=e781fe130fa6df6b32f78ac24bb0932f397544d1\ntest_blob=af68cfa654b80c092dbf47cd6593e592fc5447d3\n' "$revision")"
test "$(cat "$output/integrated/scope.txt")" = "$(printf 'checkout=%s\nnode_image=%s\npostgres_image=%s\nscope=synthetic_only\n' "$revision" "$node_image" "$pg_image")"
test "$(cat "$output/additional/result.txt")" = 'PASS: 14 additional synthetic evidence-gate regressions only. No build, emulator, hosted service or real-money acceptance.'
test "$(cat "$output/integrated/result.txt")" = 'PASS: combined synthetic preflight only (64 Python methods, 73 JavaScript tests and isolated accounting rehearsal). No APK, connected server or real-money acceptance.'
printf '%s\n' 'PASS: 151 synthetic checks (137 integrated plus 14 additional) and isolated accounting rehearsal only. No HTTPS revalidation, APK build, emulator, hosted service or real-money acceptance.' > "$output/result.txt"
(cd "$output" && sha256sum scope.txt additional/SHA256SUMS integrated/SHA256SUMS result.txt > SHA256SUMS && sha256sum --check --strict SHA256SUMS)
cat "$output/result.txt"
echo 'Retain the complete evidence tree for independent provenance review. Not an APK build authorization.'
