'use strict';
// Inactive proposal. Separate owner approval and disposable network isolation
// required before invocation. Nothing executes on import.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'../..');
const AUTH='MWD_ASSETS_INTELLIGENCE_18_AUTHORIZED';
const PINS=Object.freeze({
  "demo-data-boundary.js": "33da263b5ef9154675bf3ca6f9ebbede3b31c717",
  "intelligence/budget.js": "94daad9840d4f63d9ec323cad07358fe1e5cb997",
  "intelligence/scenario.js": "ece620d6c8f96e61aa434129df857bb7ea58011e",
  "intelligence/goalPlan.js": "9baf10e42f3f5f5062a4c9e8ed889ab4a348ee96",
  "scripts/proposals/mwd-parallel-financial-boundaries.manual.cjs": "97cab40c0b85e3f62ca5807132eed60f5f60a762",
  "scripts/proposals/mwd-stable-redemption-transition.manual.cjs": "7b283ee06ebab0d179d267126b59169bd604f04f",
  "scripts/proposals/mwd-variable-allocation-transition.manual.cjs": "191d163af1bff78a5e82d598b4a4ae23071d8513",
  "scripts/proposals/mwd-asset-example-projection.draft.cjs": "45fc5ff72014137fa71611c19db60997e34aecdb"
});
function readPinned(rel,sha){
 const file=path.resolve(ROOT,rel);
 assert.ok(file.startsWith(ROOT+path.sep)&&fs.lstatSync(file).isFile()&&fs.realpathSync(file)===file);
 const bytes=fs.readFileSync(file);
 assert.equal(crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),sha);
 return bytes.toString('utf8');
}
async function main(){
 assert.equal(process.argv.length,3);assert.equal(process.argv[2],AUTH);
 assert.equal(typeof vm.SourceTextModule,'function');
 const ctx=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});
 const sources=new Map(Object.entries(PINS).map(([rel,sha])=>[rel,readPinned(rel,sha)]));
 const cjs=new Map();
 function resolve(from,spec,extension){
  assert.ok(spec.startsWith('./')||spec.startsWith('../'));
  let rel=path.posix.normalize(path.posix.join(path.posix.dirname(from),spec));
  if(!path.posix.extname(rel))rel+=extension;
  assert.ok(sources.has(rel)&&rel.endsWith(extension));return rel;
 }
 function loadCjs(rel){
  if(cjs.has(rel))return cjs.get(rel).exports;
  const module={exports:{}};cjs.set(rel,module);
  const wrapper=vm.compileFunction(sources.get(rel),['require','module','exports'],{parsingContext:ctx,filename:rel});
  wrapper(spec=>loadCjs(resolve(rel,spec,'.cjs')),module,module.exports);
  return module.exports;
 }
 const es=new Map([...sources].filter(([rel])=>rel.endsWith('.js')).map(([rel,source])=>[rel,new vm.SourceTextModule(source,{context:ctx,identifier:rel,importModuleDynamically(){throw Error('Dynamic import forbidden');}})]));
 for(const m of es.values())if(m.status==='unlinked')await m.link((spec,from)=>es.get(resolve(from.identifier,spec,'.js')));
 for(const m of es.values())if(m.status==='linked')await m.evaluate({timeout:1000});
 const p='scripts/proposals/';
 const f=loadCjs(p+'mwd-parallel-financial-boundaries.manual.cjs');
 const a=loadCjs(p+'mwd-asset-example-projection.draft.cjs');
 ctx.reviewStable=f.reviewStableReserve;ctx.reviewVariable=f.reviewVariableSupply;ctx.reviewRemittance=f.reviewRemittanceQuote;
 ctx.redemption=loadCjs(p+'mwd-stable-redemption-transition.manual.cjs').reviewRedemptionTransition;
 ctx.allocate=loadCjs(p+'mwd-variable-allocation-transition.manual.cjs').reviewAllocation;
 ctx.stableExample=a.projectStableAssetExample;ctx.variableExample=a.projectVariableAssetExample;
 ctx.plan=es.get('intelligence/goalPlan.js').namespace.previewGoalPlan;
 ctx.savings=es.get('intelligence/scenario.js').namespace.simulateSavings;
 ctx.budget=es.get('intelligence/budget.js').namespace.previewBudget;
 const labels=new vm.Script(`
  const mode='SYNTHETIC';
  const stable=()=>({mode,outstandingUsdMinor:'100000',eligibleReserveUsdMinor:'120000',pendingRedemptionUsdMinor:'10000'});
  const variable=()=>({mode,maxUnits:'10000',issuedUnits:'7000',reservedUnits:'2500'});
  const budgetInput=()=>({currency:'USD',incomeCents:100000,essentialCents:50000,debtCents:10000,reserveCents:15000});
  const goal=()=>({currency:'USD',targetCents:120000,savedCents:20000,months:5,budget:budgetInput()});
  const ok=v=>{if(!v)throw Error('Assertion failed');};
  const rejected=fn=>{let failed=false;try{fn();}catch{failed=true;}ok(failed);};
  const labels=[];const check=(name,fn)=>{fn();labels.push(name);};
  check('stable request preserves liabilities and reserve',()=>{const v=stableExample('request');ok(v.after.outstandingUsdMinor===v.before.outstandingUsdMinor&&v.after.eligibleReserveUsdMinor===v.before.eligibleReserveUsdMinor&&v.after.pendingRedemptionUsdMinor==='1000'&&v.executed===false);});
  check('stable simulated shortfall blocks settlement',()=>{const v=stableExample('shortfall');ok(v.blockedByModel===true&&v.after.outstandingUsdMinor===v.before.outstandingUsdMinor&&v.paymentAuthorized===false);});
  check('stable amount rejects trailing line break',()=>rejected(()=>redemption({mode,before:stable(),action:'REQUEST',amountUsdMinor:'1000\\n'})));
  check('stable reserve rejects noncanonical numeric record',()=>rejected(()=>reviewStable({...stable(),eligibleReserveUsdMinor:'120000\\n'})));
  check('stable rejects hidden required transition field',()=>{const v={mode,before:stable(),action:'REQUEST',amountUsdMinor:'1000'};Object.defineProperty(v,'action',{enumerable:false});rejected(()=>redemption(v));});
  check('stable rejects nested getter without reading it',()=>{let n=0;const before=stable();Object.defineProperty(before,'eligibleReserveUsdMinor',{enumerable:true,get(){n++;return '120000';}});rejected(()=>redemption({mode,before,action:'REQUEST',amountUsdMinor:'1000'}));ok(n===0);});
  check('variable reaches ceiling without authorizing issuance',()=>{const v=variableExample('ceiling');ok(v.after.reservedUnits==='3000'&&v.after.unallocatedUnits==='0'&&v.issuanceAuthorized===false);});
  check('variable rejects allocation beyond ceiling',()=>{const v=variableExample('overlimit');ok(v.blockedByModel===true&&v.after.reservedUnits===v.before.reservedUnits&&v.transferAuthorized===false);});
  check('variable rejects amount with trailing line break',()=>rejected(()=>allocate({mode,before:variable(),action:'RESERVE',units:'1\\n'})));
  check('variable rejects hidden required action',()=>{const v={mode,before:variable(),action:'RESERVE',units:'1'};Object.defineProperty(v,'action',{enumerable:false});rejected(()=>allocate(v));});
  check('variable review rejects padded supplies',()=>rejected(()=>reviewVariable({...variable(),reservedUnits:'02500'})));
  check('remittance canonical amount guard rejects terminal line break',()=>rejected(()=>reviewRemittance({mode,sourceCountry:'US',destinationCountry:'HN',sourceCurrency:'USD',destinationCurrency:'HNL',principalMinor:'10000\\n',feeMinor:'200',totalMinor:'10200',destinationMinor:'250000',expiresAtMs:61000},1000)));
  check('Intelligence normal goal plan is demonstrably non-executable',()=>{const v=plan(goal());ok(v.cashFlow.availableCents===25000&&v.savings.monthlyCents===20000&&v.feasibleUnderAssumptions===true&&v.executable===false);});
  check('Intelligence computes exact ceiling near safe integer limit',()=>{const v=savings({targetCents:9007199254740991,savedCents:0,months:2});ok(v.monthlyCents===4503599627370496&&v.executable===false);});
  check('Intelligence rejects hidden required goal currency',()=>{const v=goal();Object.defineProperty(v,'currency',{enumerable:false});rejected(()=>plan(v));});
  check('Intelligence rejects nested budget getter without invoking it',()=>{let n=0;const v=goal();Object.defineProperty(v.budget,'incomeCents',{enumerable:true,get(){n++;return 100000;}});rejected(()=>plan(v));ok(n===0);});
  check('Intelligence blocks implicit currency conversion',()=>rejected(()=>plan({...goal(),currency:'HNL'})));
  check('Intelligence rejects budget sum overflow',()=>rejected(()=>budget({...budgetInput(),essentialCents:9007199254740991,debtCents:1})));
  labels;
 `,{filename:'mwd-assets-intelligence-cases.vm.cjs'}).runInContext(ctx,{timeout:2000});
 assert.equal(labels.length,18);assert.equal(new Set(labels).size,18);
 labels.forEach((label,i)=>console.log('PASS '+(i+1)+': '+label));
 console.log('MWD_ASSETS_INTELLIGENCE_OK: 18/18 synthetic checks; no real funds');
}
if(require.main===module)main().catch(error=>{console.error('MWD_ASSETS_INTELLIGENCE_NOT_ACCEPTED:',error.message);process.exitCode=1;});
