#!/usr/bin/env node
'use strict';
// INACTIVE: exact-input scoped package proposal / candidate lock review.
// This script has no network, npm, lifecycle, application, or APK operations.
// Requires independently verified metadata output and separate approval before use.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const {isDeepStrictEqual:equal}=require('node:util');
const EXPECTED_LOCK_SHA256='27bc34075ab2f0ccd475b5d15f3945e4c2e5759e524be364554d620d66d7da79';
const EXPECTED_RECORD_DELTA=[
  [
    "node_modules/@expo/config-plugins/node_modules/glob",
    null,
    "cd016e38d39c1ee21e549c30d84b90f040795e3955747fae0067d9606b4f702e"
  ],
  [
    "node_modules/@expo/config-plugins/node_modules/path-scurry",
    null,
    "f3ca55d81ccd69fe26ace1e09fb8a48c6df3ee3c1b158e758098d919a35eff56"
  ],
  [
    "node_modules/@expo/config/node_modules/glob",
    null,
    "cd016e38d39c1ee21e549c30d84b90f040795e3955747fae0067d9606b4f702e"
  ],
  [
    "node_modules/@expo/config/node_modules/path-scurry",
    null,
    "f3ca55d81ccd69fe26ace1e09fb8a48c6df3ee3c1b158e758098d919a35eff56"
  ],
  [
    "node_modules/@expo/fingerprint/node_modules/glob",
    null,
    "cd016e38d39c1ee21e549c30d84b90f040795e3955747fae0067d9606b4f702e"
  ],
  [
    "node_modules/@expo/fingerprint/node_modules/minimatch",
    "30b08244afa32bea0bbff3c579aa0c1a6c91543ea79341c9e7f219ce6e5237bd",
    null
  ],
  [
    "node_modules/@expo/fingerprint/node_modules/path-scurry",
    null,
    "f3ca55d81ccd69fe26ace1e09fb8a48c6df3ee3c1b158e758098d919a35eff56"
  ],
  [
    "node_modules/@expo/xcpretty/node_modules/js-yaml",
    "3da68faf930ea628aaf7265a2f529664c1b2fc46d60e4811cf26bb9c92599abe",
    "3e0e181c77ca8909f006c1c7d39ee5685109851801474969f9bf9afff9820d43"
  ],
  [
    "node_modules/@istanbuljs/load-nyc-config/node_modules/js-yaml",
    null,
    "f3bf4da495679cb885d558acae5700cd99ef8bea1b85971e6dd9ca89e83ca13e"
  ],
  [
    "node_modules/@react-native/dev-middleware/node_modules/ws",
    "bf1d966875e9a834d3239cd38a2adc1601a396d288f199bfb5b7b4eaa379430d",
    "caf4734d741e33f3e0b926a174d166821e4d30b4a7188980a63048ae1fa60a36"
  ],
  [
    "node_modules/expo/node_modules/glob",
    null,
    "cd016e38d39c1ee21e549c30d84b90f040795e3955747fae0067d9606b4f702e"
  ],
  [
    "node_modules/expo/node_modules/minimatch",
    "30b08244afa32bea0bbff3c579aa0c1a6c91543ea79341c9e7f219ce6e5237bd",
    null
  ],
  [
    "node_modules/expo/node_modules/path-scurry",
    null,
    "f3ca55d81ccd69fe26ace1e09fb8a48c6df3ee3c1b158e758098d919a35eff56"
  ],
  [
    "node_modules/expo/node_modules/ws",
    "f1dde651e6e5104e2ae4fc9bf627e34c564d4c4740dc404e449e9a4bad586513",
    "cd6dc168e0c05f123d34cbb995f4054eed55906e381a52e5a433ffea954c0033"
  ],
  [
    "node_modules/glob",
    "48b01e200f5c68ff929a0d60edb1957058fa83ba7f6aeb00faadf618d5987df5",
    null
  ],
  [
    "node_modules/glob/node_modules/minimatch",
    "30b08244afa32bea0bbff3c579aa0c1a6c91543ea79341c9e7f219ce6e5237bd",
    null
  ],
  [
    "node_modules/js-yaml",
    "e22067f4f15eb1b3c710ccbc874c545fa84bdb6d18e901de44e1153f75a0b656",
    null
  ],
  [
    "node_modules/metro/node_modules/ws",
    null,
    "1ce900d558838de1aaa820a54fd54e59d8182b763a3a2a9b3d5fb3fdfa403577"
  ],
  [
    "node_modules/minimatch",
    null,
    "30b08244afa32bea0bbff3c579aa0c1a6c91543ea79341c9e7f219ce6e5237bd"
  ],
  [
    "node_modules/minipass",
    "3212be32e5a96dda550bf1bc4a035132e2f543038b93d5fac3c393fbbe5f898f",
    null
  ],
  [
    "node_modules/path-scurry",
    "e1420ecbb4a9c9b549ddcfcc12d47149814922ed39f1a142daafeddc7ce500e0",
    null
  ],
  [
    "node_modules/path-scurry/node_modules/lru-cache",
    "4d201aec4a52b7ac868918676433ef2c0836bb0091adcb37c293ee0cb8b9d07e",
    null
  ],
  [
    "node_modules/react-devtools-core/node_modules/ws",
    null,
    "1ce900d558838de1aaa820a54fd54e59d8182b763a3a2a9b3d5fb3fdfa403577"
  ],
  [
    "node_modules/react-native/node_modules/ws",
    "bf1d966875e9a834d3239cd38a2adc1601a396d288f199bfb5b7b4eaa379430d",
    "caf4734d741e33f3e0b926a174d166821e4d30b4a7188980a63048ae1fa60a36"
  ],
  [
    "node_modules/ws",
    "c0df0dc3aef12e7ca1486b446b180be5a6c1eb7118d2378411e6688979ae1652",
    null
  ]
];
const EXPECTED_RETAINED_EDGE_DRIFT=[
  [
    "node_modules/@expo/config",
    "glob",
    "node_modules/glob",
    "node_modules/@expo/config/node_modules/glob",
    "14.0.6",
    "15.0.14",
    false
  ],
  [
    "node_modules/@expo/config-plugins",
    "glob",
    "node_modules/glob",
    "node_modules/@expo/config-plugins/node_modules/glob",
    "14.0.6",
    "15.0.14",
    false
  ],
  [
    "node_modules/@expo/fingerprint",
    "glob",
    "node_modules/glob",
    "node_modules/@expo/fingerprint/node_modules/glob",
    "14.0.6",
    "15.0.14",
    false
  ],
  [
    "node_modules/@expo/fingerprint",
    "minimatch",
    "node_modules/@expo/fingerprint/node_modules/minimatch",
    "node_modules/minimatch",
    "11.0.31",
    "11.0.31",
    true
  ],
  [
    "node_modules/@expo/xcpretty",
    "js-yaml",
    "node_modules/@expo/xcpretty/node_modules/js-yaml",
    "node_modules/@expo/xcpretty/node_modules/js-yaml",
    "4.3.2",
    "4.3.3",
    false
  ],
  [
    "node_modules/@istanbuljs/load-nyc-config",
    "js-yaml",
    "node_modules/js-yaml",
    "node_modules/@istanbuljs/load-nyc-config/node_modules/js-yaml",
    "3.15.2",
    "3.15.3",
    false
  ],
  [
    "node_modules/@react-native/dev-middleware",
    "ws",
    "node_modules/@react-native/dev-middleware/node_modules/ws",
    "node_modules/@react-native/dev-middleware/node_modules/ws",
    "6.2.7",
    "6.2.9",
    false
  ],
  [
    "node_modules/expo/node_modules/@expo/cli",
    "glob",
    "node_modules/glob",
    "node_modules/expo/node_modules/glob",
    "14.0.6",
    "15.0.14",
    false
  ],
  [
    "node_modules/expo/node_modules/@expo/cli",
    "minimatch",
    "node_modules/expo/node_modules/minimatch",
    "node_modules/minimatch",
    "11.0.31",
    "11.0.31",
    true
  ],
  [
    "node_modules/expo/node_modules/@expo/cli",
    "ws",
    "node_modules/expo/node_modules/ws",
    "node_modules/expo/node_modules/ws",
    "8.23.0",
    "8.23.4",
    false
  ],
  [
    "node_modules/expo/node_modules/@expo/metro-config",
    "glob",
    "node_modules/glob",
    "node_modules/expo/node_modules/glob",
    "14.0.6",
    "15.0.14",
    false
  ],
  [
    "node_modules/metro",
    "ws",
    "node_modules/ws",
    "node_modules/metro/node_modules/ws",
    "7.5.14",
    "7.5.16",
    false
  ],
  [
    "node_modules/react-devtools-core",
    "ws",
    "node_modules/ws",
    "node_modules/react-devtools-core/node_modules/ws",
    "7.5.14",
    "7.5.16",
    false
  ],
  [
    "node_modules/react-native",
    "ws",
    "node_modules/react-native/node_modules/ws",
    "node_modules/react-native/node_modules/ws",
    "6.2.7",
    "6.2.9",
    false
  ]
];
const SOURCE='97ff1913d9e46ee1618490ccd5bf0ae3a99f70a0';
const PKG='0c1e8693590d1c3dc5208d15571f6bbe35647cc4';
const LOCK='ca9d2c51ca4e07ed9cf4c9ed17add4b9cb10bc76';
const groups=[
  ['glob',15,'15.0.14'],['js-yaml',3,'3.15.3'],['js-yaml',4,'4.3.3'],
  ['ws',6,'6.2.9'],['ws',7,'7.5.16'],['ws',8,'8.23.4']
];
const edges=[
  ['node_modules/@expo/config','glob',15,'14.0.6'],
  ['node_modules/@expo/config-plugins','glob',15,'14.0.6'],
  ['node_modules/@expo/fingerprint','glob',15,'14.0.6'],
  ['node_modules/expo/node_modules/@expo/cli','glob',15,'14.0.6'],
  ['node_modules/expo/node_modules/@expo/metro-config','glob',15,'14.0.6'],
  ['node_modules/@expo/xcpretty','js-yaml',4,'4.3.2'],
  ['node_modules/@istanbuljs/load-nyc-config','js-yaml',3,'3.15.2'],
  ['node_modules/@react-native/dev-middleware','ws',6,'6.2.7'],
  ['node_modules/react-native','ws',6,'6.2.7'],
  ['node_modules/expo/node_modules/@expo/cli','ws',8,'8.23.0'],
  ['node_modules/metro','ws',7,'7.5.14'],
  ['node_modules/react-devtools-core','ws',7,'7.5.14']
];
function hash(p){const b=fs.readFileSync(p);return crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');}
function sha256(p){return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');}
function read(p){assert.ok(fs.statSync(p).size<=8_000_000,'oversized input');return JSON.parse(fs.readFileSync(p,'utf8'));}
function vers(v){assert.match(v,/^\d+\.\d+\.\d+$/);const n=v.split('.').map(Number);assert.ok(n.every(Number.isSafeInteger));return n;}
function cmp(a,b){const x=vers(a),y=vers(b);for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]-y[i];return 0;}
const key=(n,m)=>n+'@'+m;
function resolve(records,parent,n){
  assert.ok(/^(?:@[^/]+\/)?[^/]+$/.test(n),'bad dependency name');
  let p=parent;
  while(p){
    const k=p+'/node_modules/'+n;if(records[k])return k;
    const i=p.lastIndexOf('/node_modules/');p=i<0?'':p.slice(0,i);
  }
  const k='node_modules/'+n;return records[k]?k:null;
}
function packageName(k){return k.slice(k.lastIndexOf('node_modules/')+13);}
function requireEdge(records,parent,n,expected){
  assert.ok(records[parent]?.dependencies?.[n],parent+' edge missing: '+n);
  const k=resolve(records,parent,n);assert.ok(k,parent+' resolution unavailable: '+n);
  assert.equal(records[k].version,expected,parent+' wrong version: '+n);return k;
}
function metadata(file,expectedBlob){
  assert.match(expectedBlob,/^[a-f0-9]{40}$/);assert.equal(hash(file),expectedBlob,'metadata evidence changed');
  const r=read(file);
  assert.equal(r.status,'MWD_REGISTRY_METADATA_ONLY');assert.equal(r.source,SOURCE);
  assert.equal(r.lock,LOCK);assert.equal(r.installInvoked,false);assert.equal(r.auditInvoked,false);
  assert.equal(r.apkBuilt,false);assert.equal(r.securityVerified,false);assert.equal(r.productionReady,false);
  assert.equal(r.groups.length,groups.length);
  const found=new Map();
  for(const [name,major,floor] of groups){
    const rows=r.groups.filter(x=>x.name===name&&x.major===major);
    assert.equal(rows.length,1,'missing or duplicate metadata group');
    const x=rows[0];assert.equal(x.observedRangeFloor,floor);
    assert.ok(typeof x.candidate==='string','no published eligible candidate for '+key(name,major));
    assert.equal(vers(x.candidate)[0],major);assert.ok(cmp(x.candidate,floor)>=0);
    assert.equal(x.metadata?.version,x.candidate);
    assert.ok(!x.metadata?.deprecated,'deprecated candidate');
    const integrity=x.metadata?.['dist.integrity'];
    assert.match(integrity,/^sha512-[A-Za-z0-9+/]+={0,2}$/);
    found.set(key(name,major),{version:x.candidate,integrity,meta:x.metadata});
  }
  const glob=found.get('glob@15');
  // The prior audited minimatch pin is retained only if the newly published glob
  // metadata explicitly accepts it through a simple reviewed caret range.
  const mm=glob.meta.dependencies?.minimatch;
  const m=typeof mm==='string'?mm.match(/^\^(11\.\d+\.\d+)$/):null;
  assert.ok(m&&cmp('11.0.31',m[1])>=0,'glob/minimatch compatibility needs independent review');
  return found;
}
function prepare(original,report){
  const p=structuredClone(original),o=p.overrides;
  const v=(n,m)=>report.get(key(n,m)).version;
  for(const n of ['@expo/config','@expo/config-plugins','@expo/fingerprint','@expo/cli','@expo/metro-config']){
    assert.equal(o[n].glob,'14.0.6');o[n].glob=v('glob',15);
  }
  assert.deepEqual(o['glob@14.0.6'],{minimatch:'11.0.31'});
  delete o['glob@14.0.6'];o['glob@'+v('glob',15)]={minimatch:'11.0.31'};
  assert.equal(o.metro,'0.83.8');o.metro={'.':'0.83.8',ws:v('ws',7)};
  assert.equal(o.tar,'8.2.3');assert.equal(o['minimatch@^11.0.0'],'11.0.31');
  o['@expo/cli'].ws=v('ws',8);
  for(const [parent,n,major] of [['@expo/xcpretty','js-yaml',4],
      ['@istanbuljs/load-nyc-config','js-yaml',3],['@react-native/dev-middleware','ws',6],
      ['react-native','ws',6],['react-devtools-core','ws',7]]){
    assert.ok(!Object.hasOwn(o,parent),'unexpected existing override: '+parent);
    o[parent]={[n]:v(n,major)};
  }
  assert.deepEqual(p.dependencies,original.dependencies);
  assert.equal(Object.keys(p.dependencies).length,9);
  return p;
}
function verify(base,proposed,report){
  assert.deepEqual(proposed[''].dependencies,base[''].dependencies);
  for(const dep of Object.keys(base[''].dependencies))
    assert.equal(proposed['node_modules/'+dep]?.version,base['node_modules/'+dep].version,'direct version drift: '+dep);
  for(const [k,v] of [['node_modules/expo','54.0.38'],['node_modules/react-native','0.81.5'],
      ['node_modules/react','19.1.0'],['node_modules/metro','0.83.8'],
      ['node_modules/expo/node_modules/@expo/cli','54.0.28'],['node_modules/tar','8.2.3']])
    assert.equal(proposed[k]?.version,v,'protected runtime/toolchain changed: '+k);
  const rootsOld=new Set(),rootsNew=new Set();
  for(const [parent,n,major,before] of edges){
    const candidate=report.get(key(n,major));
    rootsOld.add(requireEdge(base,parent,n,before));
    const k=requireEdge(proposed,parent,n,candidate.version);
    assert.equal(proposed[k].integrity,candidate.integrity,'registry integrity mismatch: '+k);rootsNew.add(k);
    assert.equal(proposed[parent].version,base[parent].version,'parent drift: '+parent);
  }
  for(const [k,v] of Object.entries(base))if(packageName(k)==='glob'&&v.version==='7.2.3')
    assert.deepEqual(proposed[k],v,'unaffected glob 7 changed: '+k);
  for(const [k,v] of Object.entries(proposed)){
    if(!k)continue;
    assert.ok(!v.link&&typeof v.integrity==='string'&&v.resolved?.startsWith('https://registry.npmjs.org/'),'unapproved lock source: '+k);
    const n=packageName(k);
    if(n==='glob'&&v.version==='7.2.3'){assert.equal(base[k]?.version,'7.2.3');continue;}
    if(['glob','js-yaml','ws'].includes(n)){
      const m=vers(v.version)[0],x=report.get(key(n,m));
      assert.ok(x,'unapproved target major: '+k);assert.equal(v.version,x.version);
      assert.equal(v.integrity,x.integrity);
    }
    if(n==='minimatch'&&v.version.startsWith('11.'))assert.equal(v.version,'11.0.31','minimatch drift');
  }
  // Dependency closure is based on actual old/new locked resolution, not a
  // blanket permission to change unrelated top-level packages.
  function closure(records,roots){
    const seen=new Set(),queue=[...roots];
    while(queue.length){
      const k=queue.pop();if(seen.has(k))continue;seen.add(k);
      const node=records[k];assert.ok(node);
      for(const n of Object.keys({...node.dependencies,...node.optionalDependencies})){
        const resolved=resolve(records,k,n);
        if(resolved&&!seen.has(resolved))queue.push(resolved);
      }
    }return seen;
  }
  // The diagnostic proved these three identical minimatch records were
  // deduplicated into the shared root. This is the only new scope exception.
  // Full lock SHA, record SHA and all retained-parent resolution drift are
  // separately checked below; no arbitrary deduplication is accepted.
  const oldMm=['node_modules/@expo/fingerprint/node_modules/minimatch',
    'node_modules/expo/node_modules/minimatch','node_modules/glob/node_modules/minimatch'];
  const newMm='node_modules/minimatch';
  assert.ok(!base[newMm]&&proposed[newMm]?.version==='11.0.31','unexpected minimatch relocation');
  for(const k of oldMm){
    assert.equal(base[k]?.version,'11.0.31');assert.ok(!proposed[k],'old minimatch path retained');
    assert.deepEqual(base[k],proposed[newMm],'relocated minimatch record differs: '+k);
  }
  for(const parent of ['node_modules/@expo/fingerprint','node_modules/expo/node_modules/@expo/cli']){
    assert.equal(requireEdge(proposed,parent,'minimatch','11.0.31'),newMm);
  }
  const globParents=[...rootsNew].filter(k=>packageName(k)==='glob');
  assert.equal(globParents.length,4,'expected four observed glob copies');
  for(const k of globParents)assert.equal(requireEdge(proposed,k,'minimatch','11.0.31'),newMm);
  const allowed=new Set([...closure(base,rootsOld),...closure(proposed,rootsNew),...oldMm,newMm]);
  const changed=[...new Set([...Object.keys(base),...Object.keys(proposed)])].sort().filter(k=>!equal(base[k],proposed[k]));
  assert.ok(changed.length>0&&changed.length<=120,'unexpected lock delta size');
  for(const k of changed)assert.ok(allowed.has(k),'out-of-scope lock delta: '+k);
  const digest=v=>v?crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex'):null;
  assert.deepEqual(changed.map(k=>[k,digest(base[k]),digest(proposed[k])]),EXPECTED_RECORD_DELTA,'diagnosed 25-record delta changed');
  const drift=[];
  for(const [parent,b] of Object.entries(base)){
    if(!proposed[parent])continue;
    for(const name of new Set([...Object.keys(b.dependencies||{}),...Object.keys(b.optionalDependencies||{}),...Object.keys(b.peerDependencies||{})])){
      const k=resolve(base,parent,name),l=resolve(proposed,parent,name);
      if(k!==l||base[k]?.integrity!==proposed[l]?.integrity)
        drift.push([parent,name,k,l,base[k]?.version??null,proposed[l]?.version??null,base[k]?.integrity===proposed[l]?.integrity]);
    }
  }
  assert.deepEqual(drift,EXPECTED_RETAINED_EDGE_DRIFT,'unexpected retained-parent resolution drift');
  return changed.map(k=>({path:k,old:base[k]?.version??null,next:proposed[k]?.version??null}));
}
function main(){
  const [mode,auth,baseDir,metaFile,metaBlob,candidateDir]=process.argv.slice(2);
  assert.ok(mode==='prepare'||mode==='verify');assert.equal(auth,'MWD_SCOPED_DEPENDENCY_PROPOSAL_AUTHORIZED');
  assert.equal(process.argv.length,mode==='prepare'?7:8);
  assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
  assert.ok(process.getuid()>0);
  const stage=fs.realpathSync(baseDir),temp=fs.realpathSync(process.env.RUNNER_TEMP);
  assert.ok(stage.startsWith(temp+'/'),'base must be disposable');
  const pkg=path.join(stage,'package.json'),lock=path.join(stage,'package-lock.json');
  assert.equal(hash(pkg),PKG);assert.equal(hash(lock),LOCK);
  const original=read(pkg),baseLock=read(lock);
  const report=metadata(metaFile,metaBlob),proposed=prepare(original,report);
  // Validate original resolution against all known affected parents before proposing.
  for(const [parent,n,,before] of edges)requireEdge(baseLock.packages,parent,n,before);
  if(mode==='prepare'){process.stdout.write(JSON.stringify(proposed,null,2)+'\n');return;}
  const c=fs.realpathSync(candidateDir);
  assert.ok(c.startsWith(temp+'/')&&c!==stage,'candidate must be distinct disposable directory');
  assert.deepEqual(read(path.join(c,'package.json')),proposed,'candidate package changed outside reviewed overlay');
  const nextLockFile=path.join(c,'package-lock.json'),nextLock=read(nextLockFile);
  assert.equal(nextLock.lockfileVersion,baseLock.lockfileVersion);
  assert.equal(sha256(nextLockFile),EXPECTED_LOCK_SHA256,'exact diagnostic lock bytes changed');
  const changes=verify(baseLock.packages,nextLock.packages,report);
  console.log(JSON.stringify({status:'MWD_SCOPED_EXACT_LOCK_REVIEW_ONLY',source:SOURCE,metadataBlob:metaBlob,
    directDependencies:9,checkedParentEdges:edges.length,retainedEdgeDrift:EXPECTED_RETAINED_EDGE_DRIFT.length,exactDiagnosedRecords:EXPECTED_RECORD_DELTA.length,changes,packageSha256:sha256(path.join(c,'package.json')),
    lockSha256:sha256(nextLockFile),auditRequired:true,compatibilityRequired:true,buildAuthorized:false,productionReady:false}));
}
try{main();}catch(e){console.error('MWD_SCOPED_LOCK_BLOCKED: '+String(e.message).slice(0,200));process.exitCode=2;}
