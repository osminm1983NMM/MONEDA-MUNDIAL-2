#!/usr/bin/env bash
# Manual combined synthetic gate. Does not build, install, contact Supabase or run hosted RPC.
# Run on a disposable host with trusted, already available Node 22 and PostgreSQL 17 images.
set -euo pipefail
umask 077
if [[ $# != 4 || "$1" != MWD_INTEGRATED_SYNTHETIC_VALIDATION_AUTHORIZED ]]; then
  echo 'Usage: script AUTHORIZATION node_image_id postgres_image_id new_evidence_directory' >&2
  exit 64
fi
node_image="$2"; pg_image="$3"
[[ "$node_image" =~ ^sha256:[0-9a-f]{64}$ && "$pg_image" =~ ^sha256:[0-9a-f]{64}$ ]]
test "$node_image" != "$pg_image"
export GIT_NO_LAZY_FETCH=1
root="$(git rev-parse --show-toplevel)"
cd "$root"
test -z "$(git status --porcelain --untracked-files=all)"
head="$(git rev-parse HEAD)"
git merge-base --is-ancestor e3f7b51d9c7c57e6e5b0c6739bfb4c22965a28ed "$head"
# Pin actual source, fixture, tests and runners. Future changed blobs require a new review.
while read -r sha file; do
  test "$(git rev-parse "$head:$file")" = "$sha"
  test -f "$file" && test ! -L "$file"
  test "$(git hash-object "$file")" = "$sha"
done <<'MANIFEST'
d812dbf5cda15534be034ce7501f1e4eab0fdc52 App.js
fc311951064c2335a117a5c86e985296f3e3568b candidate-financial-guards.js
a687d02f8bf83ffc47d50645d31b8f0db3c6084b candidate-receipt-reader.js
32ab25433b8c9b505653a4bfb840eab8e4384a1c scripts/proposals/candidate-financial-guards.manual.test.cjs
874d469370a3408ef6b6d743af81c12fb2efdfff scripts/proposals/candidate-receipt-reader.manual.test.cjs
688508f163bc8bd4b7f69f351996ea5fe5da62c9 scripts/proposals/candidate-account-refresh.manual.test.cjs
f7b3237424a13eeb115d8def780a73d4a338bc19 scripts/proposals/candidate-operation-recovery.manual.test.cjs
c700402611b8a0d69a50e5eafc110cbbb3eb6767 scripts/proposals/candidate-reconciliation-fixture.manual.sql
e12e08575a3d1902d08d658956e6f5ed2fa651c6 scripts/proposals/candidate-reservation-reconciliation.manual.sql
596ebe8286c70978b7be01d2df015028e9e68211 scripts/proposals/candidate-transfer-recovery-replay.manual.sql
f88f41b329d9a314cfbb1060af9e32c1bd258fdf scripts/proposals/candidate-duplicate-request.manual.sql
15b3249bb1a8e19534de1762b8869376010e8924 scripts/proposals/run-candidate-73-isolated-manual.sh
7828a8cf814ef343ebd1b6a3a5aaca1872d81b28 scripts/proposals/run-candidate-reconciliation-local.manual.sh
MANIFEST
test "$(docker image inspect --format '{{.Id}}' "$node_image")" = "$node_image"
test "$(docker image inspect --format '{{.Id}}' "$pg_image")" = "$pg_image"
output="$(realpath -m -- "$4")"
case "$output/" in "$root/"*) echo 'Evidence must be outside repository' >&2; exit 64;; esac
test ! -e "$output" && test ! -L "$output"
mkdir -- "$output"
# A missing or failed result must never be interpreted as acceptance.
printf '%s\n' 'INCOMPLETE: synthetic gate has not passed.' > "$output/result.txt"
trap 'rc=$?; if (( rc != 0 )); then printf "FAILED: synthetic gate exited %s\\n" "$rc" > "$output/result.txt"; fi' EXIT
printf 'checkout=%s\njavascript_source=79e82a34b0b1a446bf05af1e57e39f2933674f4a\nnode_image=%s\npostgres_image=%s\n' "$head" "$node_image" "$pg_image" > "$output/scope.txt"
# Pipefail keeps a failed runner from being masked by tee; preserve diagnostics.
bash scripts/proposals/run-candidate-73-isolated-manual.sh MWD_73_CANDIDATE_ISOLATED_TESTS_AUTHORIZED "$node_image" 2>&1 | tee "$output/javascript.log"
grep -Fxq '# pass 73' "$output/javascript.log"
grep -Fxq '# tests 73' "$output/javascript.log"
grep -Fxq '# fail 0' "$output/javascript.log"
grep -Fxq '# skipped 0' "$output/javascript.log"
grep -Fxq '# cancelled 0' "$output/javascript.log"
grep -Fxq '# todo 0' "$output/javascript.log"
bash scripts/proposals/run-candidate-reconciliation-local.manual.sh MWD_RECONCILIATION_REHEARSAL_AUTHORIZED "$pg_image" 2>&1 | tee "$output/accounting.log"
grep -Fxq 'Rehearsal: baseline, mismatch rejection, restoration and transfer replay completed. No real server or RPC tested.' "$output/accounting.log"
test "$(git rev-parse HEAD)" = "$head"
test -z "$(git status --porcelain --untracked-files=all)"
printf '%s\n' 'PASS: combined synthetic gate only. Hosted functionality, APK build and emulator acceptance remain unverified.' > "$output/result.txt"
(cd "$output" && sha256sum scope.txt javascript.log accounting.log result.txt > SHA256SUMS)
cat "$output/result.txt"
