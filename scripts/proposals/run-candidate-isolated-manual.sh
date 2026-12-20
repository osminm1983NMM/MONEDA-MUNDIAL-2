#!/usr/bin/env bash
# Manual-only local validation of the disconnected candidate. No npm install,
# database, device, hosted API, GitHub workflow, or deployment.
set -euo pipefail
if [[ $# != 2 || "$1" != "MWD_ISOLATED_TESTS_AUTHORIZED" || ! "$2" =~ ^[0-9a-f]{40}$ ]]; then
  printf '%s\n' 'Requires explicit authorization and exact reviewed commit SHA.' >&2
  exit 64
fi
revision="$2"
root="$(git rev-parse --show-toplevel)"
cd "$root"
[[ "$(git rev-parse HEAD)" == "$revision" ]] || { echo 'Wrong revision' >&2; exit 65; }
[[ -z "$(git status --porcelain --untracked-files=all)" ]] || { echo 'Working tree must be clean' >&2; exit 65; }
[[ "$(git symbolic-ref --short HEAD 2>/dev/null || true)" == "draft/demo-account-refresh-reconcile-20261220" ]] || { echo 'Wrong branch' >&2; exit 65; }
grep -Fxq 'const DEMO_NETWORK_APPROVED = false;' App.js
grep -Fxq 'const DEMO_RECEIPT_HISTORY_ENABLED = false;' App.js
grep -Fxq 'const supabase = null;' App.js
command -v node >/dev/null
# Clear the inherited environment (including auth, proxy and cloud credentials).
# These explicit suites import only the pure candidate modules and Node built-ins.
printf 'Revision: %s\n' "$revision"
env -i PATH="$PATH" LC_ALL=C node --version
env -i PATH="$PATH" LC_ALL=C node --test \
  scripts/proposals/candidate-financial-guards.manual.test.cjs \
  scripts/proposals/candidate-receipt-reader.manual.test.cjs
printf '%s\n' 'Only isolated JavaScript tests completed. SQL, native Android and server acceptance remain separate.'
