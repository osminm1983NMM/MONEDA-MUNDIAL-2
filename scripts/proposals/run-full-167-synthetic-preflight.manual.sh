#!/usr/bin/env bash
# Manual-only synthetic preflight: 151 existing checks + 16 build-gate regressions.
# Run on a disposable offline VM with trusted local Node and PostgreSQL images.
# No build, deployment, hosted services, credentials or financial mutations.
set -euo pipefail
umask 077
if [[ $# != 5 || "$1" != MWD_FULL_167_SYNTHETIC_PREFLIGHT_AUTHORIZED ]]; then
  echo 'Usage: runner MWD_FULL_167_SYNTHETIC_PREFLIGHT_AUTHORIZED reviewed_commit node_image_id postgres_image_id new_evidence_directory' >&2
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
git merge-base --is-ancestor 003fa51e770fdb94ac2f573879c797ebc25debff "$revision"
while read -r sha file; do
  test -f "$file" && test ! -L "$file"
  test "$(git rev-parse "$revision:$file")" = "$sha"
  test "$(git hash-object "$file")" = "$sha"
done <<'MANIFEST'
f1d776f7232d8f361c526115f5d00388cd0c9309 scripts/proposals/evidence-151-gate.manual.test.py
d426534765b708c381ef8e121d9902c5154579bf scripts/proposals/build-after-151.manual.py
e781fe130fa6df6b32f78ac24bb0932f397544d1 scripts/proposals/build-after-137.manual.py
ee21f96a7ed85d860add9c4c766ae9da9d2d7247 scripts/proposals/run-full-151-synthetic-preflight.manual.sh
MANIFEST
test ! -e "$5" && test ! -L "$5"
output="$(realpath -m -- "$5")"
case "$output/" in "$root/"*) echo 'Evidence must be outside repository' >&2; exit 64;; esac
mkdir -- "$output"
printf '%s\n' 'INCOMPLETE: 167-check preflight not passed.' > "$output/result.txt"
stage=''
cleanup() {
  local rc=$?
  if [[ -n "$stage" ]]; then rm -rf -- "$stage"; fi
  if (( rc != 0 )); then printf 'FAILED: 167-check preflight exited %s\n' "$rc" > "$output/result.txt"; fi
}
trap cleanup EXIT
stage="$(mktemp -d)"
mkdir "$stage/home" "$output/build-gate"
for file in evidence-151-gate.manual.test.py build-after-151.manual.py build-after-137.manual.py; do
  git show "$revision:scripts/proposals/$file" > "$stage/$file"
  test "$(git hash-object "$stage/$file")" = "$(git rev-parse "$revision:scripts/proposals/$file")"
done
printf 'checkout=%s\nnode_image=%s\npostgres_image=%s\nscope=167_synthetic_checks_and_accounting_rehearsal_only\n' "$revision" "$node_image" "$pg_image" > "$output/scope.txt"
printf 'checkout=%s\nscope=16_synthetic_151_gate_regressions_only\nsuite_blob=f1d776f7232d8f361c526115f5d00388cd0c9309\nbuilder_blob=d426534765b708c381ef8e121d9902c5154579bf\nlegacy_blob=e781fe130fa6df6b32f78ac24bb0932f397544d1\n' "$revision" > "$output/build-gate/scope.txt"
printf '%s\n' 'INCOMPLETE: build-gate regressions not passed.' > "$output/build-gate/result.txt"
env -i "PATH=$PATH" "HOME=$stage/home" LC_ALL=C python3 -I --version > "$output/build-gate/python-version.txt" 2>&1
env -i "PATH=$PATH" "HOME=$stage/home" LC_ALL=C python3 -I -B "$stage/evidence-151-gate.manual.test.py" MWD_EVIDENCE_151_REGRESSION_AUTHORIZED > "$output/build-gate/regressions.log" 2>&1
env -i "PATH=$PATH" "HOME=$stage/home" LC_ALL=C python3 -I - "$output/build-gate/regressions.log" <<'PY'
import pathlib, re, sys
lines = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8").splitlines()
summaries = [line for line in lines if re.match(r"^Ran [0-9]+ tests? in ", line)]
if len(summaries) != 1 or not re.fullmatch(r"Ran 16 tests in [0-9]+(?:\.[0-9]+)?s", summaries[0]):
    raise SystemExit("REJECT: incorrect build-gate regression count")
if lines[-1:] != ["OK"] or lines.count("OK") != 1:
    raise SystemExit("REJECT: build-gate regressions did not pass")
PY
printf '%s\n' 'PASS: 16 synthetic build-gate regressions only. No APK build or connected acceptance.' > "$output/build-gate/result.txt"
(cd "$output/build-gate" && sha256sum scope.txt python-version.txt regressions.log result.txt > SHA256SUMS && sha256sum --check --strict SHA256SUMS)
check_checkout
bash scripts/proposals/run-full-151-synthetic-preflight.manual.sh MWD_FULL_151_SYNTHETIC_PREFLIGHT_AUTHORIZED "$revision" "$node_image" "$pg_image" "$output/preflight-151"
check_checkout
verify_manifest() {
  local dir="$1"; shift
  local expected
  expected="$(cd "$dir" && sha256sum -- "$@")"
  test "$(cat "$dir/SHA256SUMS")" = "$expected"
  (cd "$dir" && sha256sum --check --strict SHA256SUMS)
}
verify_manifest "$output/build-gate" scope.txt python-version.txt regressions.log result.txt
verify_manifest "$output/preflight-151/additional" scope.txt python-version.txt regressions.log result.txt
verify_manifest "$output/preflight-151/integrated/android" scope.txt python-version.txt evidence-parser.log package-parser.log offline-ui-parser.log abi-parser.log result.txt
verify_manifest "$output/preflight-151/integrated/financial" scope.txt javascript.log accounting.log result.txt
verify_manifest "$output/preflight-151/integrated" scope.txt android/SHA256SUMS financial/SHA256SUMS result.txt
verify_manifest "$output/preflight-151" scope.txt additional/SHA256SUMS integrated/SHA256SUMS result.txt
test "$(cat "$output/preflight-151/scope.txt")" = "$(printf 'checkout=%s\nnode_image=%s\npostgres_image=%s\nscope=151_synthetic_checks_and_accounting_rehearsal_only\n' "$revision" "$node_image" "$pg_image")"
test "$(cat "$output/build-gate/scope.txt")" = "$(printf 'checkout=%s\nscope=16_synthetic_151_gate_regressions_only\nsuite_blob=f1d776f7232d8f361c526115f5d00388cd0c9309\nbuilder_blob=d426534765b708c381ef8e121d9902c5154579bf\nlegacy_blob=e781fe130fa6df6b32f78ac24bb0932f397544d1\n' "$revision")"
test "$(cat "$output/build-gate/result.txt")" = 'PASS: 16 synthetic build-gate regressions only. No APK build or connected acceptance.'
test "$(cat "$output/preflight-151/result.txt")" = 'PASS: 151 synthetic checks (137 integrated plus 14 additional) and isolated accounting rehearsal only. No HTTPS revalidation, APK build, emulator, hosted service or real-money acceptance.'
printf '%s\n' 'PASS: 167 synthetic checks (151 preflight plus 16 build-gate regressions) and isolated accounting rehearsal only. No HTTPS revalidation, APK build, emulator, hosted service or real-money acceptance.' > "$output/result.txt"
(cd "$output" && sha256sum scope.txt build-gate/SHA256SUMS preflight-151/SHA256SUMS result.txt > SHA256SUMS && sha256sum --check --strict SHA256SUMS)
cat "$output/result.txt"
echo 'Independent review of the entire evidence tree is required; not build authorization.'
