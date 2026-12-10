#!/usr/bin/env bash
# MANUAL OPT-IN ONLY. No hosted services, physical device, or APK installation.
# Run from a trusted local checkout with the reviewed official postgres:17
# image already present and a local Docker daemon. Do not download images here.
set -euo pipefail
if [[ $# -ne 1 || "$1" != "--authorized-disposable-only" ]]; then
  echo 'Explicit authorization required. No validation started.' >&2
  exit 2
fi
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"
for tool in git node python3 docker; do
  command -v "$tool" >/dev/null || { echo "Missing prerequisite: $tool" >&2; exit 2; }
done
# Check the exact reviewed inputs before starting either block.
check_blob() {
  local expected="$1" file="$2"
  [[ -f "$file" && ! -L "$file" ]] || { echo "Missing or linked file: $file" >&2; exit 2; }
  [[ "$(git hash-object --no-filters -- "$file")" == "$expected" ]] ||
    { echo "Unreviewed input: $file" >&2; exit 2; }
}
check_blob 2c450009fd29cc81361a59a454af2cb7db3eeba3 App.js
check_blob 6fc29a031484939e9ccab25805489591cec411ea scripts/proposals/render-demo-recovery-quarantine.cjs
check_blob 195a64bffb8d55e1ce3888068841766da930c864 scripts/proposals/demo-recovery-quarantine.cjs
check_blob bb96110f2a500195dfa85f1aa40d5896b85b28c7 scripts/proposals/render-demo-recovery-startup-gate.cjs
check_blob f7eb7b4262713570d8f74326e0df4fb487755fbd scripts/tests/demo-recovery-startup-gate.test.cjs
check_blob 9a7660c5a0e72151cd89442841260554616f2111 scripts/proposals/render-demo-recovery-unexpected-event.cjs
check_blob f71f03d3257e3e9ef227bfb28422e78e03f22d00 scripts/tests/demo-recovery-unexpected-event.test.cjs
check_blob a88394b6655ff183972dec238785385b51308cd4 scripts/tests/demo-accounting-audit-differential.py
check_blob 5ec42d674bf0ef87060f930d8b123e47bb1693a4 scripts/audit/demo-accounting-readiness.sql
check_blob e2db19f20e075f36e8800e785cccaa46308184ee scripts/audit/demo-opening-journal-evidence.sql
# Do not inherit Node preloads or Python module search overrides.
unset NODE_OPTIONS NODE_PATH PYTHONPATH PYTHONHOME
node -e 'if(process.versions.node.split(".")[0]!=="22")process.exit(2)'
python3 -I -c 'import sys; sys.exit(0 if sys.version_info >= (3,9) else 2)'
# Ensure the image is already installed locally, not an external Docker endpoint.
while IFS= read -r variable; do unset "$variable"; done < <(compgen -A variable DOCKER_ || true)
docker --host unix:///var/run/docker.sock image inspect postgres:17 >/dev/null
echo 'BLOCK 1/2: synthetic recovery startup differential'
MWD_STARTUP_GATE_TEST_AUTHORIZED=1 node --test scripts/tests/demo-recovery-startup-gate.test.cjs scripts/tests/demo-recovery-unexpected-event.test.cjs
echo 'BLOCK 2/2: synthetic accounting differential in network-isolated Docker'
python3 -I scripts/tests/demo-accounting-audit-differential.py --authorized --docker-image postgres:17
echo 'PASS: both scoped differential suites completed.'
echo 'NOT release acceptance: physical Android, hosted schema, independent opening evidence, backup restore and production approval are separate.'
