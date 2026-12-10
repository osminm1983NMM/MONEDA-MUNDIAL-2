#!/usr/bin/env bash
# Only execute after the owner authorizes the NEW differential tests.
# No remote database, APK build, real login, or repeated financial transfers.
set -euo pipefail
[[ $# == 1 && "$1" == --authorized-disposable-only ]] || {
 echo 'Explicit authorization for new differential checks required.' >&2
 exit 2
}
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root"
[[ "$(git hash-object -- 'scripts/tests/demo-recovery-staging.manual.cjs')" == '6b734e8b1e614ae4c8d7a89c508b41be58078f33' ]] || { echo 'Integrity mismatch: scripts/tests/demo-recovery-staging.manual.cjs' >&2; exit 2; }
[[ "$(git hash-object -- 'scripts/tests/demo-recovery-integration.manual.cjs')" == 'bf2cc937f46abf961ae8b51e8b411bef288cb014' ]] || { echo 'Integrity mismatch: scripts/tests/demo-recovery-integration.manual.cjs' >&2; exit 2; }
[[ "$(git hash-object -- 'scripts/tests/demo-recovery-quarantine.manual.cjs')" == '8582c96ce6cb38eac1842790e1ef2b25cec47eb1' ]] || { echo 'Integrity mismatch: scripts/tests/demo-recovery-quarantine.manual.cjs' >&2; exit 2; }
[[ "$(git hash-object -- 'scripts/proposals/demo-recovery-quarantine.cjs')" == '195a64bffb8d55e1ce3888068841766da930c864' ]] || { echo 'Integrity mismatch: scripts/proposals/demo-recovery-quarantine.cjs' >&2; exit 2; }
[[ "$(git hash-object -- 'scripts/proposals/render-demo-recovery-quarantine.cjs')" == '6fc29a031484939e9ccab25805489591cec411ea' ]] || { echo 'Integrity mismatch: scripts/proposals/render-demo-recovery-quarantine.cjs' >&2; exit 2; }
[[ "$(git hash-object -- 'scripts/audit/launch-demo-disposable-security-rehearsal.sh')" == '9a4f0d323dd127493d2f21c411dfc6738656d78f' ]] || { echo 'Integrity mismatch: scripts/audit/launch-demo-disposable-security-rehearsal.sh' >&2; exit 2; }
[[ "$(git hash-object -- 'scripts/audit/run-demo-security-rehearsals.sh')" == '43de9b6f59d5f2000c06d2dba011a4ce1b0aa6db' ]] || { echo 'Integrity mismatch: scripts/audit/run-demo-security-rehearsals.sh' >&2; exit 2; }
[[ "$(git hash-object -- 'App.js')" == '2c450009fd29cc81361a59a454af2cb7db3eeba3' ]] || { echo 'Integrity mismatch: App.js' >&2; exit 2; }
[[ "$(git hash-object -- 'auth-storage.js')" == '56c08654c79860615322084e3f6e64af11684263' ]] || { echo 'Integrity mismatch: auth-storage.js' >&2; exit 2; }
[[ "$(git hash-object -- 'scripts/stage-unified-lab.cjs')" == '79044f5028a92c95b5cc4b6d8445f2ac37561371' ]] || { echo 'Integrity mismatch: scripts/stage-unified-lab.cjs' >&2; exit 2; }
[[ "$(git hash-object -- 'app.json')" == 'ca7d5498f8e7831f4553074f6a8683d57881fb9c' ]] || { echo 'Integrity mismatch: app.json' >&2; exit 2; }
[[ "$(git hash-object -- 'financial-sandbox/mobile/unified-lab-entry.jsx')" == '223a3e10933ec92b14c936e9bdeb85aac08f59c8' ]] || { echo 'Integrity mismatch: financial-sandbox/mobile/unified-lab-entry.jsx' >&2; exit 2; }
[[ "$(git hash-object -- 'financial-sandbox/mobile/hosted-lab-entry.jsx')" == '5c2d27af662d7bb742d04af32d7fc35da69e4702' ]] || { echo 'Integrity mismatch: financial-sandbox/mobile/hosted-lab-entry.jsx' >&2; exit 2; }
# Separate local test stages; failure stops the gate before the next stage.
node --test scripts/tests/demo-recovery-quarantine.manual.cjs scripts/tests/demo-recovery-integration.manual.cjs scripts/tests/demo-recovery-staging.manual.cjs
bash scripts/audit/launch-demo-disposable-security-rehearsal.sh --authorized-disposable-only
echo 'New local differential checks passed. Hosted and physical Android acceptance still required.'
