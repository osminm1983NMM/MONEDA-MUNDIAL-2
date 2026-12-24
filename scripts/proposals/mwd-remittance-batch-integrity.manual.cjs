'use strict';
// Separate synthetic audit proposal. Not imported into the approved Android build.
// No network, persistence, customer identifiers, payment or settlement authority.
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
const {simulateOrderHistory}=require('./mwd-remittance-order-lifecycle.manual.cjs');
const {reviewCompleteReconciliation}=require('./mwd-remittance-complete-reconciliation.manual.cjs');
function reviewBatchIntegrity(input){
  const batch=snapshotFixture(input);
  const reconciliation=reviewCompleteReconciliation(batch);
  const ownership=new Map(), collisions=new Set();
  let uniqueWithinOrders=0;
  for(const order of batch.orders){
    const state=simulateOrderHistory(order);
    const distinct=new Set(order.events.map(event=>event.eventId));
    if(distinct.size!==state.uniqueEvents)throw new Error('inconsistent event count');
    uniqueWithinOrders+=distinct.size;
    for(const id of distinct){
      if(ownership.has(id)&&ownership.get(id)!==order.orderId)collisions.add(id);
      else ownership.set(id,order.orderId);
    }
  }
  // Synthetic audit policy: event identifiers are globally unique across orders.
  // Identical retries of one event on its own order remain idempotent.
  return Object.freeze({
    mode:'SYNTHETIC',
    orderCount:batch.orders.length,
    distinctEvents:ownership.size,
    perOrderDistinctEventCount:uniqueWithinOrders,
    crossOrderEventCollisionCount:collisions.size,
    eventIntegrityMatched:collisions.size===0,
    historicalRecordsMatched:reconciliation.historicalRecordsMatched,
    batchAuditMatched:collisions.size===0&&reconciliation.historicalRecordsMatched,
    settlementAuthorized:false,refundAuthorized:false,providerVerified:false,
    realMoneyEnabled:false
  });
}
module.exports=Object.freeze({reviewBatchIntegrity});
