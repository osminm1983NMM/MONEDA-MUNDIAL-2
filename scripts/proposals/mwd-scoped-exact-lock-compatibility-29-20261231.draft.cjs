#!/usr/bin/env node
'use strict';
// INACTIVE: isolated compatibility fixture. No application imports and no APK.
// Only after an independently audited candidate lock and explicit approval.
// Use in a verified private network namespace (loopback only) with lifecycle
// scripts disabled. The installed packages are loaded only in this stage.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict'),{createRequire}=require('node:module');
const edges=[
 ['node_modules/@expo/config','glob',15],['node_modules/@expo/config-plugins','glob',15],
 ['node_modules/@expo/fingerprint','glob',15],['node_modules/expo/node_modules/@expo/cli','glob',15],
 ['node_modules/expo/node_modules/@expo/metro-config','glob',15],
 ['node_modules/@expo/xcpretty','js-yaml',4],['node_modules/@istanbuljs/load-nyc-config','js-yaml',3],
 ['node_modules/@react-native/dev-middleware','ws',6],['node_modules/react-native','ws',6],
 ['node_modules/expo/node_modules/@expo/cli','ws',8],['node_modules/metro','ws',7],
 ['node_modules/react-devtools-core','ws',7]
];
function sha(p){return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');}
function read(p){return JSON.parse(fs.readFileSync(p,'utf8'));}
function requireIsolation(){
 assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
 assert.ok(process.getuid()>0);
 const parent=process.env.MWD_PARENT_NET||'';
 assert.match(parent,/^net:\[\d+\]$/);assert.notEqual(fs.readlinkSync('/proc/self/ns/net'),parent);
 const interfaces=fs.readFileSync('/proc/net/dev','utf8').split('\n').slice(2).filter(s=>s.trim()).map(s=>s.split(':')[0].trim());
 assert.deepEqual(interfaces,['lo']);
 for(const line of fs.readFileSync('/proc/net/route','utf8').split('\n').slice(1).filter(x=>x.trim()))assert.equal(line.split(/\s+/)[0],'lo');
 for(const line of fs.readFileSync('/proc/net/ipv6_route','utf8').split('\n').filter(x=>x.trim()))assert.equal(line.trim().split(/\s+/).at(-1),'lo');
 const status=fs.readFileSync('/proc/self/status','utf8');
 assert.match(status,/^NoNewPrivs:\s+1$/m);
 for(const field of ['CapInh','CapPrm','CapEff','CapBnd','CapAmb'])assert.match(status,new RegExp('^'+field+':\\s+0+$','m'));
 for(const fd of fs.readdirSync('/proc/self/fd')){let dest;try{dest=fs.readlinkSync('/proc/self/fd/'+fd);}catch(e){if(e.code==='ENOENT')continue;throw e;}assert.ok(!dest.startsWith('socket:'),'inherited socket');}
}
function findManifest(root,req,n){
 let dir=path.dirname(fs.realpathSync(req.resolve(n)));
 while(dir.startsWith(root+path.sep)){
   const p=path.join(dir,'package.json');
   if(fs.existsSync(p)){const j=read(p);if(j.name===n)return {dir,j};}
   dir=path.dirname(dir);
 }throw Error('module resolution escaped candidate: '+n);
}
const pass=(name,details={})=>console.log('MWD_SCOPED_COMPAT_PASS '+JSON.stringify({name,...details}));
async function main(){
 assert.equal(process.argv.length,5);assert.equal(process.argv[2],'MWD_SCOPED_COMPATIBILITY_AUTHORIZED');
 const root=fs.realpathSync(process.cwd());assert.ok(root.startsWith(fs.realpathSync(process.env.RUNNER_TEMP)+path.sep));
 assert.match(process.argv[3],/^[a-f0-9]{64}$/);assert.match(process.argv[4],/^[a-f0-9]{64}$/);
 assert.equal(sha('package.json'),process.argv[3]);assert.equal(sha('package-lock.json'),process.argv[4]);
 requireIsolation();
 const lock=read('package-lock.json').packages,modules=new Map();
 for(const [parent,n,major] of edges){
   const req=createRequire(path.join(root,parent,'package.json'));
   const {dir,j}=findManifest(root,req,n);
   assert.equal(Number(j.version.split('.')[0]),major);
   const rel=path.relative(root,dir).split(path.sep).join('/');
   assert.equal(lock[rel]?.version,j.version);
   const key=rel;
   if(!modules.has(key))modules.set(key,{n,major,version:j.version,dir,api:req(n)});
   pass('parent_resolves_expected_major',{parent,dependency:n,version:j.version});
 }
 assert.equal(modules.size,11,'candidate should have 11 actual affected installed copies');
 assert.equal(new Set([...modules.values()].map(m=>m.n+'@'+m.version)).size,6,'expected six version groups');
 const fixture=fs.mkdtempSync(path.join(root,'mwd-scoped-local.'));
 try{
   fs.mkdirSync(path.join(fixture,'keep'));fs.mkdirSync(path.join(fixture,'skip'));
   fs.writeFileSync(path.join(fixture,'keep','fixture.js'),'fixture');
   fs.writeFileSync(path.join(fixture,'skip','ignored.js'),'fixture');
   fs.writeFileSync(path.join(fixture,'keep','other.txt'),'fixture');
   const globCopies=[...modules.values()].filter(m=>m.n==='glob');
   assert.equal(globCopies.length,4);
   for(const m of globCopies){
     const glob=m.api;
     assert.equal(typeof glob.glob,'function');assert.equal(typeof glob.globSync,'function');assert.equal(typeof glob.Glob,'function');
     const opts={cwd:fixture,ignore:['skip/**'],nodir:true};
     assert.deepEqual((await glob.glob('**/*.js',opts)).sort(),['keep/fixture.js']);
     assert.deepEqual(glob.globSync('**/*.js',opts).sort(),['keep/fixture.js']);
     pass('glob_async_sync_and_ignore_fixture',{instance:path.relative(root,m.dir),version:m.version});
   }
   // Confirm all six actual lookup contexts find the same audited minimatch.
   const contexts=['node_modules/@expo/fingerprint','node_modules/expo/node_modules/@expo/cli',
     ...globCopies.map(m=>path.relative(root,m.dir))];
   assert.equal(contexts.length,6);
   const shared=path.join(root,'node_modules/minimatch');
   assert.equal(lock['node_modules/minimatch']?.version,'11.0.31');
   assert.equal(lock['node_modules/minimatch']?.integrity,'sha512-0VVQGntbs5RFfnaw6ANgBB/l2Vxwxah4TK+yhXnTkpSpnQiBksd+msHqiZj3qhn3iTwZpFWTXZPfnOQCMTtcfA==');
   for(const context of contexts){
     const req=createRequire(path.join(root,context,'package.json'));
     const lookup=findManifest(root,req,'minimatch');
     assert.equal(lookup.dir,shared);assert.equal(lookup.j.version,'11.0.31');
     const {minimatch}=req('minimatch');
     assert.equal(minimatch('asset.js','*.js'),true);
     assert.equal(minimatch('asset.json','*.js'),false);
     pass('shared_minimatch_resolution',{context,version:'11.0.31'});
   }
   for(const m of [...modules.values()].filter(m=>m.n==='js-yaml')){
     assert.equal(typeof m.api.load,'function');assert.equal(typeof m.api.dump,'function');
     const data={currency:'MWD',amount:12,active:true};
     assert.deepEqual(m.api.load(m.api.dump(data)),data);
     if(m.major===3){assert.equal(typeof m.api.safeLoad,'function');assert.deepEqual(m.api.safeLoad(m.api.safeDump(data)),data);}
     pass('yaml_local_roundtrip',{instance:path.relative(root,m.dir),version:m.version});
   }
   for(const m of [...modules.values()].filter(m=>m.n==='ws')){
     // API surface only: no listener, socket, or connected operation.
     assert.equal(typeof m.api,'function');assert.equal(typeof m.api.Server,'function');
     for(const method of ['send','close','terminate'])assert.equal(typeof m.api.prototype[method],'function');
     pass('websocket_api_no_socket',{instance:path.relative(root,m.dir),version:m.version});
   }
 }finally{fs.rmSync(fixture,{recursive:true,force:true});}
 requireIsolation();
 assert.equal(sha('package.json'),process.argv[3]);assert.equal(sha('package-lock.json'),process.argv[4]);
 console.log(JSON.stringify({status:'MWD_SCOPED_COMPATIBILITY_LOCAL_COMPLETE',expectedCases:29,
    cases:29,apkBuilt:false,appExecuted:false,socketsOpenedByFixture:false,productionReady:false}));
}
main().catch(e=>{console.error('MWD_SCOPED_COMPATIBILITY_BLOCKED: '+String(e.message).slice(0,160));process.exitCode=2;});
