#!/usr/bin/env bash
# INACTIVE DRAFT. Resolve a proposal for review only, after separate owner approval.
# Do not run a build, application, dependency lifecycle script or Android test.
set -euo pipefail
umask 077
[[ $# == 3 && "$1" == MWD_INTEGRATED_DEPENDENCY_PROPOSAL_AUTHORIZED ]] || exit 2
[[ "$GITHUB_ACTIONS" == true && "$RUNNER_ENVIRONMENT" == github-hosted && "$(id -u)" != 0 ]]
: "$RUNNER_TEMP" "$GITHUB_WORKSPACE"
test "$(node --version)" = v22.24.0
tar_version="$2"
minimatch_version="$3"
source=e9972eab8f4fc62a0962b2a2b2731aff044ac976
# Select exact, independently reviewed published versions only. The incident
# audit's affected ranges are a minimum boundary, not a guarantee of safety.
[[ "$tar_version" =~ ^8\.[0-9]+\.[0-9]+$ && "$minimatch_version" =~ ^11\.[0-9]+\.[0-9]+$ ]]
node - "$tar_version" "$minimatch_version" <<'NODE'
const [tar,mm]=process.argv.slice(2).map(v=>v.split('.').map(Number));
const ok=(v,n)=>v.every(Number.isSafeInteger)&&(v[1]>n[0]||(v[1]===n[0]&&v[2]>=n[1]));
if(!ok(tar,[2,1])||!ok(mm,[0,25])) process.exit(2);
NODE
test "$(git -C "$GITHUB_WORKSPACE" rev-parse "$source:package.json")" = ab6a7c6c173b46a6e0e6271e1a879d8553cc70f0
test "$(git -C "$GITHUB_WORKSPACE" rev-parse "$source:package-lock.json")" = 3f010d061b30c82d2220dbafa8a292d4965e6350
stage="$(mktemp -d "$RUNNER_TEMP/mwd-dependency-proposal.XXXXXXXX")"
trap 'rm -rf -- "$stage"' EXIT
mkdir "$stage/home" "$stage/source" "$stage/original"
git -C "$GITHUB_WORKSPACE" show "$source:package.json" > "$stage/original/package.json"
git -C "$GITHUB_WORKSPACE" show "$source:package-lock.json" > "$stage/original/package-lock.json"
test "$(git hash-object --no-filters "$stage/original/package.json")" = ab6a7c6c173b46a6e0e6271e1a879d8553cc70f0
test "$(git hash-object --no-filters "$stage/original/package-lock.json")" = 3f010d061b30c82d2220dbafa8a292d4965e6350
cp "$stage/original/"*.json "$stage/source/"
cd "$stage/source"
clean=(env -i "PATH=$PATH" "HOME=$stage/home" CI=1 LC_ALL=C EXPO_NO_TELEMETRY=1 EXPO_NO_DOTENV=1)
# Confirm publication against the registry, never guess an available version.
test "$("$(command -v env)" -i "PATH=$PATH" "HOME=$stage/home" npm view "tar@$tar_version" version --registry=https://registry.npmjs.org)" = "$tar_version"
test "$("$(command -v env)" -i "PATH=$PATH" "HOME=$stage/home" npm view "minimatch@$minimatch_version" version --registry=https://registry.npmjs.org)" = "$minimatch_version"
"${clean[@]}" node - "$tar_version" "$minimatch_version" <<'NODE'
const fs=require('node:fs'),assert=require('node:assert/strict');
const [tar,mm]=process.argv.slice(2);
const p=JSON.parse(fs.readFileSync('package.json','utf8'));
assert.equal(p.dependencies.expo,'~54.0.0');
assert.equal(p.dependencies['react-native'],'0.81.5');
assert.equal(p.overrides.tar,'8.0.2');
p.overrides.tar=tar;
for(const key of ['@expo/fingerprint','@expo/cli','glob@14.0.6']){
  assert.equal(p.overrides[key].minimatch,'11.0.10');
  p.overrides[key].minimatch=mm;
}
assert.equal(p.overrides['minimatch@^11.0.0'],'11.0.10');
p.overrides['minimatch@^11.0.0']=mm;
fs.writeFileSync('package.json',JSON.stringify(p,null,2)+'\n');
NODE
"${clean[@]}" npm install --package-lock-only --ignore-scripts --engine-strict --no-audit --no-fund --registry=https://registry.npmjs.org
"${clean[@]}" node - "$stage/original" "$tar_version" "$minimatch_version" <<'NODE'
const fs=require('node:fs'),assert=require('node:assert/strict');
const [base,tar,mm]=process.argv.slice(2);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const old=read(base+'/package.json'),next=read('package.json');
old.overrides.tar=tar;
for(const key of ['@expo/fingerprint','@expo/cli','glob@14.0.6'])old.overrides[key].minimatch=mm;
old.overrides['minimatch@^11.0.0']=mm;
assert.deepEqual(next,old,'unexpected package.json change');
const before=read(base+'/package-lock.json').packages,after=read('package-lock.json').packages;
assert.deepEqual(before[''].dependencies,after[''].dependencies,'direct dependencies changed');
for(const dep of Object.keys(next.dependencies)){
  const k='node_modules/'+dep;
  assert.equal(before[k]?.version,after[k]?.version,'direct version drift: '+dep);
}
for(const [k,v] of Object.entries(after)){
  if(!k)continue;
  assert.ok(v.integrity&&v.resolved?.startsWith('https://registry.npmjs.org/'),'unapproved registry or missing integrity: '+k);
  if(/(^|\/)node_modules\/tar$/.test(k))assert.equal(v.version,tar,k);
  if(/(^|\/)node_modules\/minimatch$/.test(k)&&v.version.startsWith('11.'))assert.equal(v.version,mm,k);
}
const all=[...new Set([...Object.keys(before),...Object.keys(after)])].sort();
const changed=all.filter(k=>JSON.stringify(before[k])!==JSON.stringify(after[k])).map(k=>({path:k,previous:before[k]?.version??null,proposed:after[k]?.version??null}));
assert.ok(changed.length>0,'no change in lock');
console.log(JSON.stringify({status:'PROPOSED_LOCK_DIFF_REQUIRES_REVIEW',source:'e9972eab8f4fc62a0962b2a2b2731aff044ac976',changes:changed},null,2));
NODE
# Audit is mandatory. Never bypass a nonzero exit or any advisory.
rc=0
"${clean[@]}" npm audit --package-lock-only --omit=dev --audit-level=low --registry=https://registry.npmjs.org --json > "$stage/audit.json" || rc=$?
"${clean[@]}" node - "$stage/audit.json" "$rc" <<'NODE'
const fs=require('node:fs'),assert=require('node:assert/strict');
const r=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
console.log(JSON.stringify({status:'PROPOSAL_AUDIT',exitCode:Number(process.argv[3]),counts:r.metadata?.vulnerabilities,findings:Object.keys(r.vulnerabilities||{})}));
assert.equal(process.argv[3],'0'); assert.ok(!r.error);
assert.equal(r.metadata?.vulnerabilities?.total,0);assert.equal(Object.keys(r.vulnerabilities||{}).length,0);
NODE
# Emit a limited, reproducible delta from audited lock bytes, not a binary
# artifact or unreviewed package. Consumer must verify exact SHA-256 before
# saving proposal copies. Original package and lock are unchanged.
"${clean[@]}" node - "$stage/original" <<'NODE'
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const before=read(process.argv[2]+'/package-lock.json'),after=read('package-lock.json');
const pkg=read('package.json');
const keys=Object.keys(after.packages),sorted=[...keys].sort();
const changed=[...new Set([...Object.keys(before.packages),...keys])].sort().filter(k=>JSON.stringify(before.packages[k])!==JSON.stringify(after.packages[k]));
assert.ok(changed.length>0&&changed.length<=100,'unexpectedly broad resolved lock change');
const top=Object.fromEntries(Object.entries(after).filter(([k])=>k!=='packages'));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const header={schema:'MWD_AUDITED_DEPENDENCY_DELTA_V1',source:'e9972eab8f4fc62a0962b2a2b2731aff044ac976',pkg,top,topOrder:Object.keys(after),packageOrder:JSON.stringify(keys)===JSON.stringify(sorted)?null:keys,changedCount:changed.length,packageCount:keys.length,packageSha256:sha('package.json'),lockSha256:sha('package-lock.json')};
console.log('MWD_REMEDIATION_HEADER '+JSON.stringify(header));
for(const k of changed)console.log('MWD_REMEDIATION_ENTRY '+JSON.stringify([k,after.packages[k]??null]));
console.log('MWD_REMEDIATION_DELTA_END '+header.lockSha256);
NODE
sha256sum package.json package-lock.json
echo 'PROPOSAL ONLY: review complete lock diff and SDK54 adapter; no dependency installation, app build, tests, upload or publication. Temporary files removed.'
