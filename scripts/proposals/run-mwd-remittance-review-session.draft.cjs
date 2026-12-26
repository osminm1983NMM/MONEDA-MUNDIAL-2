#!/usr/bin/env node
'use strict';
// Manual only; no automatic workflow, packages, Android, hosted database or real funds.
// The vm context is defense in depth, not an OS sandbox. Use an independently
// approved disposable Linux namespace with no network or inherited sockets.
// Example invocation only after authorization and verified isolation:
// timeout 120s node --experimental-vm-modules scripts/proposals/run-mwd-remittance-review-session.draft.cjs MWD_REMITTANCE_REVIEW_SESSION_AUTHORIZED
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const vm=require('node:vm');

const pins=Object.freeze({
  "remittances/quoteReviewSession.draft.js": "7bd20f42fa6436a825422cfe57c0f70467c4fabe",
  "remittances/transferAcknowledgment.js": "0915026339139803eca35f2bbd38a1e9934b56ae",
  "remittances/transferDraft.js": "de22491445bb58120734c94ec0bedf526f2819cb",
  "remittances/recipientDraft.js": "528cc25fe1e7332db50174ebca0423ce2128efec",
  "remittances/quoteReview.js": "9e15fb081cc34a969707b611dea83be01e4ab85b",
  "remittances/quotePreview.js": "042a36282bfd09ed497aca1d196e404f33927467",
  "remittances/quoteConfirmation.js": "1acafe78cb00ef4c26f3470fc410551c3e8ee45f",
  "scripts/proposals/check-mwd-remittance-review-session.draft.mjs": "2380872eb67bce982e261517cf0a6e95e0a7c046"
});
const entry='scripts/proposals/check-mwd-remittance-review-session.draft.mjs';
const approval='MWD_REMITTANCE_REVIEW_SESSION_AUTHORIZED';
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
 const context=vm.createContext(Object.create(null),{name:'mwd-remittance-review-session-checks',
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
