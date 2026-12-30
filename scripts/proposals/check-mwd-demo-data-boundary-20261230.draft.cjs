'use strict';
// Inactive regression proposal. No execution on import; separate owner approval
// of this exact revision and isolated environment is required before invocation.
// Run only in a disposable network-isolated environment with Node VM modules.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const AUTH='MWD_DEMO_DATA_BOUNDARY_16_AUTHORIZED';
const PINS=Object.freeze({
  "demo-data-boundary.js": "33da263b5ef9154675bf3ca6f9ebbede3b31c717",
  "nexus/allocation.js": "08383be0359006ab53b2c5ebdde3c94013f62787",
  "nexus/commitment.js": "ae3c2ae903fab3f35dfb3aa0f8c062a6b4f5420e",
  "nexus/consentPreview.js": "30e4d21f6352c1d29443c684f8fbe4e610cc9c40",
  "nexus/request.js": "6d6a34172ddce7be65019ba952195bde075c22d1",
  "pay/recipientInput.js": "11dfa353b9f3256d560c5304321836ce138e993b",
  "pay/transferIntent.js": "b7e20cfd3865c89ec0cf6626524e70d1c1b795ba",
  "remittances/quoteConfirmation.js": "2d63f0e77e9c046f2ef21565ed4329448b685817",
  "remittances/quotePreview.js": "de227b756bcfeca7c5e7d6cbc1839c32950b4105",
  "remittances/quoteReview.js": "9e15fb081cc34a969707b611dea83be01e4ab85b",
  "remittances/quoteReviewSession.draft.js": "59cb820851dc2c149f27135c1003d55a86733b1e",
  "remittances/recipientDraft.js": "ec493deeb9d522800144de275beaf9cfaca2a8e2",
  "remittances/transferAcknowledgment.js": "c2ca341280911b368cb4de8f016cabfbd693dd24",
  "remittances/transferDraft.js": "32916d0796dac55cb9faee6d0d95fd0b30eb4f1b"
});
function demand(ok,message){if(!ok)throw Error(message);}
function readPinned(rel,expected){
 const file=path.resolve(root,rel);
 demand(file.startsWith(root+path.sep)&&fs.lstatSync(file).isFile()&&fs.realpathSync(file)===file,'Unreviewed source path');
 const bytes=fs.readFileSync(file);
 const digest=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 demand(digest===expected,'Source revision mismatch: '+rel);
 return bytes.toString('utf8');
}
async function main(){
 demand(process.argv.length===3&&process.argv[2]===AUTH,'Separate owner approval required');
 demand(typeof vm.SourceTextModule==='function','VM modules required');
 const ctx=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});
 const modules=new Map(Object.entries(PINS).map(([rel,sha])=>[rel,new vm.SourceTextModule(readPinned(rel,sha),
   {context:ctx,identifier:rel,importModuleDynamically(){throw Error('Dynamic import forbidden');}})]));
 const linker=(specifier,referrer)=>{
   demand(specifier.startsWith('./')||specifier.startsWith('../'),'External import forbidden');
   let rel=path.posix.normalize(path.posix.join(path.posix.dirname(referrer.identifier),specifier));
   if(!path.posix.extname(rel))rel+='.js';
   demand(modules.has(rel),'Unpinned import');return modules.get(rel);
 };
 for(const mod of modules.values())if(mod.status==='unlinked')await mod.link(linker);
 for(const mod of modules.values())if(mod.status==='linked')await mod.evaluate({timeout:1000});
 const exportsFor={
   draft:['remittances/transferDraft.js','buildRemittanceDraft'],
   ack:['remittances/transferAcknowledgment.js','previewTransferAcknowledgment'],
   isCurrent:['remittances/transferAcknowledgment.js','isCurrentTransferAcknowledgment'],
   session:['remittances/quoteReviewSession.draft.js','createLocalRemittanceReviewSession'],
   pay:['pay/transferIntent.js','buildTransferIntent'],
   commitment:['nexus/commitment.js','buildCommitment'],
   request:['nexus/request.js','buildSupportRequest'],
   allocation:['nexus/allocation.js','previewAllocation'],
   consent:['nexus/consentPreview.js','previewConsent']
 };
 for(const [name,[rel,key]] of Object.entries(exportsFor))ctx[name]=modules.get(rel).namespace[key];
 const cases=new vm.Script(`
  const id='10000000-0000-4000-8000-000000000010';
  const makeRemit=()=>({requestId:id,recipient:{recipientCode:'demo_hn_local',country:'HN',deliveryMethod:'CASH_PICKUP'},quoteInput:{principalCents:10000,feeCents:200,rateNumerator:25,rateDenominator:1}});
  const makePay=()=>({kind:'email',recipient:'demo@example.invalid',amount:'25.00',requestId:id});
  const makeCommitment=()=>commitment({memberId:'synthetic-member-1',currency:'USD',limitCents:4000,consent:true});
  const makeRequest=()=>request({requestId:id,currency:'USD',amountCents:7500,nowMs:0,expiresAtMs:86400000});
  const ok=(v)=>{if(!v)throw Error('Assertion failed');};
  const rejects=(fn)=>{let rejected=false;try{fn();}catch{rejected=true;}ok(rejected);};
  const hidden=(obj,k)=>Object.defineProperty(obj,k,{enumerable:false});
  const labels=[];
  const check=(name,fn)=>{fn();labels.push(name);};
  check('remittance review consumes only fictional acknowledgement',()=>{const s=session();s.open(makeRemit(),0);s.acknowledge(1,true);const v=s.consumeLocalReview(2);ok(v.totalCents===10200&&v.recipientCentavos===250000&&v.realConsent===false&&v.executable===false);});
  check('remittance rejects trailing line break in recipient code',()=>{const v=makeRemit();v.recipient.recipientCode+='\\n';rejects(()=>draft(v));});
  check('remittance rejects an amount getter without invoking it',()=>{let reads=0;const v=makeRemit();Object.defineProperty(v.quoteInput,'principalCents',{enumerable:true,get(){reads++;return 10000;}});rejects(()=>draft(v));ok(reads===0);});
  check('remittance rejects hidden recipient field',()=>{const v=makeRemit();hidden(v.recipient,'country');rejects(()=>draft(v));});
  check('remittance rejects hidden unexpected field',()=>{const v=makeRemit();Object.defineProperty(v,'authorized',{value:true});rejects(()=>draft(v));});
  check('acknowledgement rejects hidden required field',()=>{const input=makeRemit();const a={...ack({input,nowMs:0,accepted:true})};hidden(a,'feeCents');ok(isCurrent({input,acknowledgment:a,nowMs:1})===false);});
  check('acknowledgement expires at exact boundary',()=>{const input=makeRemit();const a=ack({input,nowMs:0,accepted:true});ok(isCurrent({input,acknowledgment:a,nowMs:60000})===false);});
  check('malformed acknowledgement envelope fails closed',()=>{ok(isCurrent(null)===false);});
  check('Pay preserves normal fictional transfer intent',()=>{const v=pay(Object.freeze(makePay()));ok(v.amountCents===2500&&v.executable===false&&v.realMoney===false&&v.submitted===false);});
  check('Pay rejects getter without invoking it',()=>{let reads=0;const v=makePay();Object.defineProperty(v,'amount',{enumerable:true,get(){reads++;return '25.00';}});ok(pay(v)===null&&reads===0);});
  check('Pay rejects hidden extra authorization',()=>{const v=makePay();Object.defineProperty(v,'authorized',{value:true});ok(pay(v)===null);});
  check('Nexus normal allocation remains non-executable',()=>{const v=allocation({amountCents:7500,currency:'USD',commitments:[makeCommitment()]});ok(v.proposals[0].cents===4000&&v.uncoveredCents===3500&&v.fundsReserved===false&&v.executable===false);});
  check('Nexus rejects hidden required request field',()=>{const v={requestId:id,currency:'USD',amountCents:7500,nowMs:0,expiresAtMs:86400000};hidden(v,'amountCents');rejects(()=>request(v));});
  check('Nexus rejects getter in commitment without invoking it',()=>{let reads=0;const v={...makeCommitment()};Object.defineProperty(v,'limitCents',{enumerable:true,get(){reads++;return 4000;}});rejects(()=>allocation({amountCents:7500,currency:'USD',commitments:[v]}));ok(reads===0);});
  check('Nexus rejects getter in commitments array without invoking it',()=>{let reads=0;const v=[makeCommitment()];Object.defineProperty(v,'0',{enumerable:true,get(){reads++;return makeCommitment();}});rejects(()=>allocation({amountCents:7500,currency:'USD',commitments:v}));ok(reads===0);});
  check('Nexus rejects hidden required consent field',()=>{const v={request:makeRequest(),memberId:'synthetic-member-1',amountCents:1000,commitment:makeCommitment(),nowMs:0,accepted:true};hidden(v,'accepted');rejects(()=>consent(v));});
  labels;
 `,{filename:'mwd-synthetic-cases.vm.cjs'});
 const labels=cases.runInContext(ctx,{timeout:2000});
 demand(labels.length===16&&new Set(labels).size===16,'Unexpected case ledger');
 labels.forEach((name,i)=>console.log('PASS '+(i+1)+': '+name));
 console.log('MWD_DEMO_DATA_BOUNDARY_OK: 16/16 synthetic cases; no real money');
}
if(require.main===module)main().catch(error=>{console.error('MWD_DEMO_DATA_BOUNDARY_NOT_ACCEPTED: '+error.message);process.exitCode=1;});
