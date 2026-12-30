#!/usr/bin/env node
'use strict';
// Authorized only in the disposable compatibility stage, not application runtime.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict'),{createRequire}=require('node:module'),{execFileSync}=require('node:child_process');
const root=fs.realpathSync(process.cwd());
assert.equal(process.argv.length,3);
assert.equal(process.argv[2],'MWD_COMPATIBILITY_FIXTURE_AUTHORIZED');
assert.ok(process.getuid()>0&&root.startsWith(fs.realpathSync(process.env.RUNNER_TEMP)+'/mwd-sdk54-compat.'));
const readJson=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const pass=(name,details={})=>console.log('MWD_COMPAT_PASS '+JSON.stringify({name,...details}));
const lock=readJson('package-lock.json'),pkg=readJson('package.json');
const direct=Object.keys(pkg.dependencies);
assert.equal(direct.length,9);
for(const name of direct){
  const k='node_modules/'+name;
  assert.equal(readJson(k+'/package.json').version,lock.packages[k].version,name);
}
assert.equal(readJson('node_modules/expo/package.json').version,'54.0.38');
assert.equal(readJson('node_modules/react-native/package.json').version,'0.81.5');
assert.equal(readJson('node_modules/react/package.json').version,'19.1.0');
const cli='node_modules/expo/node_modules/@expo/cli';
assert.equal(readJson(cli+'/package.json').version,'54.0.28');
pass('nine_direct_packages_and_sdk54_cli',{directCount:direct.length,expo:'54.0.38',reactNative:'0.81.5',cli:'54.0.28'});
const cliRequire=createRequire(path.join(root,cli,'package.json'));
const tar=cliRequire('tar');
assert.equal(readJson('node_modules/tar/package.json').version,'8.2.3');
assert.ok(fs.realpathSync(cliRequire.resolve('tar')).startsWith(root+'/node_modules/tar/'));
assert.equal(typeof tar.extract,'function');
for(const prefix of ['node_modules/@expo/fingerprint','node_modules/expo','node_modules/glob']){
  const mmPath=prefix+'/node_modules/minimatch';
  assert.equal(readJson(mmPath+'/package.json').version,'11.0.31',mmPath);
  const req=createRequire(path.join(root,prefix,'package.json'));
  assert.ok(fs.realpathSync(req.resolve('minimatch')).startsWith(root+'/'+mmPath+'/'),prefix);
  const {minimatch}=req('minimatch');
  assert.equal(minimatch('asset.js','*.js'),true);
  assert.equal(minimatch('asset.json','*.js'),false);
}
assert.ok(fs.realpathSync(cliRequire.resolve('minimatch')).startsWith(root+'/node_modules/expo/node_modules/minimatch/'));
pass('actual_tar_and_minimatch_resolution',{tar:'8.2.3',minimatch:'11.0.31',contexts:3});
const target=path.join(root,cli,'build/src/utils/npm.js');
assert.equal(sha(target),'2d2e70e60b45b7a6f5e5ca8b950a7daa40ca2004632bedf77f1f78323d84ebc7');
const adapter=path.join(root,'adapt-expo54-tar8-8.2.3.draft.cjs');
execFileSync(process.execPath,[adapter,root],{stdio:'inherit'});
assert.equal(sha(target),'f78ec524734ffd16d35a3addeb98d24108b31afd21b6a210bec8c48103f7905f');
pass('adapter_exact_source_and_transformed_hash',{before:'2d2e70e60b45b7a6f5e5ca8b950a7daa40ca2004632bedf77f1f78323d84ebc7',after:sha(target)});
async function fixture(){
  const base=fs.mkdtempSync(path.join(root,'local-fixture.'));
  const src=path.join(base,'source'),archive=path.join(base,'sample.tar.gz');
  fs.mkdirSync(path.join(src,'package'),{recursive:true});
  fs.writeFileSync(path.join(src,'package','keep.txt'),'MWD fixture keep\n');
  fs.writeFileSync(path.join(src,'package','skip.txt'),'MWD fixture skip\n');
  execFileSync('/usr/bin/tar',['-czf',archive,'-C',src,'package']);
  const digest=sha(archive);
  async function extract(name,filter,list){
    const out=path.join(base,name);fs.mkdirSync(out);
    const hash=crypto.createHash('sha256'),entries=[];
    const stream=fs.createReadStream(archive);
    const input=(async function*(){for await(const chunk of stream){hash.update(chunk);yield chunk;}})();
    await tar.extract({input,strict:true,preservePaths:false,cwd:out,strip:1,filter,onentry:entry=>entries.push(entry.path)},list);
    assert.equal(hash.digest('hex'),digest,'input hash mismatch');
    assert.ok(entries.length>0,'onentry callback not observed');
    assert.equal(fs.readFileSync(path.join(out,'keep.txt'),'utf8'),'MWD fixture keep\n');
    return out;
  }
  const all=await extract('all',()=>true,[]);
  assert.equal(fs.readFileSync(path.join(all,'skip.txt'),'utf8'),'MWD fixture skip\n');
  assert.deepEqual(fs.readdirSync(all).sort(),['keep.txt','skip.txt']);
  pass('local_stream_extraction_strip_and_digest');
  const filtered=await extract('filtered',p=>path.basename(p)!=='skip.txt',[]);
  assert.deepEqual(fs.readdirSync(filtered),['keep.txt']);
  pass('local_stream_filter_excludes_unselected_file');
  const selected=await extract('selected',()=>true,['package/keep.txt']);
  assert.deepEqual(fs.readdirSync(selected),['keep.txt']);
  pass('local_stream_file_list_selection');
}
fixture().catch(err=>{console.error(err);process.exitCode=1;});
