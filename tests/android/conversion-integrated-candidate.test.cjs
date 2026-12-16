'use strict';
// Integrated candidate source regression; synthetic only, no external services.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../../App.js'),'utf8');
const helpers=source.slice(source.indexOf('const SWAP_UUID='),source.indexOf('function uniqueRequestId() {'));
const handlers=source.slice(source.indexOf('  async function requestSwapQuote('),source.indexOf('  async function recoverPendingPickup('));
assert.ok(helpers.includes('function classifyRecovery')&&handlers.includes('async function confirmSwap'));
const A='f1a00000-0000-4000-8000-000000000001';
const B='f1a00000-0000-4000-8000-000000000002';
const Q='20000000-0000-4000-8000-000000000001';
const C='50000000-0000-4000-8000-000000000001';
const KEY='mwd:pending-swap:'+A;
const quote={quoteId:Q,status:'quoted',provider:'synthetic_sandbox',fromAsset:'COIN',
 toAsset:'STABLE',amountInMicro:1000000,grossOutMicro:2000000,feeOutMicro:100000,
 amountOutMicro:1900000,stablePerCoin:2,expiresAt:'2026-01-01T00:00:00Z',
 realPaymentsEnabled:false,priceIsReal:false};
const stored=JSON.stringify({userId:A,quote});
const response=status=>({mode:'sandbox_only',realPaymentsEnabled:false,status,quoteId:Q,
 fromAsset:quote.fromAsset,toAsset:quote.toAsset,amountInMicro:quote.amountInMicro,
 amountOutMicro:quote.amountOutMicro,feeOutMicro:quote.feeOutMicro,
 conversionId:status==='executed'?C:null});
function harness({initial=null,reply,storageError=false}={}){
 const storage=new Map(initial===null?[]:[[KEY,initial]]),calls=[],notices=[],writes=[],wallets=[],quotes=[];
 let actor=A,amount='1',origin='COIN';
 const token={current:null},privacy={current:{blocked:false}},ref={current:quote};
 const AsyncStorage={
  getItem:async k=>storage.get(k)??null,
  compareAndSet:async(k,expected,v,active)=>{if(storageError)throw Error('storage unavailable');if(!active()||(storage.get(k)??null)!==expected)return false;writes.push(['set',k]);storage.set(k,v);return true;},
  compareAndRemove:async(k,expected,active)=>{if(!active()||(storage.get(k)??null)!==expected)return false;writes.push(['remove',k]);storage.delete(k);return true;}
 };
 const rpc=async(name,args)=>{calls.push({name,args});return reply(name,args);};
 const names=['userId','accountPrivacyRef','isCurrentUser','swapBusyTokenRef','beginSwapBusy','endSwapBusy',
  'swapQuoteRef','setSwapQuote','setSwapAmount','setSwapFrom','swapAmount','swapFrom','swapBusy','swapWallet',
  'setSwapWallet','AsyncStorage','supabase','uniqueRequestId','microDisplay','message'];
 const vals=[A,privacy,id=>id===actor,token,()=>{if(token.current)return null;return token.current={};},
  (t,id)=>{if(token.current===t&&actor===id)token.current=null;},ref,v=>quotes.push(v),
  v=>{amount=v},v=>{origin=v},'1','COIN',false,{coinMicro:1000000},
  v=>wallets.push(v),AsyncStorage,{rpc},()=>Q,v=>(v/1000000).toFixed(6),(...v)=>notices.push(v)];
 const api=new Function(...names,helpers+'\n'+handlers+'\nreturn {requestSwapQuote,confirmSwap};')(...vals);
 return {...api,calls,notices,writes,wallets,quotes,storage,token,ref,
  form:()=>({amount,origin}),
  changeSession:()=>{actor=B;token.current=null;privacy.current={blocked:true};},
  replacePrivacy:()=>{privacy.current={blocked:false};}};
}
const names=h=>h.calls.map(c=>c.name);
test('review with no pending reference never creates a quote',async()=>{
 const h=harness({reply:()=>assert.fail('unexpected RPC')});
 await h.requestSwapQuote(true);
 assert.deepEqual(names(h),[]);assert.equal(h.storage.size,0);
});
test('executed and expired recovery clears only the stored reference without confirmation',async()=>{
 for(const status of ['executed','expired']){
  const h=harness({initial:stored,reply:()=>({data:response(status)})});
  await h.requestSwapQuote(true);
  assert.deepEqual(names(h),['mwd_conversion_reconcile_demo']);
  assert.deepEqual(h.writes,[['remove',KEY]]);
  assert.equal(h.storage.size,0);
 }
});
test('quoted recovery restores original form and asks for explicit consent',async()=>{
 const h=harness({initial:stored,reply:()=>({data:response('quoted')})});
 await h.requestSwapQuote(true);
 assert.deepEqual(names(h),['mwd_conversion_reconcile_demo']);
 assert.equal(h.storage.get(KEY),stored);assert.deepEqual(h.ref.current,quote);
 assert.deepEqual(h.form(),{amount:'1.000000',origin:'COIN'});
});
test('malformed, foreign or mismatching references cannot initiate another quote',async()=>{
 for(const initial of ['{',JSON.stringify({userId:B,quote}),stored]){
  const h=harness({initial,reply:()=>({data:{...response('executed'),amountOutMicro:1}})});
  await h.requestSwapQuote(false);
  assert.equal(h.storage.get(KEY),initial);
  assert.ok(!names(h).includes('mwd_conversion_quote_demo'));
  assert.ok(!names(h).includes('mwd_conversion_confirm_demo'));
 }
});
test('confirmation persists reference before reconcile and confirm; verifies success',async()=>{
 let h;
 h=harness({reply:(name)=>{
  if(name==='mwd_conversion_reconcile_demo'){assert.equal(h.storage.get(KEY),stored);return {data:response('quoted')};}
  if(name==='mwd_conversion_confirm_demo')return {data:{...response('ok'),conversionId:C}};
  return {data:{coinMicro:0,stableMicro:1900000}};
 }});
 await h.confirmSwap(Q);
 assert.deepEqual(names(h),['mwd_conversion_reconcile_demo','mwd_conversion_confirm_demo','mwd_conversion_wallet_demo']);
 assert.deepEqual(h.writes,[['set',KEY],['remove',KEY]]);
 assert.equal(h.storage.size,0);
});
test('lost confirmation response retains reference and retry reads executed state',async()=>{
 const h=harness({reply:name=>name==='mwd_conversion_reconcile_demo'?{data:response('quoted')}:{error:{message:'network'}}});
 await h.confirmSwap(Q);assert.equal(h.storage.get(KEY),stored);
 const retry=harness({initial:h.storage.get(KEY),reply:()=>({data:response('executed')})});
 await retry.requestSwapQuote(true);
 assert.deepEqual(names(retry),['mwd_conversion_reconcile_demo']);
 assert.equal(retry.storage.size,0);
});
test('storage failure blocks all RPCs',async()=>{
 const h=harness({storageError:true,reply:()=>assert.fail('unexpected RPC')});
 await h.confirmSwap(Q);assert.deepEqual(names(h),[]);
});
test('double confirmation is fenced by busy token',async()=>{
 let finish,entered;
 const ready=new Promise(r=>{entered=r});
 const h=harness({reply:name=>{assert.equal(name,'mwd_conversion_reconcile_demo');return new Promise(r=>{finish=r;entered();});}});
 const first=h.confirmSwap(Q);await ready;await h.confirmSwap(Q);
 finish({data:response('executed')}); // follow-up wallet response must not hang
 // This harness intentionally rejects the unexpected wallet call in reply;
 // handler catches refresh failure after successful terminal reconciliation.
 await first;
 assert.equal(names(h).filter(n=>n==='mwd_conversion_reconcile_demo').length,1);
 assert.ok(!names(h).includes('mwd_conversion_confirm_demo'));
});
test('late reconciliation after account change preserves reference and emits no notice',async()=>{
 let finish,entered;const ready=new Promise(r=>{entered=r});
 const h=harness({initial:stored,reply:()=>new Promise(r=>{finish=r;entered();})});
 const task=h.requestSwapQuote(true);await ready;h.changeSession();
 finish({data:response('executed')});await task;
 assert.equal(h.storage.get(KEY),stored);assert.deepEqual(h.writes,[]);assert.deepEqual(h.notices,[]);
});
test('privacy generation replacement discards old response even for same actor',async()=>{
 let finish,entered;const ready=new Promise(r=>{entered=r});
 const h=harness({initial:stored,reply:()=>new Promise(r=>{finish=r;entered();})});
 const task=h.requestSwapQuote(true);await ready;h.replacePrivacy();
 finish({data:response('executed')});await task;
 assert.equal(h.storage.get(KEY),stored);assert.deepEqual(h.writes,[]);assert.deepEqual(h.notices,[]);
});
// Additional real integration requirements: full App.js fixture adaptation,
// atomic local storage semantics across A-B-A transitions, server live-session
// enforcement and final expiry guarantee, and a new authorized APK validation.

test('newer reference is preserved when old reconciliation returns',async()=>{
 let finish,entered;const ready=new Promise(r=>{entered=r});
 const h=harness({initial:stored,reply:()=>new Promise(r=>{finish=r;entered();})});
 const task=h.requestSwapQuote(true);await ready;
 const newer=JSON.stringify({userId:A,quote:{...quote,quoteId:'20000000-0000-4000-8000-000000000002'}});
 h.storage.set(KEY,newer);
 finish({data:response('executed')});await task;
 assert.equal(h.storage.get(KEY),newer);assert.deepEqual(h.writes,[]);
});
test('empty stored string is malformed, not an absent reference',async()=>{
 const h=harness({initial:'',reply:()=>assert.fail('unexpected RPC')});
 await h.requestSwapQuote(false);
 assert.equal(h.storage.get(KEY),'');assert.deepEqual(names(h),[]);
});

test('sparse replay is reconciled with original amounts and conversion ID before clearing',async()=>{
 let reads=0;
 const h=harness({initial:stored,reply:name=>{
  if(name==='mwd_conversion_reconcile_demo')return {data:response(++reads===1?'quoted':'executed')};
  if(name==='mwd_conversion_confirm_demo')return {data:{status:'already_processed',quoteId:Q,conversionId:C,realPaymentsEnabled:false}};
  return {data:{coinMicro:0,stableMicro:1900000}};
 }});
 await h.confirmSwap(Q);
 assert.deepEqual(names(h),['mwd_conversion_reconcile_demo','mwd_conversion_confirm_demo','mwd_conversion_reconcile_demo','mwd_conversion_wallet_demo']);
 assert.equal(h.storage.size,0);
});
test('replay reconciliation mismatch preserves original reference',async()=>{
 for(const patch of [{amountOutMicro:1},{conversionId:'50000000-0000-4000-8000-000000000002'},{status:'quoted',conversionId:null}]){
  let reads=0;
  const h=harness({initial:stored,reply:name=>{
   if(name==='mwd_conversion_reconcile_demo')return {data:++reads===1?response('quoted'):{...response('executed'),...patch}};
   if(name==='mwd_conversion_confirm_demo')return {data:{status:'already_processed',quoteId:Q,conversionId:C,realPaymentsEnabled:false}};
   assert.fail('unexpected RPC');
  }});
  await h.confirmSwap(Q);assert.equal(h.storage.get(KEY),stored);assert.deepEqual(h.writes,[]);
 }
});
test('contradictory replay acknowledgement is rejected even before reconciliation',async()=>{
 const h=harness({initial:stored,reply:name=>name==='mwd_conversion_reconcile_demo'?{data:response('quoted')}:
 {data:{status:'already_processed',quoteId:Q,conversionId:C,realPaymentsEnabled:false,amountOutMicro:1}}});
 await h.confirmSwap(Q);
 assert.deepEqual(names(h),['mwd_conversion_reconcile_demo','mwd_conversion_confirm_demo']);
 assert.equal(h.storage.get(KEY),stored);assert.deepEqual(h.writes,[]);
});
