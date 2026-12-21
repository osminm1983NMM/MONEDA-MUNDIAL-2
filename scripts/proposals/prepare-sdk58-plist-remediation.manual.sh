#!/usr/bin/env bash
# Isolated experiment; never executes automatically, builds an APK or deploys.
set -euo pipefail
umask 077
if [[ $# != 3 || "$1" != MWD_ISOLATED_DEPENDENCY_REMEDIATION_AUTHORIZED ]]; then
  echo 'Usage: script AUTHORIZATION verified-proposal.zip new-output-directory' >&2
  exit 64
fi
archive="$(realpath -- "$2")"
out="$(realpath -m -- "$3")"
test -f "$archive" && test ! -e "$out"
test "$(sha256sum -- "$archive" | cut -d ' ' -f 1)" = 68d32567d155c4d87a82112921af2894b3516b009e510f14728516de182c4bea
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
mkdir "$out" "$stage/home"
printf '%s\n' 'NOT APPROVED: resolution and compatibility experiment only' > "$out/status.txt"
python3 - "$archive" "$stage" <<'PY'
import sys,zipfile
from pathlib import Path
out=Path(sys.argv[2])
with zipfile.ZipFile(sys.argv[1]) as z:
    for name in ('package.json','package-lock.json'):
        entries=[i for i in z.infolist() if i.filename==name and not i.is_dir()]
        if len(entries)!=1 or entries[0].file_size>5000000:
            raise SystemExit('Unexpected ZIP member: '+name)
        (out/name).write_bytes(z.read(entries[0]))
PY
cd "$stage"
node <<'NODE'
const fs=require('node:fs'),assert=require('node:assert/strict');
const p=JSON.parse(fs.readFileSync('package.json','utf8'));
const l=JSON.parse(fs.readFileSync('package-lock.json','utf8'));
assert.equal(p.dependencies.expo,'58.1.4');
assert.deepEqual(p.overrides,{'cross-spawn':'7.1.1','@expo/fingerprint':{'minimatch':'11.0.10'}});
assert.equal(l.packages['node_modules/plist'].version,'3.1.1');
assert.equal(l.packages['node_modules/simple-plist'].version,'1.3.1');
assert.equal(l.packages['node_modules/xcode'].version,'4.0.0');
// Major-version compatibility is deliberately unapproved until checked.
// Scope the override to the affected chain; do not downgrade Expo.
p.overrides['simple-plist']={'plist':'5.0.1'};
fs.writeFileSync('package.json',JSON.stringify(p,null,2)+'\n');
NODE
clean=(env -i "PATH=$PATH" "HOME=$stage/home" CI=1 LC_ALL=C EXPO_NO_TELEMETRY=1)
"${clean[@]}" npm install --package-lock-only --ignore-scripts --engine-strict --no-audit --no-fund --registry=https://registry.npmjs.org
cp package.json package-lock.json "$out/"
lock="$(sha256sum package-lock.json | cut -d ' ' -f 1)"
"${clean[@]}" npm ci --ignore-scripts --engine-strict --no-audit --no-fund --registry=https://registry.npmjs.org
test "$(sha256sum package-lock.json | cut -d ' ' -f 1)" = "$lock"
"${clean[@]}" npm ls --all --json > "$out/installed-tree.json"
rc=0
"${clean[@]}" npm audit --omit=dev --audit-level=low --registry=https://registry.npmjs.org --json > "$out/audit.json" || rc=$?
node - "$out/audit.json" "$rc" <<'NODE'
const fs=require('node:fs'),r=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
console.log(JSON.stringify({error:r.error||null,counts:r.metadata?.vulnerabilities,findings:Object.keys(r.vulnerabilities||{})},null,2));
if(process.argv[3]!=='0'||r.error||r.metadata?.vulnerabilities?.total!==0||Object.keys(r.vulnerabilities||{}).length)process.exit(1);
NODE
"${clean[@]}" node <<'NODE'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{createRequire}=require('node:module');
const lock=require('./package-lock.json');
let unscopedPlistCount=0;
for(const [name,p] of Object.entries(lock.packages)) {
 // @expo/plist is a different package and must not be forced to plist's version.
 if(name==='node_modules/plist'||name.endsWith('/node_modules/plist')) {
   assert.equal(p.version,'5.0.1',name);
   unscopedPlistCount++;
 }
 if(name) assert.ok(p.integrity && p.resolved?.startsWith('https://registry.npmjs.org/'),name);
}
assert.ok(unscopedPlistCount>0,'Missing resolved unscoped plist');
assert.equal(lock.packages['node_modules/@expo/plist']?.version,'0.10.2','Unrelated Expo plist changed');
const xcodeRequire=createRequire(require.resolve('xcode'));
const simplePath=xcodeRequire.resolve('simple-plist');
const simpleRequire=createRequire(simplePath);
const resolvedPlist=simpleRequire.resolve('plist');
let root=path.dirname(resolvedPlist), metadata;
while(root!==path.dirname(root)) {
 const candidate=path.join(root,'package.json');
 if(fs.existsSync(candidate)) {
  const p=JSON.parse(fs.readFileSync(candidate,'utf8'));
  if(p.name==='plist'){metadata=p;break;}
 }
 root=path.dirname(root);
}
assert.equal(metadata?.version,'5.0.1','Effective plist resolved by simple-plist');
const plist=simpleRequire('plist');
const simple=xcodeRequire('simple-plist');
const fixture={Name:'MWD LAB',Enabled:true,Count:3,Values:['one','two']};
assert.deepEqual(plist.parse(plist.build(fixture)),fixture);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mwd-plist-'));
try {
 const xml=path.join(dir,'test.plist'),binary=path.join(dir,'test-binary.plist');
 simple.writeFileSync(xml,fixture);
 assert.deepEqual(simple.readFileSync(xml),fixture);
 simple.writeBinaryFileSync(binary,fixture);
 assert.deepEqual(simple.readFileSync(binary),fixture);
} finally {fs.rmSync(dir,{recursive:true,force:true});}
assert.equal(typeof require('xcode').project,'function');
console.log('PASS: isolated plist and xcode API compatibility smoke');
NODE
"${clean[@]}" ./node_modules/.bin/expo install --check | tee "$out/expo-compatibility.txt"
test "$(sha256sum package-lock.json | cut -d ' ' -f 1)" = "$lock"
printf '%s\n' "$lock" > "$out/dependency-lock.sha256"
printf '%s\n' 'EXPERIMENT PASS: audit and basic compatibility only; full source/native build and APK validation still required' > "$out/status.txt"
