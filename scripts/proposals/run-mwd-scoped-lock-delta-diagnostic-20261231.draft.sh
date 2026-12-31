#!/usr/bin/env bash
# Inactive: lock-only difference diagnostic. No audit, installation or APK.
set -euo pipefail
umask 077
[[ $# == 1 && "$1" == MWD_SCOPED_LOCK_DELTA_DIAGNOSTIC_AUTHORIZED ]] || exit 2
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "$(id -u)" != 0 ]]
[[ "$GITHUB_REF" == refs/heads/draft/remittance-lock-delta-diagnostic-20261231 && "$GITHUB_RUN_ATTEMPT" == 1 ]]
: "${RUNNER_TEMP:?}" "${GITHUB_WORKSPACE:?}"
[[ "$(node --version)" == v22.24.0 ]]
source=97ff1913d9e46ee1618490ccd5bf0ae3a99f70a0
root="$(realpath "$GITHUB_WORKSPACE")"
test "$(git -C "$root" rev-parse "$source^{tree}")" = 56fdc4fa7bf4c1744cd2e2e21679a49d3b8cf6dd
test "$(git -C "$root" hash-object --no-filters "$root/scripts/proposals/mwd-scoped-dependency-overlay-20261231.draft.cjs")" = ff714f85e3ebc7b2d7f68dabedc1b690f2178396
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
"${clean[@]}" node "$root/scripts/proposals/mwd-scoped-dependency-overlay-20261231.draft.cjs" prepare MWD_SCOPED_DEPENDENCY_PROPOSAL_AUTHORIZED "$work/original" "$root/docs/evidence/mwd-dependency-registry-metadata-20261231.json" 3780e1029c5df83633d04dc27398c55c139efa41 > "$work/candidate/package.json"
cmp "$work/candidate/package.json" "$root/scripts/proposals/mwd-scoped-dependency-package-20261231.draft.json"
cp "$work/original/package-lock.json" "$work/candidate/package-lock.json"
cd "$work/candidate"
test ! -e node_modules
"${clean[@]}" npm install --package-lock-only --ignore-scripts --engine-strict --no-audit --no-fund --registry=https://registry.npmjs.org
test ! -e node_modules
cmp package.json "$root/scripts/proposals/mwd-scoped-dependency-package-20261231.draft.json"
# Deliberately do NOT call the scope-approval verifier or npm audit. This
# diagnostic only records exact lock metadata for later independent review.
"${clean[@]}" node - "$work/original" <<'NODE'
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{isDeepStrictEqual:eq}=require('node:util');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const base=read(process.argv[2]+'/package-lock.json').packages;
const next=read('package-lock.json').packages;
const names=[...new Set([...Object.keys(base),...Object.keys(next)])].sort();
const changes=names.filter(k=>!eq(base[k],next[k]));
assert.ok(changes.length>0 && changes.length<=120,'Unexpected difference size');
function summary(v){
 if(!v)return null;
 // Only registry packages and safe lock metadata. Never print arbitrary files.
 if(v.resolved){const u=new URL(v.resolved);assert.equal(u.protocol,'https:');assert.equal(u.hostname,'registry.npmjs.org');assert.ok(!u.username&&!u.password&&!u.search&&!u.hash);}
 return {version:v.version??null,integrity:v.integrity??null,resolved:v.resolved??null,dependencies:v.dependencies??{},optionalDependencies:v.optionalDependencies??{},peerDependencies:v.peerDependencies??{},engines:v.engines??{},dev:v.dev??false,optional:v.optional??false,peer:v.peer??false,recordSha256:crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex')};
}
function resolve(records,parent,n){
 let p=parent;while(p){const k=p+'/node_modules/'+n;if(records[k])return k;const i=p.lastIndexOf('/node_modules/');p=i<0?'':p.slice(0,i);}
 const k='node_modules/'+n;return records[k]?k:null;
}
const header={status:'MWD_SCOPED_LOCK_DIFF_DIAGNOSTIC_ONLY',changes:changes.length,
 originalPackageCount:Object.keys(base).length,candidatePackageCount:Object.keys(next).length,
 lockSha256:crypto.createHash('sha256').update(fs.readFileSync('package-lock.json')).digest('hex'),
 installationInvoked:false,auditInvoked:false,scopeAccepted:false,apkBuilt:false,productionReady:false};
console.log('MWD_LOCK_DIFF_HEADER '+JSON.stringify(header));
for(const k of changes)console.log('MWD_LOCK_DIFF_ENTRY '+JSON.stringify({path:k,before:summary(base[k]),after:summary(next[k])}));
for(const parent of ['node_modules/@expo/fingerprint','node_modules/expo/node_modules/@expo/cli','node_modules/glob']){
 const old=resolve(base,parent,'minimatch'),current=resolve(next,parent,'minimatch');
 console.log('MWD_MINIMATCH_RESOLUTION '+JSON.stringify({parent,before:old,beforeVersion:old?base[old].version:null,beforeIntegrity:old?base[old].integrity:null,
 after:current,afterVersion:current?next[current].version:null,afterIntegrity:current?next[current].integrity:null}));
}
console.log('MWD_LOCK_DIFF_END '+header.lockSha256);
NODE
test ! -e node_modules
cmp package.json "$root/scripts/proposals/mwd-scoped-dependency-package-20261231.draft.json"
test "$(git hash-object --no-filters "$work/original/package.json")" = 0c1e8693590d1c3dc5208d15571f6bbe35647cc4
test "$(git hash-object --no-filters "$work/original/package-lock.json")" = ca9d2c51ca4e07ed9cf4c9ed17add4b9cb10bc76
echo 'MWD_SCOPED_LOCK_DIFF_DIAGNOSTIC_COMPLETE: no audit or approval; separate review required'
