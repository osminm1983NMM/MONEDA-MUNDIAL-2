'use strict';
// Synthetic orchestration only. Historical matches do not authorize settlement.
const {reviewDualReconciliation}=require('./mwd-remittance-dual-reconciliation.manual.cjs');
const {reviewSyntheticRefunds}=require('./mwd-remittance-refund-reconciliation.manual.cjs');
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
function reviewCompleteReconciliation(input){
  const b=snapshotFixture(input),keys=['mode','policy','orders','funding','payouts','refunds'];
  if(!b||Object.getPrototypeOf(b)!==Object.prototype||Reflect.ownKeys(b).length!==keys.length||!keys.every(k=>Object.hasOwn(b,k))||b.mode!=='SYNTHETIC'||b.policy!=='FIXTURE_FULL_CHARGE')throw new TypeError('synthetic fixture only');
  const legs=reviewDualReconciliation({mode:b.mode,orders:b.orders,funding:b.funding,payouts:b.payouts});
  const refunds=reviewSyntheticRefunds({mode:b.mode,policy:b.policy,orders:b.orders,refunds:b.refunds});
  return Object.freeze({mode:'SYNTHETIC',legs,refunds,historicalRecordsMatched:legs.historicalLegsMatched&&refunds.fixtureRefundsMatched,usdNetReportedMinor:String(BigInt(legs.usd.reportedMinor)-BigInt(refunds.reportedMinor)),hnlHistoricalPayoutMinor:legs.hnl.reportedMinor,hnlRecoveryVerified:false,refundPolicyVerified:false,fxVerified:false,providerVerified:false,settlementAuthorized:false,refundAuthorized:false});
}
module.exports=Object.freeze({reviewCompleteReconciliation});
