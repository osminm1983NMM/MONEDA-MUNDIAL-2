'use strict';
// Draft synthetic end-to-end batch review: calculate quotes, replay histories,
// then reconcile independently supplied funding, payout and refund fixtures.
// No IO, provider verification, production ledger or authorization.
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
const {reviewQuotedOrder}=require('./mwd-remittance-quoted-order.manual.cjs');
const {reviewBatchIntegrity}=require('./mwd-remittance-batch-integrity.manual.cjs');
const {reviewCompleteReconciliation}=require('./mwd-remittance-complete-reconciliation.manual.cjs');
function reviewFxBatch(input){
  const f=snapshotFixture(input);
  const keys=['mode','policy','orders','funding','payouts','refunds'];
  if(!f||Object.getPrototypeOf(f)!==Object.prototype||
     Reflect.ownKeys(f).length!==keys.length||!keys.every(k=>Object.hasOwn(f,k))||
     f.mode!=='SYNTHETIC'||f.policy!=='FIXTURE_FULL_CHARGE')
    throw new TypeError('synthetic batch required');
  if(!Array.isArray(f.orders)||f.orders.length<1||f.orders.length>32)
    throw new RangeError('bounded order batch required');
  for(const k of ['funding','payouts','refunds'])
    if(!Array.isArray(f[k])||f[k].length>128)throw new RangeError('bounded historical records required');
  const orders=f.orders.map(order=>{
    const r=reviewQuotedOrder(order);
    if(r.quoteArithmeticMatched!==true||r.fxRateVerified!==false||
       r.settlementAuthorized!==false||r.refundAuthorized!==false||
       r.realMoneyEnabled!==false||r.historicalSettlementVerified!==false)
      throw new Error('unsafe synthetic quote history');
    const q=r.quote;
    return {mode:'SYNTHETIC',orderId:order.orderId,beneficiaryRef:order.beneficiaryRef,
      createdAtMs:order.createdAtMs,events:order.events,
      quote:{mode:'SYNTHETIC',sourceCountry:'US',destinationCountry:'HN',
        sourceCurrency:'USD',destinationCurrency:'HNL',principalMinor:q.principalMinor,
        feeMinor:q.feeMinor,totalMinor:q.totalMinor,destinationMinor:q.destinationMinor,
        expiresAtMs:q.expiresAtMs}};
  });
  const batch={mode:f.mode,policy:f.policy,orders,funding:f.funding,payouts:f.payouts,refunds:f.refunds};
  const audit=reviewBatchIntegrity(batch);
  const ledger=reviewCompleteReconciliation(batch);
  if(audit.mode!=='SYNTHETIC'||ledger.mode!=='SYNTHETIC'||
     audit.orderCount!==orders.length||
     audit.historicalRecordsMatched!==ledger.historicalRecordsMatched||
     audit.settlementAuthorized!==false||audit.refundAuthorized!==false||
     audit.realMoneyEnabled!==false||audit.providerVerified!==false||
     ledger.settlementAuthorized!==false||ledger.refundAuthorized!==false||
     ledger.hnlRecoveryVerified!==false||ledger.providerVerified!==false||
     ledger.fxVerified!==false||ledger.refundPolicyVerified!==false)
    throw new Error('unsafe or inconsistent reconciliation');
  const matched=audit.batchAuditMatched===true&&audit.eventIntegrityMatched===true&&
    ledger.historicalRecordsMatched===true;
  // Mismatches block all displayed aggregate amounts, including unrelated orders.
  // Aggregate historical HNL payout is gross, not recovery after refund.
  return Object.freeze({mode:'SYNTHETIC',purpose:'FX_BATCH_FIXTURE_REVIEW',
    status:matched?'FIXTURE_MATCH':'REVIEW_REQUIRED',orderCount:orders.length,
    quoteArithmeticMatched:true,eventIntegrityMatched:audit.eventIntegrityMatched,
    historicalRecordsMatched:ledger.historicalRecordsMatched,
    amounts:matched?Object.freeze({usdNetReportedMinor:ledger.usdNetReportedMinor,
      hnlHistoricalGrossPayoutMinor:ledger.hnlHistoricalPayoutMinor}):null,
    providerVerified:false,fxRateVerified:false,quoteAuthenticityVerified:false,
    refundPolicyVerified:false,hnlRecoveryVerified:false,settlementAuthorized:false,
    refundAuthorized:false,fundingAuthorized:false,payoutAuthorized:false,
    receiptIssued:false,realMoneyEnabled:false,networkEnabled:false,persistenceEnabled:false,
    notice:'DEMO — conciliación de registros ficticios; no acredita pago ni recuperación de fondos.'});
}
module.exports=Object.freeze({reviewFxBatch});
