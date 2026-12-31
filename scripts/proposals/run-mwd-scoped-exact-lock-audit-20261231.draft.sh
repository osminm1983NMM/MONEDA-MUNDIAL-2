#!/usr/bin/env bash
# Inactive: lock-only reconstruction and fresh audit, no dependencies installed.
set -euo pipefail
umask 077
[[ $# == 1 && "$1" == MWD_SCOPED_EXACT_LOCK_AUDIT_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$(id -u)" != 0 ]]
[[ "$GITHUB_REF" == refs/heads/draft/remittance-exact-lock-audit-20261231 && "$GITHUB_RUN_ATTEMPT" == 1 ]]
: "${RUNNER_TEMP:?}" "${GITHUB_WORKSPACE:?}"
[[ "$(node --version)" == v22.24.0 ]]
source=97ff1913d9e46ee1618490ccd5bf0ae3a99f70a0
root="$(realpath "$GITHUB_WORKSPACE")"
test "$(git -C "$root" rev-parse "$source^{tree}")" = 56fdc4fa7bf4c1744cd2e2e21679a49d3b8cf6dd
test "$(git -C "$root" hash-object --no-filters "$root/scripts/proposals/mwd-scoped-exact-lock-overlay-20261231.draft.cjs")" = 16f1e6d956ab42a2577311031c65e9c81517d214
test "$(git -C "$root" hash-object --no-filters "$root/docs/evidence/mwd-dependency-registry-metadata-20261231.json")" = 3780e1029c5df83633d04dc27398c55c139efa41
test "$(git -C "$root" hash-object --no-filters "$root/scripts/proposals/mwd-scoped-dependency-package-20261231.draft.json")" = 645ad7ab3a393f288eed3636c729a37adc3346d8
work="$(mktemp -d "$RUNNER_TEMP/mwd-scoped-lock.XXXXXXXX")"
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/original" "$work/candidate" "$work/home"
# npm 10 rejects coalescing user and global config to the same /dev/null.
: > "$work/home/user.npmrc"
: > "$work/home/global.npmrc"
test "$(realpath "$work/home/user.npmrc")" != "$(realpath "$work/home/global.npmrc")"
git -C "$root" show "$source:package.json" > "$work/original/package.json"
git -C "$root" show "$source:package-lock.json" > "$work/original/package-lock.json"
test "$(git hash-object --no-filters "$work/original/package.json")" = 0c1e8693590d1c3dc5208d15571f6bbe35647cc4
test "$(git hash-object --no-filters "$work/original/package-lock.json")" = ca9d2c51ca4e07ed9cf4c9ed17add4b9cb10bc76
clean=(env -i "PATH=$PATH" "HOME=$work/home" "RUNNER_TEMP=$RUNNER_TEMP" GITHUB_ACTIONS=true RUNNER_ENVIRONMENT=github-hosted CI=1 LC_ALL=C EXPO_NO_TELEMETRY=1 EXPO_NO_DOTENV=1 npm_config_ignore_scripts=true "npm_config_userconfig=$work/home/user.npmrc" "npm_config_globalconfig=$work/home/global.npmrc")
"${clean[@]}" node "$root/scripts/proposals/mwd-scoped-exact-lock-overlay-20261231.draft.cjs" prepare MWD_SCOPED_DEPENDENCY_PROPOSAL_AUTHORIZED "$work/original" "$root/docs/evidence/mwd-dependency-registry-metadata-20261231.json" 3780e1029c5df83633d04dc27398c55c139efa41 > "$work/candidate/package.json"
cmp "$work/candidate/package.json" "$root/scripts/proposals/mwd-scoped-dependency-package-20261231.draft.json"
cp "$work/original/package-lock.json" "$work/candidate/package-lock.json"
cd "$work/candidate"
test ! -e node_modules
"${clean[@]}" npm install --package-lock-only --ignore-scripts --engine-strict --no-audit --no-fund --registry=https://registry.npmjs.org
test ! -e node_modules
printf '%s  package-lock.json\n' 27bc34075ab2f0ccd475b5d15f3945e4c2e5759e524be364554d620d66d7da79 | sha256sum -c -
cmp package.json "$root/scripts/proposals/mwd-scoped-dependency-package-20261231.draft.json"
"${clean[@]}" node "$root/scripts/proposals/mwd-scoped-exact-lock-overlay-20261231.draft.cjs" verify MWD_SCOPED_DEPENDENCY_PROPOSAL_AUTHORIZED "$work/original" "$root/docs/evidence/mwd-dependency-registry-metadata-20261231.json" 3780e1029c5df83633d04dc27398c55c139efa41 "$work/candidate"
rc=0
"${clean[@]}" npm audit --package-lock-only --omit=dev --audit-level=low --registry=https://registry.npmjs.org --json > "$work/audit.json" || rc=$?
"${clean[@]}" node - "$work/audit.json" "$rc" <<'NODE'
const fs=require('node:fs'),assert=require('node:assert/strict');
const r=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
console.log(JSON.stringify({status:'MWD_SCOPED_PROPOSAL_AUDIT',exitCode:Number(process.argv[3]),counts:r.metadata?.vulnerabilities,findings:Object.keys(r.vulnerabilities||{})}));
assert.equal(process.argv[3],'0');assert.ok(!r.error);
assert.equal(r.metadata?.vulnerabilities?.total,0);assert.equal(Object.keys(r.vulnerabilities||{}).length,0);
NODE
test ! -e node_modules
cmp package.json "$root/scripts/proposals/mwd-scoped-dependency-package-20261231.draft.json"
test "$(git hash-object --no-filters "$work/original/package.json")" = 0c1e8693590d1c3dc5208d15571f6bbe35647cc4
test "$(git hash-object --no-filters "$work/original/package-lock.json")" = ca9d2c51ca4e07ed9cf4c9ed17add4b9cb10bc76
# Emit exact bounded reconstruction ledger only after successful audit.
"${clean[@]}" node - "$work/original" <<'NODE'
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{isDeepStrictEqual:eq}=require('node:util');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const before=read(process.argv[2]+'/package-lock.json'),after=read('package-lock.json'),pkg=read('package.json');
const keys=Object.keys(after.packages),sorted=[...keys].sort();
const changed=[...new Set([...Object.keys(before.packages),...keys])].sort().filter(k=>!eq(before.packages[k],after.packages[k]));
assert.ok(changed.length>0&&changed.length<=120);
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const header={schema:'MWD_SCOPED_EXACT_AUDITED_LOCK_DELTA_V1',source:'97ff1913d9e46ee1618490ccd5bf0ae3a99f70a0',metadataBlob:'3780e1029c5df83633d04dc27398c55c139efa41',pkg,top:Object.fromEntries(Object.entries(after).filter(([k])=>k!=='packages')),topOrder:Object.keys(after),packageOrder:JSON.stringify(keys)===JSON.stringify(sorted)?null:keys,changedCount:changed.length,packageCount:keys.length,packageSha256:sha('package.json'),lockSha256:sha('package-lock.json'),compatibilityVerified:false,apkBuilt:false,productionReady:false};
console.log('MWD_SCOPED_LOCK_HEADER '+JSON.stringify(header));
for(const k of changed)console.log('MWD_SCOPED_LOCK_ENTRY '+JSON.stringify([k,after.packages[k]??null]));
console.log('MWD_SCOPED_LOCK_DELTA_END '+header.lockSha256);
NODE
echo 'MWD_SCOPED_EXACT_LOCK_AUDIT_COMPLETE: zero findings; no modules installed, no app or APK; compatibility pending'
