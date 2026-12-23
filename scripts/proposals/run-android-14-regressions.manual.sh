#!/usr/bin/env bash
# Manual runner: 14 synthetic regressions of the evidence gate.
# Use only in a disposable offline VM. No APK build, network or hosted services.
set -euo pipefail
umask 077
if [[ $# != 3 || "$1" != MWD_FULL_EVIDENCE_REGRESSION_AUTHORIZED ]]; then
  echo 'Usage: runner MWD_FULL_EVIDENCE_REGRESSION_AUTHORIZED reviewed_commit new_evidence_directory' >&2
  exit 64
fi
revision="$2"
[[ "$revision" =~ ^[0-9a-f]{40}$ ]]
export GIT_NO_LAZY_FETCH=1
root="$(git rev-parse --show-toplevel)"
cd "$root"
check_checkout() {
  test "$(git rev-parse HEAD)" = "$revision"
  test -z "$(git status --porcelain --untracked-files=all)"
}
check_checkout
git merge-base --is-ancestor 0919e6cd22eb9cc8765217d574af38f52071d559 "$revision"
builder=build-after-137.manual.py
suite=full-evidence-gate.manual.test.py
builder_blob=e781fe130fa6df6b32f78ac24bb0932f397544d1
suite_blob=af68cfa654b80c092dbf47cd6593e592fc5447d3
for file in "$builder" "$suite"; do
  test -f "scripts/proposals/$file" && test ! -L "scripts/proposals/$file"
done
test "$(git rev-parse "$revision:scripts/proposals/$builder")" = "$builder_blob"
test "$(git rev-parse "$revision:scripts/proposals/$suite")" = "$suite_blob"
test "$(git hash-object "scripts/proposals/$builder")" = "$builder_blob"
test "$(git hash-object "scripts/proposals/$suite")" = "$suite_blob"
test ! -e "$3" && test ! -L "$3"
output="$(realpath -m -- "$3")"
case "$output/" in "$root/"*) echo 'Evidence must be outside repository' >&2; exit 64;; esac
mkdir -- "$output"
printf '%s\n' 'INCOMPLETE: additional regressions not passed.' > "$output/result.txt"
stage=''
cleanup() {
  local rc=$?
  if [[ -n "$stage" ]]; then rm -rf -- "$stage"; fi
  if (( rc != 0 )); then printf 'FAILED: additional regressions exited %s\n' "$rc" > "$output/result.txt"; fi
}
trap cleanup EXIT
stage="$(mktemp -d)"
for file in "$builder" "$suite"; do
  git show "$revision:scripts/proposals/$file" > "$stage/$file"
done
test "$(git hash-object "$stage/$builder")" = "$builder_blob"
test "$(git hash-object "$stage/$suite")" = "$suite_blob"
mkdir "$stage/home"
clean=(env -i "PATH=$PATH" "HOME=$stage/home" LC_ALL=C)
"${clean[@]}" python3 -I --version > "$output/python-version.txt" 2>&1
printf 'checkout=%s\nscope=14_synthetic_full_evidence_gate_regressions_only\nbuilder_blob=%s\ntest_blob=%s\n' "$revision" "$builder_blob" "$suite_blob" > "$output/scope.txt"
"${clean[@]}" python3 -I -B "$stage/$suite" MWD_FULL_EVIDENCE_REGRESSION_AUTHORIZED > "$output/regressions.log" 2>&1
"${clean[@]}" python3 -I - "$output/regressions.log" <<'PY'
import pathlib, re, sys
lines = pathlib.Path(sys.argv[1]).read_text(encoding='utf-8').splitlines()
summaries = [line for line in lines if re.match(r'^Ran [0-9]+ tests? in ', line)]
if len(summaries) != 1 or not re.fullmatch(r'Ran 14 tests in [0-9]+(?:\.[0-9]+)?s', summaries[0]):
    raise SystemExit('REJECT: incorrect regression count')
if lines[-1:] != ['OK'] or lines.count('OK') != 1:
    raise SystemExit('REJECT: suite not completely successful')
PY
check_checkout
printf '%s\n' 'PASS: 14 additional synthetic evidence-gate regressions only. No build, emulator, hosted service or real-money acceptance.' > "$output/result.txt"
(cd "$output" && sha256sum scope.txt python-version.txt regressions.log result.txt > SHA256SUMS && sha256sum --check --strict SHA256SUMS)
cat "$output/result.txt"
echo 'Independent provenance review required; not part of the 137-test manifest.'
