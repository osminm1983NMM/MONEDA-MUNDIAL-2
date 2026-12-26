#!/usr/bin/env node
'use strict';
// Manual only; no automatic workflow, packages, Android, hosted database or real funds.
// The vm context is defense in depth, not an OS sandbox. Use an independently
// approved disposable Linux namespace with no network or inherited sockets.
// Example invocation only after authorization and verified isolation:
// timeout 120s node --experimental-vm-modules scripts/proposals/run-mwd-three-pillar-local-preview.draft.cjs MWD_THREE_PILLAR_PREVIEW_CHECKS_AUTHORIZED
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const vm=require('node:vm');

const pins=Object.freeze({
  "pay/transferIntent.js": "5c55b797531f57faf13a8f267d8f606a4c88cf48",
  "pay/recipientInput.js": "22c4892d6af2815952c2033c228218243e3a8013",
  "nexus/commitment.js": "aabaa8f6846c0784afe79bc85747c9c19314217d",
  "nexus/request.js": "0d42eb693e8aded5325b1a94e4e08c4179d5fb8c",
  "nexus/allocation.js": "9bfdbc9ba634f07b351932796843733e7b9a7388",
  "nexus/consentPreview.js": "3989e4a93f9c5f690bb28f5dc6f3ac2327a6375f",
  "intelligence/goalPlan.js": "9413811a9719a82e2206f7f9fa370ae2ef4cf6d8",
  "intelligence/budget.js": "59bb65953bf2bbd49d22ce13c8c3b329ed791df3",
  "intelligence/scenario.js": "3b6baa27cc03580ab8b86bd6043814006374b608",
  "scripts/proposals/mwd-three-pillar-local-preview.draft.js": "de06b0d97feb33373da628e4d2c0a37799f32c6d",
  "scripts/proposals/check-mwd-three-pillar-local-preview.draft.mjs": "e86d6472d4fca4eba15a18a73c20a6d89a23115f"
});
const entry='scripts/proposals/check-mwd-three-pillar-local-preview.draft.mjs';
const approval='MWD_THREE_PILLAR_PREVIEW_CHECKS_AUTHORIZED';
const root=path.resolve(__dirname,'../..');

function requireCondition(ok,message){if(!ok)throw Error(message);}
function isolatedReadOnlyPreflight(){
 requireCondition(process.platform==='linux'&&typeof process.getuid==='function'&&process.getuid()!==0,'Nonroot Linux isolation required');
 const status=fs.readFileSync('/proc/self/status','utf8');
 requireCondition(/^NoNewPrivs:\s+1$/m.test(status),'no-new-privileges required');
 for(const field of ['CapInh','CapPrm','CapEff','CapBnd','CapAmb']){
  const match=status.match(new RegExp('^'+field+':\\s+([0-9a-f]+)$','mi'));
  requireCondition(match&&/^0+$/.test(match[1]),'Linux capability set not empty');
 }
 const interfaces=fs.readFileSync('/proc/net/dev','utf8').split('\n').slice(2)
  .filter(line=>line.trim()).map(line=>line.split(':')[0].trim()).sort();
 const sysfs=fs.readdirSync('/sys/class/net').sort();
 requireCondition(interfaces.length===1&&interfaces[0]==='lo'&&sysfs.length===1&&sysfs[0]==='lo',
  'Loopback-only network namespace and matching sysfs required');
 const ipv4=fs.readFileSync('/proc/net/route','utf8').split('\n').slice(1).filter(line=>line.trim());
 requireCondition(ipv4.every(row=>row.trim().split(/\s+/)[0]==='lo'),'Unexpected IPv4 route');
 const ipv6=fs.readFileSync('/proc/net/ipv6_route','utf8').split('\n').filter(line=>line.trim());
 requireCondition(ipv6.every(row=>row.trim().split(/\s+/).at(-1)==='lo'),'Unexpected IPv6 route');
 for(const fd of fs.readdirSync('/proc/self/fd')){
  try{requireCondition(!fs.readlinkSync('/proc/self/fd/'+fd).startsWith('socket:'),'Unexpected socket descriptor');}
  catch(error){if(error.code!=='ENOENT')throw error;}
 }
}
function readPinned(file){
 requireCondition(Object.hasOwn(pins,file),'Unreviewed module');
 const absolute=path.resolve(root,file);
 requireCondition(absolute.startsWith(root+path.sep)&&fs.realpathSync(absolute)===absolute&&fs.lstatSync(absolute).isFile(),'Unexpected source path');
 const bytes=fs.readFileSync(absolute);
 const digest=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 requireCondition(digest===pins[file],'Pinned source mismatch: '+file);
 return bytes.toString('utf8');
}
async function main(){
 requireCondition(process.argv.length===3&&process.argv[2]===approval,'Separate owner authorization required');
 requireCondition(process.versions.node.split('.')[0]==='22'&&typeof vm.SourceTextModule==='function','Node 22 VM modules required');
 isolatedReadOnlyPreflight();
 // Read and verify every input before constructing any module.
 const sources=new Map(Object.keys(pins).map(file=>[file,readPinned(file)]));
 const context=vm.createContext(Object.create(null),{name:'mwd-preview-projection-checks',
  codeGeneration:{strings:false,wasm:false}});
 const modules=new Map();
 function compile(file){
  requireCondition(sources.has(file),'Module not allowlisted');
  if(!modules.has(file))modules.set(file,new vm.SourceTextModule(sources.get(file),{
   context,identifier:file,
   importModuleDynamically(){throw Error('Dynamic imports forbidden');}
  }));
  return modules.get(file);
 }
 function linker(specifier,ref){
  requireCondition(typeof specifier==='string'&&specifier.startsWith('.'),'Only pinned relative imports allowed');
  let file=path.posix.normalize(path.posix.join(path.posix.dirname(ref.identifier),specifier));
  if(!path.posix.extname(file))file+='.js';
  return compile(file);
 }
 const tests=compile(entry);
 await tests.link(linker);
 await tests.evaluate({timeout:5000});
 requireCondition(modules.size===sources.size,'Pinned import graph not fully used');
 const result=await tests.namespace.runApprovedCases();
 requireCondition(Array.isArray(result)&&result.length===12&&
  new Set(result.map(x=>x.name)).size===12&&result.every(x=>typeof x.name==='string'&&typeof x.passed==='boolean'),
  'Incomplete or malformed case result');
 const passed=result.filter(x=>x.passed).length;
 for(const item of result)console.log((item.passed?'PASS ':'FAIL ')+item.name);
 console.log(JSON.stringify({mode:'DEMO',sourcePins:sources.size,cases:12,passed,failed:12-passed,
  androidRuntimeVerified:false,hostedDatabaseVerified:false,realMoneyAuthorized:false}));
 if(passed!==12)process.exitCode=1;
}
main().catch(error=>{console.error('BLOCKED: '+error.message);process.exitCode=1;});
