const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const c=fs.readFileSync('App.js','utf8');
const src=c.slice(c.indexOf('async function requestSwapQuote'),c.indexOf('async function recoverPendingPickup'));
const helpers=c.slice(c.indexOf('const SWAP_UUID='),c.indexOf('function uniqueRequestId() {'));
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
const Q='12345678-1234-4234-8234-123456789abc',C='469bea32-c0b9-43bd-b2e4-cadcaf0a3883';
const q={quoteId:Q,status:'quoted',provider:'synthetic_sandbox',fromAsset:'COIN',toAsset:'STABLE',amountInMicro:1000000,grossOutMicro:2000000,feeOutMicro:100000,amountOutMicro:1900000,stablePerCoin:2,expiresAt:'2026-01-01T00:00:00Z',realPaymentsEnabled:false,priceIsReal:false};
const response=(status,quote=q)=>({mode:'sandbox_only',realPaymentsEnabled:false,status,quoteId:quote.quoteId,fromAsset:quote.fromAsset,toAsset:quote.toAsset,amountInMicro:quote.amountInMicro,amountOutMicro:quote.amountOutMicro,feeOutMicro:quote.feeOutMicro,conversionId:['executed','ok'].includes(status)?C:null});

test('conversion recovery retains original reference after network failure',async()=>{
 let saved=null,calls=[],quote=null,fail=true;
 const storage={getItem:async()=>saved,compareAndSet:async(k,e,v,active)=>{if(!active()||saved!==e)return false;saved=v;return true;},compareAndRemove:async(k,e,active)=>{if(!active()||saved!==e)return false;saved=null;return true;}};
 const rpc=async(name)=>{calls.push(name);if(name==='mwd_conversion_quote_demo')return {data:q};if(name==='mwd_conversion_reconcile_demo')return {data:response('quoted')};if(name==='mwd_conversion_confirm_demo')return fail?{error:{message:'network'},status:0}:{data:response('ok')};return {data:{}};};
 const ref={current:null},tokenRef={current:null};
 const fn=new Function('AsyncStorage','supabase','swapQuoteRef','setSwapQuote','userId','isCurrentUser','beginSwapBusy','endSwapBusy','swapBusyTokenRef','swapAmount','swapFrom','uniqueRequestId','message','swapBusy','setSwapAmount','setSwapWallet','setSwapFrom','swapWallet','microDisplay','const accountPrivacyRef={current:{blocked:false}};'+helpers+src+'return {requestSwapQuote,confirmSwap}');
 const api=fn(storage,{rpc},ref,v=>quote=v,A,()=>true,()=>{const token={};tokenRef.current=token;return token;},()=>{tokenRef.current=null;},tokenRef,'1','COIN',()=>Q,()=>{},false,()=>{},()=>{},()=>{},{},v=>String(v/1000000));
 await api.requestSwapQuote();await api.confirmSwap(Q);assert.ok(saved);
 ref.current=null;await api.requestSwapQuote(true);assert.equal(calls.filter(x=>x==='mwd_conversion_quote_demo').length,1);assert.equal(quote.quoteId,Q);
 fail=false;await api.confirmSwap(Q);assert.equal(saved,null);
});
