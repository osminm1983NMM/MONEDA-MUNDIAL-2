'use strict';
// Offline synthetic reconciliation of both currency legs; never net USD against HNL.
const {reviewSyntheticFunding}=require('./mwd-remittance-funding-reconciliation.manual.cjs');
const {reviewSyntheticPayoutBatch}=require('./mwd-remittance-payout-reconciliation.manual.cjs');
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
function reviewDualReconciliation(batch){
  const keys=['mode','orders','funding','payouts'];
  if(!batch||Object.getPrototypeOf(batch)!==Object.prototype||Reflect.ownKeys(batch).length!==keys.length||!keys.every(k=>Object.hasOwn(batch,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(batch,k),'value'))||batch.mode!=='SYNTHETIC')throw new TypeError('synthetic record required');
  const b=snapshotFixture(batch);
  const usd=reviewSyntheticFunding({mode:b.mode,orders:b.orders,funding:b.funding});
  const hnl=reviewSyntheticPayoutBatch({mode:b.mode,orders:b.orders,payouts:b.payouts});
  return Object.freeze({mode:'SYNTHETIC',usd,hnl,historicalLegsMatched:usd.historicalFundingMatched&&hnl.payoutsMatched,refundReconciled:false,fxVerified:false,providerVerified:false,settlementAuthorized:false});
}
module.exports=Object.freeze({reviewDualReconciliation});
