'use strict';
// Draft cases for the independent mock-provider observation projection.
// Not linked into any workflow or APK. Do not run without separate authorization.
const test=require('node:test');
const assert=require('node:assert/strict');
const {buildTrackingQuote}=require('./mwd-tracking-decimal-quote.manual.cjs');
const {projectMockProviderStatus}=require('./mwd-remittance-provider-status-projection.manual.cjs');
const orderId='demo-order000000000000',demoTransferId='mock-transfer0000000001';
function example(stage='accepted_by_mock_provider_only',states=[]){
 const createdAtMs=1000,quote=buildTrackingQuote('12.34',createdAtMs);
 return {mode:'SYNTHETIC',order:{mode:'SYNTHETIC',orderId,
  beneficiaryRef:'demo-beneficiary000000000',createdAtMs,quote,
  events:states.map((to,i)=>({mode:'SYNTHETIC',eventId:'demo-event00000000000x'+i,orderId,to,atMs:2000+i}))},
  binding:{mode:'SYNTHETIC',orderId,demoTransferId,scope:'US:HN:USD:HNL'},
  observation:{demoTransferId,origin:'US',destination:'HN',sourceCurrency:'USD',sourceAmountCents:1234,
   stage,noConfirmedFunding:true,noConfirmedDisbursement:true,journalPostingAllowed:false,canRefundRealMoney:false,
   bankProviderConnected:false,realMoneyEnabled:false}};
}
test('source principal match is not evidence of cross-currency reconciliation',()=>{
 const v=projectMockProviderStatus(example());
 assert.equal(v.sourcePrincipalMatched,true);
 for(const key of ['authenticAssociationVerified','destinationAmountMatched','feeMatched','fxVerified','providerVerified','fundingVerified','payoutVerified'])assert.equal(v[key],false);
});
test('all mock stages leave a confirmed order state unchanged',()=>{
 for(const stage of ['accepted_by_mock_provider_only','processing_mock_provider_only','mock_provider_job_completed_unverified','mock_provider_job_failed_unverified']){
  const v=projectMockProviderStatus(example(stage,['CONFIRMED']));
  assert.equal(v.existingOrderState,'CONFIRMED');
  for(const key of ['settlementAuthorized','refundAuthorized','journalPostingAllowed','orderTransitionAuthorized','receiptUpdateAuthorized','realMoneyEnabled'])assert.equal(v[key],false);
 }
});
test('provider completion cannot change a quoted order or certify payout',()=>{
 const v=projectMockProviderStatus(example('mock_provider_job_completed_unverified'));
 assert.equal(v.existingOrderState,'QUOTED');
 assert.equal(v.observedMockStage,'MOCK_COMPLETED_UNVERIFIED');
 assert.equal(v.payoutVerified,false);
});
test('reject a transfer or corridor not bound to the fixture',()=>{
 for(const [field,value] of [['demoTransferId','mock-transfer0000000002'],['origin','CA'],['destination','NI'],['sourceCurrency','EUR']]){
  const x=example();x.observation[field]=value;assert.throws(()=>projectMockProviderStatus(x));
 }
 const x=example();x.binding.orderId='demo-order000000000009';assert.throws(()=>projectMockProviderStatus(x));
});
test('reject total including fees, fractional amount and unsupported stage',()=>{
 for(const value of [1434,1234.1,0]){
  const x=example();x.observation.sourceAmountCents=value;assert.throws(()=>projectMockProviderStatus(x));
 }
 assert.throws(()=>projectMockProviderStatus(example('paid')));
});
test('reject claimed bank connection, funding or authorization and extra fields',()=>{
 for(const field of ['journalPostingAllowed','canRefundRealMoney','bankProviderConnected','realMoneyEnabled']){
  const x=example();x.observation[field]=true;assert.throws(()=>projectMockProviderStatus(x));
 }
 const x=example();x.observation.noConfirmedFunding=false;assert.throws(()=>projectMockProviderStatus(x));
 const y=example();y.observation.apiToken='not-permitted';assert.throws(()=>projectMockProviderStatus(y));
 const z=example();z.mode='REAL';assert.throws(()=>projectMockProviderStatus(z));
});
test('projection does not mutate the fixture or create an order event',()=>{
 const x=example('mock_provider_job_completed_unverified',['CONFIRMED']);
 const prior=JSON.stringify(x),v=projectMockProviderStatus(x);
 assert.equal(JSON.stringify(x),prior);assert.equal(Object.isFrozen(v),true);
 assert.equal(x.order.events.length,1);assert.equal(v.orderTransitionAuthorized,false);
});
