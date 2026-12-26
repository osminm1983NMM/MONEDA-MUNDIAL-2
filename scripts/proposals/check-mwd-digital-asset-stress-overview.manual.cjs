'use strict';
// Draft, separately authorized synthetic checks. No automatic workflow.
const test=require('node:test');
const assert=require('node:assert/strict');
const {reviewDigitalAssetStressOverview}=require('./mwd-digital-asset-stress-overview.manual.cjs');
test('fixed reserve shortfall is explicit, never verified reserves',()=>{
 const x=reviewDigitalAssetStressOverview();
 assert.equal(x.mode,'SYNTHETIC');assert.equal(x.stable.coverageInExample,false);
 assert.equal(x.stable.shortfallUsdMinor,'20000');assert.equal(x.actualReservesVerified,false);
});
test('insufficient coverage blocks hypothetical settlement',()=>{
 const x=reviewDigitalAssetStressOverview();
 assert.equal(x.stable.pendingBeforeMinor,'10000');assert.equal(x.stable.pendingAfterRequestMinor,'11000');
 assert.equal(x.stable.insufficientReserveSettlementBlocked,true);
 assert.equal(x.stable.redemptionAuthorized,false);assert.equal(x.stable.paymentAuthorized,false);
});
test('cancellation reduces pending liabilities subset only',()=>{
 const x=reviewDigitalAssetStressOverview();
 assert.equal(x.stable.pendingAfterCancellationMinor,'6000');assert.equal(x.stable.shortfallUsdMinor,'20000');
});
test('variable asset cannot reserve beyond fixed example ceiling',()=>{
 const x=reviewDigitalAssetStressOverview();
 assert.equal(x.variable.maxExampleUnits,'10000');assert.equal(x.variable.issuedExampleUnits,'7000');
 assert.equal(x.variable.unallocatedBeforeUnits,'500');assert.equal(x.variable.unallocatedAtLimitUnits,'0');
 assert.equal(x.variable.overLimitReservationBlocked,true);
});
test('release restores unused capacity without minting',()=>{
 const x=reviewDigitalAssetStressOverview();
 assert.equal(x.variable.unallocatedAfterReleaseUnits,'750');assert.equal(x.variable.issuedExampleUnits,'7000');
 assert.equal(x.variable.issuanceAuthorized,false);assert.equal(x.variable.transferAuthorized,false);
 assert.equal(x.variable.marketPriceVerified,false);
});
test('parallel stress views are immutable, freshly calculated and cannot affect remittances',()=>{
 const a=reviewDigitalAssetStressOverview(),b=reviewDigitalAssetStressOverview();
 assert.notEqual(a,b);assert.deepEqual(a,b);
 assert.ok(Object.isFrozen(a)&&Object.isFrozen(a.stable)&&Object.isFrozen(a.variable));
 for(const key of ['actualReservesVerified','actualSupplyVerified','realFundsEnabled','remittanceEffectsAuthorized','persistenceAuthorized'])assert.equal(a[key],false);
});

test('covered synthetic settlement preserves the reserve surplus exactly',()=>{
 const x=reviewDigitalAssetStressOverview().stableCoveredExample;
 assert.equal(x.coverageInExample,true);assert.equal(x.modeledSettlementUsdMinor,'2500');
 assert.equal(x.outstandingAfterMinor,'97500');assert.equal(x.reserveAfterMinor,'117500');
 assert.equal(x.pendingAfterMinor,'7500');assert.equal(x.reserveSurplusAfterMinor,'20000');
 for(const key of ['reserveVerified','redemptionAuthorized','paymentAuthorized','tokenBurnAuthorized'])
  assert.equal(x[key],false);
 assert.ok(Object.isFrozen(x));
});
test('covered example rejects settlement or cancellation beyond pending amount',()=>{
 const x=reviewDigitalAssetStressOverview().stableCoveredExample;
 assert.equal(x.excessSettlementBlocked,true);assert.equal(x.excessCancellationBlocked,true);
 assert.equal(x.pendingAfterMinor,'7500');assert.equal(x.paymentAuthorized,false);
});
test('variable release cannot exceed outstanding reservation',()=>{
 const x=reviewDigitalAssetStressOverview().variable;
 assert.equal(x.excessReleaseBlocked,true);assert.equal(x.unallocatedAfterReleaseUnits,'750');
 assert.equal(x.issuedExampleUnits,'7000');assert.equal(x.transferAuthorized,false);
});
