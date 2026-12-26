'use strict';
// Generated scenario records only: not independent bank/provider evidence.
// The full-charge refund assumption is limited to this synthetic example.
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
const {buildTrackingQuote,formatDemoMinor}=require('./mwd-tracking-decimal-quote.manual.cjs');
const {simulateOrderHistory}=require('./mwd-remittance-order-lifecycle.manual.cjs');
const {reviewCompleteReconciliation}=require('./mwd-remittance-complete-reconciliation.manual.cjs');
function buildSyntheticScenarioAccounting(input){
 const order=snapshotFixture(input),reviewed=simulateOrderHistory(order);
 // This display adapter is bound to the canonical fixed tracking fixture, not
 // any generic USD/HNL quote that merely passes the lifecycle's arithmetic.
 const canonical=buildTrackingQuote(formatDemoMinor(reviewed.principalMinor),order.createdAtMs);
 if(Object.keys(canonical).some(key=>order.quote[key]!==canonical[key]))
  throw new Error('tracking quote does not match fixed DEMO policy');
 const paid=['SIMULATED_PAID','SIMULATED_REFUNDED'].includes(reviewed.state);
 const refunded=reviewed.state==='SIMULATED_REFUNDED';
 const fundingMinor=paid?reviewed.totalMinor:'0';
 const refundMinor=refunded?reviewed.totalMinor:'0';
 const payoutMinor=paid?reviewed.destinationMinor:'0';
 const mode='SYNTHETIC',orderId=reviewed.orderId;
 const result=reviewCompleteReconciliation({
  mode,policy:'FIXTURE_FULL_CHARGE',orders:[order],
  funding:paid?[{mode,fundingRef:'demo-funding0000000000',orderId,currency:'USD',amountMinor:fundingMinor}]:[],
  payouts:paid?[{mode,payoutRef:'demo-payout00000000000',orderId,beneficiaryRef:order.beneficiaryRef,currency:'HNL',amountMinor:payoutMinor}]:[],
  refunds:refunded?[{mode,refundRef:'demo-refund00000000000',orderId,currency:'USD',amountMinor:refundMinor}]:[]
 });
 if(result.mode!==mode||result.historicalRecordsMatched!==true||
    result.settlementAuthorized!==false||result.refundAuthorized!==false||
    result.hnlRecoveryVerified!==false||result.refundPolicyVerified!==false||
    result.providerVerified!==false||result.fxVerified!==false||
    result.legs.usd.reportedMinor!==fundingMinor||result.refunds.reportedMinor!==refundMinor||
    result.hnlHistoricalPayoutMinor!==payoutMinor||
    result.usdNetReportedMinor!==String(BigInt(fundingMinor)-BigInt(refundMinor)))
  throw new Error('scenario accounting mismatch');
 return Object.freeze({mode,classification:'GENERATED_SCENARIO',orderId,status:reviewed.state,
  usdFundingMinor:fundingMinor,usdRefundMinor:refundMinor,usdNetMinor:result.usdNetReportedMinor,
  hnlGrossPayoutMinor:payoutMinor,arithmeticMatched:true,
  refundPolicyVerified:false,hnlRecoveryVerified:false,providerVerified:false,recordEvidenceVerified:false,
  settlementAuthorized:false,refundAuthorized:false,realMoneyEnabled:false});
}
module.exports=Object.freeze({buildSyntheticScenarioAccounting});
