'use strict';
// DRAFT: offline synthetic regression only. Not executed or wired into CI.
// After explicit authorization: node --test docs/proposals/demo-conversion-recovery-contract.test.cjs
// No network, database, real accounts, credentials, or device.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validQuote,validPending,classifyRecovery,validConfirmation}=require('./demo-conversion-recovery-contract.cjs');
const A='f1a00000-0000-4000-8000-000000000001';
const B='f1a00000-0000-4000-8000-000000000002';
const Q='20000000-0000-4000-8000-000000000001';
const C='50000000-0000-4000-8000-000000000001';
const quote=(fromAsset='COIN')=>({
 quoteId:Q,status:'quoted',provider:'synthetic_sandbox',fromAsset,
 toAsset:fromAsset==='COIN'?'STABLE':'COIN',
 amountInMicro:1000000,grossOutMicro:2000000,feeOutMicro:100000,
 amountOutMicro:1900000,stablePerCoin:2,expiresAt:'2026-01-01T00:00:00Z',
 realPaymentsEnabled:false,priceIsReal:false
});
const pending=q=>({userId:A,quote:q});
const reconciliation=(q,status)=>({
 mode:'sandbox_only',realPaymentsEnabled:false,status,quoteId:q.quoteId,
 fromAsset:q.fromAsset,toAsset:q.toAsset,amountInMicro:q.amountInMicro,
 amountOutMicro:q.amountOutMicro,feeOutMicro:q.feeOutMicro,
 conversionId:status==='executed'?C:null
});
const blocked={action:'retain_and_review',mayConfirm:false,mayClear:false};
for(const asset of ['COIN','STABLE']){
 test(asset+' original amounts and all recovery states',()=>{
  const q=quote(asset),p=pending(q);
  assert.equal(validQuote(q),true);
  assert.equal(validPending(p,A),true);
  assert.deepEqual(classifyRecovery(p,A,reconciliation(q,'quoted')),
   {action:'show_original_and_request_consent',mayConfirm:true,mayClear:false});
  assert.deepEqual(classifyRecovery(p,A,reconciliation(q,'executed')),
   {action:'already_executed_refresh',mayConfirm:false,mayClear:true});
  assert.deepEqual(classifyRecovery(p,A,reconciliation(q,'expired')),
   {action:'expired_no_execution',mayConfirm:false,mayClear:true});
  // An old local expiry timestamp alone must never discard an executed reference.
 });
}
for(const [key,value] of [
 ['quoteId','invalid'],['provider','external'],['realPaymentsEnabled',true],
 ['priceIsReal',true],['status','unknown'],['fromAsset','USD'],['toAsset','COIN'],
 ['amountInMicro',999999],['amountInMicro',10000000001],['amountInMicro','1000000'],
 ['amountOutMicro',0],['amountOutMicro',Number.MAX_SAFE_INTEGER+1],
 ['feeOutMicro',-1],['feeOutMicro',0.5],['grossOutMicro',2000001],['expiresAt','not-a-date']
]){
 test('reject malformed quote: '+key+' / '+String(value),()=>{
  const q={...quote(),[key]:value};
  assert.equal(validQuote(q),false);
  assert.deepEqual(classifyRecovery(pending(q),A,reconciliation(quote(),'executed')),blocked);
 });
}
test('never discard or confirm a foreign or malformed local reference',()=>{
 const q=quote(),r=reconciliation(q,'executed');
 for(const p of [null,{}, {userId:B,quote:q},{userId:A,quote:null}]){
  assert.deepEqual(classifyRecovery(p,A,r),blocked);
 }
 assert.equal(validPending(pending(q),B),false);
});
for(const [key,value] of [
 ['mode','production'],['realPaymentsEnabled',true],['quoteId',C],
 ['amountInMicro',1000001],['amountOutMicro',1800000],['feeOutMicro',0],
 ['fromAsset','STABLE'],['toAsset','COIN'],['conversionId',null],['status','unknown']
]){
 test('retain reference on inconsistent reconciliation: '+key,()=>{
  const q=quote();
  assert.deepEqual(classifyRecovery(pending(q),A,{...reconciliation(q,'executed'),[key]:value}),blocked);
 });
}
test('unknown transport result and contradictory terminal states stay blocked',()=>{
 const q=quote(),p=pending(q);
 for(const r of [undefined,null,{}, {error:'network'}, {...reconciliation(q,'expired'),conversionId:C},
 {...reconciliation(q,'quoted'),conversionId:C}]){
  assert.deepEqual(classifyRecovery(p,A,r),blocked);
 }
 const executed={...q,status:'executed'};
 assert.deepEqual(classifyRecovery(pending(executed),A,reconciliation(q,'expired')),blocked);
});
test('confirmation must match reference and every amount on first execution',()=>{
 const q=quote(),r={...reconciliation(q,'ok'),conversionId:C};
 assert.equal(validConfirmation(q,r),true);
 assert.equal(validConfirmation(q,{status:'already_processed',quoteId:Q,conversionId:C,realPaymentsEnabled:false}),true);
 for(const x of [null,{status:'ok'}, {...r,quoteId:C},{...r,conversionId:'bad'},
 {...r,realPaymentsEnabled:true},{...r,amountOutMicro:1},{...r,feeOutMicro:0},
 {...r,status:'unconfirmed'}])assert.equal(validConfirmation(q,x),false);
});
// Remaining integration gates: async storage and A-B-A handler tests, exact
// RPC deployment/session guard, final expiry invariant under lock contention,
// device acceptance, and original APK preservation. This file proves none
// of those gates even when its pure unit cases pass.
