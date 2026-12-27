'use strict';
// DRAFT: no test is authorized by this file, and nothing executes on require.
// Run only in a separately approved disposable offline environment, with the
// exact source pins and owner approval marker. Requires Node 22 and VM modules.
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'../..');
const AUTH='MWD_INPUT_BOUNDARY_REGRESSION_AUTHORIZED';
const MARKER='docs/authorizations/mwd-input-boundary-regression-20261227.txt';
const PINS=Object.freeze({
  "pay/recipientInput.js": "11dfa353b9f3256d560c5304321836ce138e993b",
  "pay/transferIntent.js": "35f99ffff038ec7bc0348aa24af19c58d2290b7a",
  "nexus/request.js": "ce6180143be2a6928b6b94f6ebfbf667801802d1",
  "remittances/transferDraft.js": "ba8b0c45b84f044f8a0ee5633d7650f26c7a5f3c",
  "remittances/recipientDraft.js": "528cc25fe1e7332db50174ebca0423ce2128efec",
  "remittances/quoteReview.js": "9e15fb081cc34a969707b611dea83be01e4ab85b",
  "remittances/quotePreview.js": "042a36282bfd09ed497aca1d196e404f33927467",
  "scripts/proposals/mwd-interactive-pillar-examples.draft.js": "8f54dac6186701058f4ff2b16964397c8a227907",
  "nexus/commitment.js": "aabaa8f6846c0784afe79bc85747c9c19314217d",
  "nexus/allocation.js": "9bfdbc9ba634f07b351932796843733e7b9a7388",
  "nexus/consentPreview.js": "3989e4a93f9c5f690bb28f5dc6f3ac2327a6375f",
  "intelligence/goalPlan.js": "9413811a9719a82e2206f7f9fa370ae2ef4cf6d8",
  "intelligence/scenario.js": "3b6baa27cc03580ab8b86bd6043814006374b608",
  "intelligence/budget.js": "59bb65953bf2bbd49d22ce13c8c3b329ed791df3"
});
const EXPECTED=46;
function demand(value,message){if(!value)throw Error(message);}
function readPinned(rel,expected){
  const file=path.resolve(ROOT,rel);
  demand(file.startsWith(ROOT+path.sep)&&fs.lstatSync(file).isFile()&&fs.realpathSync(file)===file,'Unexpected path: '+rel);
  const bytes=fs.readFileSync(file);
  const prefix=Buffer.from('blob '+bytes.length+'\0','ascii');
  const actual=crypto.createHash('sha1').update(prefix).update(bytes).digest('hex');
  demand(actual===expected,'Changed input blob: '+rel);
  return bytes.toString('utf8');
}
function authorize(args){
  demand(args.length===1&&args[0]===AUTH,'Separate owner authorization required');
  demand(process.env.GITHUB_ACTIONS==='true'&&process.env.RUNNER_ENVIRONMENT==='github-hosted','Disposable hosted runner required');
  demand(typeof process.getuid==='function'&&process.getuid()!==0,'Non-root process required');
  const file=path.join(ROOT,MARKER);
  demand(fs.lstatSync(file).isFile()&&fs.realpathSync(file)===file,'Exact approval marker required');
  const expected=[AUTH,'0f539edb468ddc7259b9f49885d61f381454f630',String(EXPECTED)].join('\n')+'\n';
  demand(fs.readFileSync(file,'utf8')===expected,'Wrong approval marker');
  demand(typeof vm.SourceTextModule==='function','VM modules required; no alternative loader');
}
async function importPinned(){
  // No process, require, fetch, timers, or network adapter in this context.
  // Resolve only the exact listed relative ESM source files, not node packages.
  const context=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});
  const cache=new Map();
  const modules=Object.entries(PINS).map(([rel,pin])=>{
    const mod=new vm.SourceTextModule(readPinned(rel,pin),{
      context,identifier:rel,
      importModuleDynamically(){throw Error('Dynamic imports forbidden');}
    });
    cache.set(rel,mod);
    return mod;
  });
  const linker=(specifier,referrer)=>{
    demand(specifier.startsWith('./')||specifier.startsWith('../'),'External import forbidden');
    let rel=path.posix.normalize(path.posix.join(path.posix.dirname(referrer.identifier),specifier));
    if(!path.posix.extname(rel))rel+='.js';
    demand(cache.has(rel),'Unpinned import: '+rel);
    return cache.get(rel);
  };
  for(const mod of modules)if(mod.status==='unlinked')await mod.link(linker);
  for(const mod of modules)if(mod.status==='linked')await mod.evaluate({timeout:1000});
  return name=>{
    const mod=cache.get(name);
    demand(mod&&mod.status==='evaluated','Source was not evaluated: '+name);
    return mod.namespace;
  };
}
async function main(args){
  authorize(args);
  const module=await importPinned();
  const {normalizeRecipient}=module('pay/recipientInput.js');
  const {buildTransferIntent}=module('pay/transferIntent.js');
  const {buildSupportRequest}=module('nexus/request.js');
  const {buildRemittanceDraft}=module('remittances/transferDraft.js');
  const fixtures=module('scripts/proposals/mwd-interactive-pillar-examples.draft.js');
  const id='10000000-0000-4000-8000-000000000011';
  const pay=(requestId=id,amount='25.00')=>buildTransferIntent({kind:'email',recipient:'demo@example.invalid',amount,requestId});
  const remit=(requestId=id)=>buildRemittanceDraft({requestId,recipient:{recipientCode:'demo_hn_local',country:'HN',deliveryMethod:'CASH_PICKUP'},quoteInput:{principalCents:10000,feeCents:200,rateNumerator:25,rateDenominator:1}});
  const nexus=(requestId=id)=>buildSupportRequest({requestId,amountCents:7500,currency:'USD',nowMs:0,expiresAtMs:86400000});
  const cases=[];
  const add=(name,fn)=>cases.push([name,fn]);
  for(const [name,kind,raw,expected] of [
    ['email fixed fixture','email','demo@example.invalid','demo@example.invalid'],
    ['domain canonicalization','email','demo+tag@EXAMPLE.INVALID','demo+tag@example.invalid'],
    ['local part preserved','email','Demo.User@example.invalid','Demo.User@example.invalid'],
    ['phone fixed fixture','phone','+1 (202) 555-0147','+12025550147']
  ])add(name,()=>assert.equal(normalizeRecipient(kind,raw),expected));
  for(const [name,raw] of [
    ['leading dot','.demo@example.invalid'],['double dot','demo..x@example.invalid'],
    ['trailing dot','demo.@example.invalid'],['leading hyphen domain','demo@-example.invalid'],
    ['trailing hyphen domain','demo@example-.invalid'],['empty domain label','demo@example..invalid'],
    ['numeric top-level domain','demo@example.123'],['embedded null','de\u0000mo@example.invalid'],
    ['trailing newline','demo@example.invalid\n'],['bidi control','de\u202emo@example.invalid'],
    ['zero-width character','de\u200bmo@example.invalid'],['non-ASCII example','démо@example.invalid']
  ])add('alias rejection: '+name,()=>assert.equal(normalizeRecipient('email',raw),null));
  for(const [name,amount,expected] of [
    ['exact decimal','25.00',2500],['ASCII spaces',' 25.00 ',2500],
    ['zero','0',null],['newline','25.00\n',null],
    ['embedded null','25\u0000.00',null],['third decimal','25.001',null]
  ])add('amount: '+name,()=>{const v=pay(id,amount);if(expected===null)assert.equal(v,null);else assert.equal(v.amountCents,expected);});
  add('valid Pay UUID',()=>{const r=pay();assert.equal(r.requestId,id);assert.equal(r.mode,'DEMO');assert.ok(Object.isFrozen(r));});
  add('valid remittance UUID',()=>{const r=remit();assert.equal(r.requestId,id);assert.equal(r.executable,false);assert.equal(r.requiresServerVerification,true);assert.equal(r.review.quote.totalCents,10200);});
  add('valid Nexus UUID',()=>{const r=nexus();assert.equal(r.requestId,id);assert.equal(r.executable,false);assert.equal(r.status,'DRAFT');assert.equal(r.amountCents,7500);});
  for(const [name,value] of [
    ['trailing newline',id+'\n'],['trailing space',id+' '],['extra character',id+'0'],
    ['wrong UUID version',id.replace('-4000-','-5000-')]
  ]){
    add('Pay UUID rejection: '+name,()=>assert.equal(pay(value),null));
    add('remittance UUID rejection: '+name,()=>assert.throws(()=>remit(value),/Invalid request ID/));
    add('Nexus UUID rejection: '+name,()=>assert.throws(()=>nexus(value),/Invalid support request/));
  }
  for(const [example,amount] of [['email',2500],['phone',4000],['invalid',null]])
    add('Pay existing fixture: '+example,()=>{const v=fixtures.buildPayExample(example);assert.equal(v.amountCents,amount);assert.equal(v.executable,false);assert.equal(v.realMoney,false);assert.equal(v.submitted,false);});
  for(const [example,proposed,uncovered] of [['partial',6500,1000],['covered',7500,0],['uncovered',0,7500]])
    add('Nexus existing fixture: '+example,()=>{const v=fixtures.buildNexusExample(example);assert.equal(v.proposedCents,proposed);assert.equal(v.uncoveredCents,uncovered);assert.equal(v.executable,false);assert.equal(v.fundsReserved,false);});
  for(const [example,gap,shortfall] of [['standard',0,0],['gap',15000,0],['shortfall',20000,15000]])
    add('Intelligence existing fixture: '+example,()=>{const v=fixtures.buildIntelligenceExample(example);assert.equal(v.monthlyGapCents,gap);assert.equal(v.budgetShortfallCents,shortfall);assert.equal(v.executable,false);assert.equal(v.realMoney,false);});
  demand(cases.length===EXPECTED&&new Set(cases.map(([name])=>name)).size===EXPECTED,'Invalid case ledger');
  let passed=0;
  for(const [name,fn] of cases){fn();passed++;console.log('PASS '+String(passed).padStart(2,'0')+': '+name);}
  demand(passed===EXPECTED,'Incomplete input regression');
  console.log('MWD_INPUT_BOUNDARY_REGRESSION_OK: '+passed+'/'+EXPECTED+' synthetic checks');
}
if(require.main===module)main(process.argv.slice(2)).catch(error=>{console.error('MWD_INPUT_BOUNDARY_REGRESSION_NOT_ACCEPTED:',error.message);process.exitCode=1;});
