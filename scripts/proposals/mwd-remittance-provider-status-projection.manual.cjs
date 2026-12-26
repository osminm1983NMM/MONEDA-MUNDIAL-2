'use strict';
// Research-only projection between existing synthetic lifecycle and historical
// mock provider status contract. Deliberately NO network, provider calls, real
// quote/payout evidence, order events, persistence, receipt changes or ledger posts.
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
const {simulateOrderHistory}=require('./mwd-remittance-order-lifecycle.manual.cjs');
const stages=Object.freeze({
 accepted_by_mock_provider_only:'MOCK_ACCEPTED',
 processing_mock_provider_only:'MOCK_PROCESSING',
 mock_provider_job_completed_unverified:'MOCK_COMPLETED_UNVERIFIED',
 mock_provider_job_failed_unverified:'MOCK_FAILED_UNVERIFIED'
});
const keys=(o,fields)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&
 Reflect.ownKeys(o).length===fields.length&&fields.every(k=>Object.hasOwn(o,k));
const fail=()=>{throw new Error('synthetic provider observation rejected');};
const providerId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,90}$/.test(x);
function projectMockProviderStatus(input){
 // All data are snapshots of JSON-like fixture records, not an untrusted
 // JS execution sandbox. No external identity is actually established.
 const x=snapshotFixture(input);
 if(!keys(x,['mode','order','binding','observation'])||x.mode!=='SYNTHETIC')fail();
 const {order,binding,observation:o}=x;
 if(!keys(binding,['mode','orderId','demoTransferId','scope'])||
    binding.mode!=='SYNTHETIC'||binding.scope!=='US:HN:USD:HNL'||
    !providerId(binding.demoTransferId)||binding.orderId!==order?.orderId)fail();
 if(!keys(o,['demoTransferId','origin','destination','sourceCurrency','sourceAmountCents','stage',
     'noConfirmedFunding','noConfirmedDisbursement','journalPostingAllowed','canRefundRealMoney',
     'bankProviderConnected','realMoneyEnabled'])||
    o.demoTransferId!==binding.demoTransferId||o.origin!=='US'||o.destination!=='HN'||
    o.sourceCurrency!=='USD'||!Number.isSafeInteger(o.sourceAmountCents)||o.sourceAmountCents<1||
    typeof o.stage!=='string'||!Object.hasOwn(stages,o.stage)||
    o.noConfirmedFunding!==true||o.noConfirmedDisbursement!==true||
    o.journalPostingAllowed!==false||o.canRefundRealMoney!==false||
    o.bankProviderConnected!==false||o.realMoneyEnabled!==false)fail();
 const lifecycle=simulateOrderHistory(order);
 if(lifecycle.mode!=='SYNTHETIC'||lifecycle.orderId!==binding.orderId||
    order.quote.sourceCountry!=='US'||order.quote.destinationCountry!=='HN'||
    order.quote.sourceCurrency!=='USD'||order.quote.destinationCurrency!=='HNL'||
    BigInt(o.sourceAmountCents)!==BigInt(lifecycle.principalMinor)||
    lifecycle.providerVerified!==false||lifecycle.settlementAuthorized!==false||
    lifecycle.refundAuthorized!==false)fail();
 // A source-principal match is NOT a cross-currency reconciliation. The
 // historical mock response has no HNL destination amount, fee or actual
 // bank evidence. Never promote the provider job's status into order state.
 return Object.freeze({
  mode:'SYNTHETIC',classification:'MOCK_OBSERVATION_ONLY',
  orderId:lifecycle.orderId,demoTransferId:binding.demoTransferId,
  existingOrderState:lifecycle.state,observedMockStage:stages[o.stage],
  fixtureAssociationMatched:true,sourcePrincipalMatched:true,
  authenticAssociationVerified:false,destinationAmountMatched:false,
  feeMatched:false,fxVerified:false,providerVerified:false,
  fundingVerified:false,payoutVerified:false,settlementAuthorized:false,
  refundAuthorized:false,journalPostingAllowed:false,orderTransitionAuthorized:false,
  receiptUpdateAuthorized:false,realMoneyEnabled:false
 });
}
module.exports=Object.freeze({projectMockProviderStatus});
