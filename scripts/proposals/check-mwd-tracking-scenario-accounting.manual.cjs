'use strict';
// Draft reconciliation regression cases, not part of the frozen 14-case candidate.
// Run only under separate authorization in the approved isolated environment.
const test=require('node:test');
const assert=require('node:assert/strict');
const {buildTrackingQuote}=require('./mwd-tracking-decimal-quote.manual.cjs');
const {buildSyntheticScenarioAccounting}=require('./mwd-tracking-scenario-accounting.manual.cjs');
function order(states){
 const orderId='demo-order000000000000',createdAtMs=1000;
 const quote=buildTrackingQuote('12.34',createdAtMs);
 return {mode:'SYNTHETIC',orderId,beneficiaryRef:'demo-beneficiary000000000',createdAtMs,quote,
 events:states.map((to,i)=>({mode:'SYNTHETIC',eventId:'demo-event00000000000x'+i,orderId,to,atMs:to==='EXPIRED'?quote.expiresAtMs:2000+i}))};
}
test('quoted and confirmed states have no modeled financial record',()=>{
 for(const states of [[],['CONFIRMED']]){
  const v=buildSyntheticScenarioAccounting(order(states));
  assert.equal(v.usdFundingMinor,'0');assert.equal(v.usdRefundMinor,'0');assert.equal(v.hnlGrossPayoutMinor,'0');
 }
});
test('paid example keeps USD and HNL distinct',()=>{
 const v=buildSyntheticScenarioAccounting(order(['CONFIRMED','SIMULATED_PAID']));
 assert.equal(v.usdFundingMinor,'1434');assert.equal(v.usdNetMinor,'1434');assert.equal(v.hnlGrossPayoutMinor,'30850');
 assert.equal(v.arithmeticMatched,true);assert.equal(v.recordEvidenceVerified,false);
});
test('full-charge example refund leaves historical gross HNL unchanged',()=>{
 const v=buildSyntheticScenarioAccounting(order(['CONFIRMED','SIMULATED_PAID','SIMULATED_REFUNDED']));
 assert.equal(v.usdFundingMinor,'1434');assert.equal(v.usdRefundMinor,'1434');assert.equal(v.usdNetMinor,'0');
 assert.equal(v.hnlGrossPayoutMinor,'30850');assert.equal(v.hnlRecoveryVerified,false);assert.equal(v.refundPolicyVerified,false);
});
test('cancellation before and after confirmation is modeled without funding',()=>{
 for(const states of [['CANCELLED'],['CONFIRMED','CANCELLED']]){
  const v=buildSyntheticScenarioAccounting(order(states));
  assert.equal(v.status,'CANCELLED');assert.equal(v.usdNetMinor,'0');assert.equal(v.hnlGrossPayoutMinor,'0');
 }
});
test('expiry has zero scenario records',()=>{
 const v=buildSyntheticScenarioAccounting(order(['EXPIRED']));
 assert.equal(v.status,'EXPIRED');assert.equal(v.usdFundingMinor,'0');assert.equal(v.hnlGrossPayoutMinor,'0');
});
test('invalid lifecycle or real mode is rejected; authorization always false',()=>{
 assert.throws(()=>buildSyntheticScenarioAccounting(order(['SIMULATED_REFUNDED'])));
 assert.throws(()=>buildSyntheticScenarioAccounting({...order([]),mode:'REAL'}));
 const v=buildSyntheticScenarioAccounting(order(['CONFIRMED','SIMULATED_PAID']));
 assert.equal(v.realMoneyEnabled,false);assert.equal(v.settlementAuthorized,false);assert.equal(v.refundAuthorized,false);assert.equal(v.providerVerified,false);
});
