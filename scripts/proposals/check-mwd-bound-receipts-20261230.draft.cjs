'use strict';
// Inactive proposal. Owner approval and verified disposable network/filesystem
// isolation required before invocation. No test executes on import.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'../..'),AUTH='MWD_BOUND_RECEIPTS_14_AUTHORIZED';
const PINS=Object.freeze({
  "scripts/proposals/mwd-parallel-financial-boundaries.manual.cjs": "97cab40c0b85e3f62ca5807132eed60f5f60a762",
  "scripts/proposals/mwd-remittance-fixture-snapshot.manual.cjs": "8ae8e9eb147de4d08fb9c711ea94fa5829bef0db",
  "scripts/proposals/mwd-remittance-fx-arithmetic.manual.cjs": "9ba2a739cb998e8fb8c29760aa78e9892f45b54d",
  "scripts/proposals/mwd-remittance-order-lifecycle.manual.cjs": "f1ec40c6347eb18eee674945a703cf4b353184ac",
  "scripts/proposals/mwd-remittance-receipt-session.manual.cjs": "a5603443ca68d75caf1612bf47bdd3f7a8b7038a",
  "scripts/proposals/mwd-remittance-tracking-view.manual.cjs": "0337dfd1c6f17705cd0910c649fbeeed840aad92",
  "scripts/proposals/mwd-tracking-decimal-quote.manual.cjs": "4d01358c4c6353315ea1e9a1cbdb0734b8f31e07"
});
function readPinned(rel,expected){
 const file=path.resolve(ROOT,rel);
 assert.ok(file.startsWith(ROOT+path.sep)&&fs.lstatSync(file).isFile()&&fs.realpathSync(file)===file);
 const bytes=fs.readFileSync(file);
 assert.equal(crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),expected);
 return bytes.toString('utf8');
}
function main(){
 assert.equal(process.argv.length,3);assert.equal(process.argv[2],AUTH);
 const ctx=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});
 const sources=new Map(Object.entries(PINS).map(([rel,sha])=>[rel,readPinned(rel,sha)])),cache=new Map();
 function load(rel){
  assert.ok(sources.has(rel));
  if(cache.has(rel))return cache.get(rel).exports;
  const module={exports:{}};cache.set(rel,module);
  vm.compileFunction(sources.get(rel),['require','module','exports'],{parsingContext:ctx,filename:rel})
   (spec=>{assert.ok(spec.startsWith('./')||spec.startsWith('../'));return load(path.posix.normalize(path.posix.join(path.posix.dirname(rel),spec)));},module,module.exports);
  return module.exports;
 }
 const p='scripts/proposals/';
 const r=load(p+'mwd-remittance-receipt-session.manual.cjs');
 ctx.empty=r.emptyReceiptSession;ctx.save=r.saveOrderSessionReceipt;ctx.legacy=r.saveSessionReceipt;ctx.remove=r.removeSessionReceipt;ctx.max=r.MAX_RECEIPTS;
 ctx.quote=load(p+'mwd-tracking-decimal-quote.manual.cjs').buildTrackingQuote;
 ctx.tracking=load(p+'mwd-remittance-tracking-view.manual.cjs').buildRemittanceTracking;
 const labels=new vm.Script(`
  const labels=[],ok=v=>{if(!v)throw Error('Assertion failed');};
  const rejects=fn=>{let v=false;try{fn();}catch{v=true;}ok(v);};
  const check=(name,fn)=>{fn();labels.push(name);};
  const create=(n=1,states=['CONFIRMED'],amount='12.34')=>{
   const orderId='demo-order000000000000'+n,q=quote(amount,1000);
   return {mode:'SYNTHETIC',orderId,beneficiaryRef:'demo-beneficiary000000000',createdAtMs:1000,quote:q,
    events:states.map((to,i)=>({mode:'SYNTHETIC',eventId:'demo-event00000000000'+n+'x'+i,orderId,to,atMs:to==='EXPIRED'?q.expiresAtMs:2000+i}))};
  };
  const store=(session,order,locale='es')=>save(session,order,tracking(order,locale),locale);
  const first=create();
  check('new receipt binds exact quote and frozen order history',()=>{const s=store(empty(),first),r=s.records[0];ok(s.outcome==='SAVED'&&r.totalMinor==='1434'&&r.destinationMinor==='30850'&&r.orderSnapshot.events.length===1&&r.settlementAuthorized===false&&Object.isFrozen(r.orderSnapshot.events[0]));});
  check('same receipt is idempotent across languages',()=>{const a=store(empty(),first),b=store(a,first,'en');ok(b.outcome==='UNCHANGED'&&b.records.length===1);});
  check('valid append updates existing receipt',()=>{const a=store(empty(),first),b=store(a,create(1,['CONFIRMED','SIMULATED_PAID']));ok(b.outcome==='UPDATED'&&b.records[0].orderSnapshot.events.length===2&&b.records[0].status==='SIMULATED_PAID');});
  check('older view cannot overwrite later receipt',()=>{const a=store(empty(),create(1,['CONFIRMED','SIMULATED_PAID'])),b=store(a,first);ok(b.outcome==='REJECTED'&&b.records[0].status==='SIMULATED_PAID');});
  check('valid but rewritten earlier event ID cannot extend history',()=>{const a=store(empty(),first),o=create(1,['CONFIRMED','SIMULATED_PAID']);o.events[0].eventId='demo-rewritten000000000000';const b=store(a,o);ok(b.outcome==='REJECTED'&&b.records[0].orderSnapshot.events[0].eventId===first.events[0].eventId);});
  check('replayed event is not counted twice',()=>{const o=create();o.events.push({...o.events[0]});const a=store(empty(),o);ok(a.outcome==='SAVED'&&a.records[0].uniqueEvents===1&&a.records[0].orderSnapshot.events.length===1);});
  check('mismatching displayed amount is rejected',()=>{const v={...tracking(first),totalMinor:'1435'};ok(save(empty(),first,v,'es').outcome==='REJECTED');});
  check('displayed getter is rejected without invocation',()=>{let reads=0;const v={...tracking(first)};Object.defineProperty(v,'totalMinor',{enumerable:true,get(){reads++;return '1434';}});ok(save(empty(),first,v,'es').outcome==='REJECTED'&&reads===0);});
  check('unconfirmed quoted order is not a receipt',()=>{const o=create(1,[]);ok(store(empty(),o).outcome==='REJECTED');});
  check('terminal cancellation cannot be replaced by delivery',()=>{const a=store(empty(),create(1,['CONFIRMED','CANCELLED'])),b=store(a,create(1,['CONFIRMED','SIMULATED_PAID']));ok(b.outcome==='REJECTED'&&b.records[0].status==='CANCELLED');});
  check('view-only receipt cannot replace a bound receipt',()=>{const a=store(empty(),first),b=legacy(a,tracking(first));ok(b.outcome==='REJECTED'&&b.records[0].orderSnapshot.events.length===1);});
  check('capacity neither evicts nor blocks legitimate existing update',()=>{let a=empty();for(let i=1;i<=max;i++)a=store(a,create(i));const full=store(a,create(max+1));ok(full.outcome==='FULL'&&full.records.length===max&&full.records.some(r=>r.orderId===first.orderId));const b=store(full,create(1,['CONFIRMED','SIMULATED_PAID']));ok(b.outcome==='UPDATED'&&b.records.length===max);});
  check('trailing line break in event identifier fails lifecycle',()=>{const o=create();o.events[0].eventId+='\\n';rejects(()=>tracking(o));});
  check('local receipt removal preserves other order',()=>{const a=store(store(empty(),first),create(2)),b=remove(a,first.orderId);ok(b.outcome==='REMOVED'&&b.records.length===1&&b.records[0].orderId===create(2).orderId);});
  labels;
 `,{filename:'mwd-bound-receipt-cases.vm.cjs'}).runInContext(ctx,{timeout:5000});
 assert.equal(labels.length,14);assert.equal(new Set(labels).size,14);
 labels.forEach((label,i)=>console.log('PASS '+(i+1)+': '+label));
 console.log('MWD_BOUND_RECEIPTS_OK: 14/14 synthetic cases; no real money');
}
if(require.main===module)try{main();}catch(error){console.error('MWD_BOUND_RECEIPTS_NOT_ACCEPTED:',error.message);process.exitCode=1;}
