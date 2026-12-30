'use strict';
// Inactive proposal. No automatic execution or workflow. Requires separate
// owner approval of this exact revision plus verified disposable isolation.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'../..');
const AUTH='MWD_TRACKING_REVIEW_BINDING_12_AUTHORIZED';
const PINS=Object.freeze({
  "demo-data-boundary.js": "33da263b5ef9154675bf3ca6f9ebbede3b31c717",
  "remittances/quoteConfirmation.js": "2d63f0e77e9c046f2ef21565ed4329448b685817",
  "remittances/quotePreview.js": "de227b756bcfeca7c5e7d6cbc1839c32950b4105",
  "remittances/quoteReview.js": "9e15fb081cc34a969707b611dea83be01e4ab85b",
  "remittances/quoteReviewSession.draft.js": "59cb820851dc2c149f27135c1003d55a86733b1e",
  "remittances/recipientDraft.js": "ec493deeb9d522800144de275beaf9cfaca2a8e2",
  "remittances/trackingReviewBinding.draft.js": "7507b6361021242fb09ac0269fd78bec43cca79a",
  "remittances/transferAcknowledgment.js": "c2ca341280911b368cb4de8f016cabfbd693dd24",
  "remittances/transferDraft.js": "32916d0796dac55cb9faee6d0d95fd0b30eb4f1b",
  "scripts/proposals/mwd-parallel-financial-boundaries.manual.cjs": "97cab40c0b85e3f62ca5807132eed60f5f60a762",
  "scripts/proposals/mwd-remittance-fixture-snapshot.manual.cjs": "8ae8e9eb147de4d08fb9c711ea94fa5829bef0db",
  "scripts/proposals/mwd-remittance-fx-arithmetic.manual.cjs": "9ba2a739cb998e8fb8c29760aa78e9892f45b54d",
  "scripts/proposals/mwd-remittance-order-lifecycle.manual.cjs": "f1ec40c6347eb18eee674945a703cf4b353184ac",
  "scripts/proposals/mwd-remittance-tracking-view.manual.cjs": "0337dfd1c6f17705cd0910c649fbeeed840aad92",
  "scripts/proposals/mwd-tracking-decimal-quote.manual.cjs": "4d01358c4c6353315ea1e9a1cbdb0734b8f31e07"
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
 const cjs=new Map(),es=new Map();
 function resolve(from,spec,extension){
  assert.ok(spec.startsWith('./')||spec.startsWith('../'));
  let rel=path.posix.normalize(path.posix.join(path.posix.dirname(from),spec));
  if(!path.posix.extname(rel))rel+=extension;
  assert.ok(sources.has(rel)&&rel.endsWith(extension));return rel;
 }
 function loadCjs(rel){
  if(cjs.has(rel))return cjs.get(rel).exports;
  const module={exports:{}};cjs.set(rel,module);
  vm.compileFunction(sources.get(rel),['require','module','exports'],{parsingContext:ctx,filename:rel})
   (spec=>loadCjs(resolve(rel,spec,'.cjs')),module,module.exports);
  return module.exports;
 }
 for(const [rel,source] of sources)if(rel.endsWith('.js'))es.set(rel,new vm.SourceTextModule(source,
   {context:ctx,identifier:rel,importModuleDynamically(){throw Error('Dynamic import forbidden');}}));
 for(const mod of es.values())if(mod.status==='unlinked')await mod.link((spec,from)=>es.get(resolve(from.identifier,spec,'.js')));
 for(const mod of es.values())if(mod.status==='linked')await mod.evaluate({timeout:1000});
 const scripts='scripts/proposals/';
 ctx.bundle=loadCjs(scripts+'mwd-tracking-decimal-quote.manual.cjs').buildTrackingQuoteBundle;
 ctx.oldQuote=loadCjs(scripts+'mwd-tracking-decimal-quote.manual.cjs').buildTrackingQuote;
 ctx.tracking=loadCjs(scripts+'mwd-remittance-tracking-view.manual.cjs').buildRemittanceTracking;
 ctx.fx=loadCjs(scripts+'mwd-remittance-fx-arithmetic.manual.cjs').reviewSyntheticFxQuote;
 ctx.bind=es.get('remittances/trackingReviewBinding.draft.js').namespace.bindTrackingReview;
 ctx.preview=es.get('remittances/quotePreview.js').namespace.previewRemittance;
 ctx.session=es.get('remittances/quoteReviewSession.draft.js').namespace.createLocalRemittanceReviewSession;
 const labels=new vm.Script(`
  const ok=v=>{if(!v)throw Error('Assertion failed');};
  const rejects=fn=>{let rejected=false;try{fn();}catch{rejected=true;}ok(rejected);};
  const labels=[];const check=(name,fn)=>{fn();labels.push(name);};
  const prepare=(amount='100.00',revision=0,locale='es')=>{
   const b=bundle(amount,1000),terms=b.reviewTerms;
   const view=tracking({mode:'SYNTHETIC',orderId:'demo-order000000000000'+revision,
    beneficiaryRef:'demo-beneficiary000000000',createdAtMs:1000,quote:b.quote,events:[]},locale);
   return {b,terms,tracking:view,revision};
  };
  const bound=(f)=>bind({terms:f.terms,tracking:f.tracking,revision:f.revision});
  check('tracking contract remains compatible and exposes same quote terms',()=>{const {b,terms}=prepare();ok(JSON.stringify(oldQuote('100.00',1000))===JSON.stringify(b.quote)&&terms.totalMinor==='10200'&&terms.destinationMinor==='250000'&&terms.executable===false);});
  check('fractional USD input produces a matching exact review',()=>{const f=prepare('12.34');const b=bound(f);ok(b.quote.principalCents===1234&&b.quote.totalCents===1434&&b.quote.recipientCentavos===30850&&b.executable===false);});
  check('separate fictional orders get different requests and contexts',()=>{const a=bound(prepare('100.00',0)),b=bound(prepare('100.00',1));ok(a.input.requestId!==b.input.requestId&&a.contextKey!==b.contextKey);});
  check('locale alone preserves local review identity',()=>{const a=bound(prepare('100.00',4,'es')),b=bound(prepare('100.00',4,'en'));ok(a.contextKey===b.contextKey&&a.input.requestId===b.input.requestId);});
  check('disagreement in fee or displayed total blocks review',()=>{const f=prepare();rejects(()=>bound({...f,terms:{...f.terms,feeMinor:'201'}}));rejects(()=>bound({...f,tracking:{...f.tracking,totalMinor:'1'}}));});
  check('wrong exchange rate cannot produce accepted mismatched payout',()=>{const f=prepare();rejects(()=>bound({...f,terms:{...f.terms,rateNumerator:'24'}}));});
  check('advanced order cannot start review',()=>{const f=prepare();rejects(()=>bound({...f,tracking:{...f.tracking,status:'CONFIRMED',uniqueEvents:1}}));});
  check('order revision must match reference',()=>{const f=prepare();rejects(()=>bound({...f,revision:1}));});
  check('half cent rounds up in both arithmetic paths',()=>{const q=fx({mode:'SYNTHETIC',principalMinor:'101',feeMinor:'0',rateNumerator:'1',rateDenominator:'2',expiresAtMs:60000},0);const r=preview({principalCents:101,feeCents:0,rateNumerator:1,rateDenominator:2});ok(q.destinationMinor==='51'&&r.recipientCentavos===51);});
  check('non-tie rounding agrees in both arithmetic paths',()=>{for(const [p,expected] of [[100,33],[101,34]]){const q=fx({mode:'SYNTHETIC',principalMinor:String(p),feeMinor:'0',rateNumerator:'1',rateDenominator:'3',expiresAtMs:60000},0);const r=preview({principalCents:p,feeCents:0,rateNumerator:1,rateDenominator:3});ok(q.destinationMinor===String(expected)&&r.recipientCentavos===expected);}});
  check('an invalid rate string with trailing line break is rejected',()=>rejects(()=>fx({mode:'SYNTHETIC',principalMinor:'100',feeMinor:'0',rateNumerator:'1\\n',rateDenominator:'2',expiresAtMs:60000},0)));
  check('bound quote review is one-use and non-executable',()=>{const b=bound(prepare('100.00',5)),s=session();const open=s.open(b.input,0);ok(open.requestId===b.input.requestId);s.acknowledge(1,true);const r=s.consumeLocalReview(2);ok(r.requestId===b.input.requestId&&r.totalCents===b.quote.totalCents&&r.executable===false&&r.realConsent===false&&s.snapshot(3).state==='CONSUMED');rejects(()=>s.consumeLocalReview(4));});
  labels;
 `,{filename:'mwd-tracking-review-cases.vm.cjs'}).runInContext(ctx,{timeout:2000});
 assert.equal(labels.length,12);assert.equal(new Set(labels).size,12);
 labels.forEach((label,i)=>console.log('PASS '+(i+1)+': '+label));
 console.log('MWD_TRACKING_REVIEW_BINDING_OK: 12/12 synthetic cases; no real money');
}
if(require.main===module)main().catch(error=>{console.error('MWD_TRACKING_REVIEW_BINDING_NOT_ACCEPTED:',error.message);process.exitCode=1;});
