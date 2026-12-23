'use strict';
// Read-only, synthetic support projection. Not a receipt, settlement authorization,
// provider confirmation or proof of funds. Never expose beneficiary or provider refs.
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
const {simulateOrderHistory}=require('./mwd-remittance-order-lifecycle.manual.cjs');
const {reviewCompleteReconciliation}=require('./mwd-remittance-complete-reconciliation.manual.cjs');
const HISTORICAL=new Set(['SIMULATED_PAID','SIMULATED_REFUNDED']);
function buildSupportView(input){
  const q=snapshotFixture(input);
  if(!q||Object.getPrototypeOf(q)!==Object.prototype||
     Reflect.ownKeys(q).length!==3||
     !['mode','orderId','batch'].every(k=>Object.hasOwn(q,k))||
     q.mode!=='SYNTHETIC'||typeof q.orderId!=='string'||
     !/^demo-[a-z0-9]{16,64}$/.test(q.orderId))
    throw new TypeError('synthetic support request required');
  // Review all three historical legs before projecting any individual order.
  // Any exception elsewhere in the batch prevents a positive batch result.
  const full=reviewCompleteReconciliation(q.batch);
  const record=q.batch.orders.find(o=>o.orderId===q.orderId);
  if(!record)throw new Error('synthetic order not found');
  const o=simulateOrderHistory(record);
  const groups=[['USD_FUNDING',full.legs.usd.exceptions],
                ['HNL_PAYOUT',full.legs.hnl.exceptions],
                ['USD_REFUND',full.refunds.exceptions]];
  const issues=[];
  for(const [leg,exceptions] of groups){
    for(const e of exceptions){
      if(e.orderId===o.orderId)issues.push(Object.freeze({leg,code:e.code}));
    }
  }
  const historical=HISTORICAL.has(o.state);
  const evidenceStatus=issues.length?'ORDER_REVIEW_REQUIRED':
    !full.historicalRecordsMatched?'BATCH_REVIEW_REQUIRED':
    historical?'HISTORICAL_FIXTURE_MATCH':'NO_HISTORICAL_SETTLEMENT_EXPECTED';
  return Object.freeze({
    mode:'SYNTHETIC',notice:'DEMO — NO ES COMPROBANTE DE PAGO',
    orderId:o.orderId,orderState:o.state,evidenceStatus,
    quote:Object.freeze({sourceCurrency:'USD',destinationCurrency:'HNL',
      principalMinor:o.principalMinor,feeMinor:o.feeMinor,totalMinor:o.totalMinor,
      destinationMinor:o.destinationMinor}),
    issues:Object.freeze(issues),
    providerVerified:false,fxVerified:false,refundPolicyVerified:false,
    hnlRecoveryVerified:false,settlementAuthorized:false,refundAuthorized:false,
    receiptIssued:false,realMoneyEnabled:false
  });
}
module.exports=Object.freeze({buildSupportView});
