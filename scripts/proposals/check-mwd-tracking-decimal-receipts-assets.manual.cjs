'use strict';
// Prepared regression cases for the candidate only; run only after separate authorization.
// No network, persistence, hosted data, device, APK or real money.
const test=require('node:test');
const assert=require('node:assert/strict');
const {parseDemoAmount,formatDemoMinor,buildTrackingQuote}=require('./mwd-tracking-decimal-quote.manual.cjs');
const {buildRemittanceTracking}=require('./mwd-remittance-tracking-view.manual.cjs');
const {emptyReceiptSession,saveSessionReceipt,removeSessionReceipt,MAX_RECEIPTS}=require('./mwd-remittance-receipt-session.manual.cjs');
const {buildDigitalAssetsScenario}=require('./mwd-digital-assets-view.manual.cjs');
const {createDemoFixture}=require('./mwd-offline-financial-fixture.manual.cjs');
function view(n,states=['CONFIRMED'],amount='12.34'){
 const orderId='demo-'+String(n).padStart(16,'0');
 const quote=buildTrackingQuote(amount,1000);
 return buildRemittanceTracking({mode:'SYNTHETIC',orderId,beneficiaryRef:'demo-beneficiary000000000',
  quote,createdAtMs:1000,events:states.map((to,i)=>({mode:'SYNTHETIC',orderId,
   eventId:'demo-'+String(n*10+i+1).padStart(16,'0'),to,atMs:to==='EXPIRED'?quote.expiresAtMs:2000+i}))},'es');
}
test('01 exact cents with dot or comma',()=>{
 assert.equal(parseDemoAmount('12.34'),'1234');assert.equal(parseDemoAmount('12,34'),'1234');
 assert.equal(parseDemoAmount('12.3'),'1230');
});
test('02 supported bounds',()=>{
 assert.equal(parseDemoAmount('1.00'),'100');assert.equal(parseDemoAmount('1000.00'),'100000');
 assert.equal(parseDemoAmount('0.99'),null);assert.equal(parseDemoAmount('1000.01'),null);
});
test('03 reject grouping, whitespace, signs, exponents and excess decimals',()=>{
 for(const input of ['1,000','01','+1',' 1','1 ','1\n','1e2','25.001','1.','',null,2])assert.equal(parseDemoAmount(input),null);
});
test('04 exact principal, fixture fee, total and HNL destination',()=>{
 const q=buildTrackingQuote('12.34',1000);
 assert.equal(q.principalMinor,'1234');assert.equal(q.feeMinor,'200');
 assert.equal(q.totalMinor,'1434');assert.equal(q.destinationMinor,'30850');assert.equal(q.expiresAtMs,61000);
 assert.equal(q.mode,'SYNTHETIC');assert.ok(Object.isFrozen(q));
});
test('05 fail closed on invalid quote amount or synthetic clock',()=>{
 for(const [a,clock] of [['0.99',1000],['1.00',-1],['1.00',Number.MAX_SAFE_INTEGER]])
  assert.throws(()=>buildTrackingQuote(a,clock));
});
test('06 format minor units without floating point',()=>{
 assert.equal(formatDemoMinor('1'),'0.01');assert.equal(formatDemoMinor('1234'),'12.34');
 assert.throws(()=>formatDemoMinor('1.00'));
});
test('07 decimal quote flows through existing lifecycle exactly',()=>{
 const v=view(1,['CONFIRMED','SIMULATED_PAID']);
 assert.equal(v.status,'SIMULATED_PAID');assert.equal(v.destinationMinor,'30850');
 assert.equal(v.totalMinor,'1434');assert.equal(v.settlementAuthorized,false);
});
test('08 duplicate save is unchanged and snapshot is immutable',()=>{
 const v=view(1);const s=saveSessionReceipt(emptyReceiptSession(),v);
 assert.equal(s.outcome,'SAVED');assert.equal(s.records.length,1);assert.ok(Object.isFrozen(s.records[0]));
 const again=saveSessionReceipt(s,v);assert.equal(again.outcome,'UNCHANGED');assert.equal(again.records.length,1);
});
test('09 stale or altered amounts do not overwrite a receipt',()=>{
 const paid=view(1,['CONFIRMED','SIMULATED_PAID']);const s=saveSessionReceipt(emptyReceiptSession(),paid);
 assert.equal(saveSessionReceipt(s,view(1)).outcome,'REJECTED');
 const changed=saveSessionReceipt(s,view(1,['CONFIRMED','SIMULATED_PAID','SIMULATED_REFUNDED'],'13'));
 assert.equal(changed.outcome,'REJECTED');assert.equal(changed.records[0].totalMinor,'1434');
});
test('10 capacity never evicts; existing receipt may still advance',()=>{
 let s=emptyReceiptSession();
 for(let i=1;i<=MAX_RECEIPTS;i++)s=saveSessionReceipt(s,view(i));
 const full=saveSessionReceipt(s,view(MAX_RECEIPTS+1));assert.equal(full.outcome,'FULL');
 assert.equal(full.records.length,MAX_RECEIPTS);assert.ok(full.records.some(x=>x.orderId===view(1).orderId));
 const updated=saveSessionReceipt(full,view(1,['CONFIRMED','SIMULATED_PAID']));
 assert.equal(updated.outcome,'UPDATED');assert.equal(updated.records.length,MAX_RECEIPTS);
});
test('11 deliberate local removal frees capacity',()=>{
 const original=saveSessionReceipt(emptyReceiptSession(),view(1));
 const removed=removeSessionReceipt(original,view(1).orderId);
 assert.equal(removed.outcome,'REMOVED');assert.equal(removed.records.length,0);assert.equal(original.records.length,1);
});
test('12 reject impossible event count, real authorization, and unsaved quote',()=>{
 for(const candidate of [{...view(1),status:'SIMULATED_REFUNDED',uniqueEvents:1},
  {...view(1),settlementAuthorized:true},view(1,[])])
  assert.equal(saveSessionReceipt(emptyReceiptSession(),candidate).outcome,'REJECTED');
});
test('13 independent stable and variable fixture transitions stay synthetic',()=>{
 const f=createDemoFixture(),v=buildDigitalAssetsScenario(f.stable,f.variable);
 assert.equal(v.stablePendingBeforeMinor,'0');assert.equal(v.stablePendingAfterMinor,'1000');
 assert.equal(v.before.variable.unallocatedUnits,'10000');assert.equal(v.after.variable.unallocatedUnits,'9900');
 assert.equal(v.variableReservedAfterUnits,'100');assert.equal(v.stableExecuted,false);assert.equal(v.variableExecuted,false);
 assert.equal(v.after.stable.reserveVerified,false);assert.equal(v.after.variable.issuanceAuthorized,false);
});
test('14 reject unapproved preview action and allocation above ceiling',()=>{
 const f=createDemoFixture();
 assert.throws(()=>buildDigitalAssetsScenario({...f.stable,action:'SIMULATE_SETTLEMENT'},f.variable));
 assert.throws(()=>buildDigitalAssetsScenario(f.stable,{...f.variable,units:'10001'}));
});
