'use strict';
// Isolated, deterministic WHAT-IF scenario. Not a journal, conversion, ledger,
// issuance mechanism, reserve attestation or replay protection. No IO or real funds.
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
const {reviewStableReserve,reviewVariableSupply}=require('./mwd-parallel-financial-boundaries.manual.cjs');
const {reviewRedemptionTransition}=require('./mwd-stable-redemption-transition.manual.cjs');
const {reviewAllocation}=require('./mwd-variable-allocation-transition.manual.cjs');
function exact(o,keys){
  if(!o||Object.getPrototypeOf(o)!==Object.prototype||
     Reflect.ownKeys(o).length!==keys.length||!keys.every(k=>Object.hasOwn(o,k)))
    throw new TypeError('unexpected synthetic scenario fields');
}
function reviewDigitalScenarios(input){
  const f=snapshotFixture(input);
  exact(f,['mode','stable','variable']);
  if(f.mode!=='SYNTHETIC')throw new Error('synthetic scenario required');
  for(const track of [f.stable,f.variable]){
    exact(track,['before','steps']);
    if(!Array.isArray(track.steps)||track.steps.length>32)throw new Error('bounded scenario required');
  }
  exact(f.stable.before,['mode','outstandingUsdMinor','eligibleReserveUsdMinor','pendingRedemptionUsdMinor']);
  exact(f.variable.before,['mode','maxUnits','issuedUnits','reservedUnits']);
  const initialStable=reviewStableReserve(f.stable.before);
  reviewVariableSupply(f.variable.before);
  let stable=Object.freeze({...f.stable.before}),variable=Object.freeze({...f.variable.before});
  let simulatedSettlements=0n;
  for(const step of f.stable.steps){
    exact(step,['action','amountUsdMinor']);
    const r=reviewRedemptionTransition({mode:'SYNTHETIC',before:stable,...step});
    for(const key of ['reserveVerified','redemptionAuthorized','paymentAuthorized','tokenBurnAuthorized'])
      if(r[key]!==false)throw new Error('unsafe stable transition');
    if(step.action==='SIMULATE_SETTLEMENT')simulatedSettlements+=BigInt(step.amountUsdMinor);
    stable=r.after;
  }
  for(const step of f.variable.steps){
    exact(step,['action','units']);
    const r=reviewAllocation({mode:'SYNTHETIC',before:variable,...step});
    for(const key of ['issuanceAuthorized','transferAuthorized','marketPriceVerified'])
      if(r[key]!==false)throw new Error('unsafe variable transition');
    variable=r.after;
  }
  const stableReview=reviewStableReserve(stable),variableReview=reviewVariableSupply(variable);
  // The same synthetic settlement must reduce both reserve and liability equally.
  if(BigInt(f.stable.before.outstandingUsdMinor)-BigInt(stable.outstandingUsdMinor)!==simulatedSettlements||
     BigInt(f.stable.before.eligibleReserveUsdMinor)-BigInt(stable.eligibleReserveUsdMinor)!==simulatedSettlements)
    throw new Error('stable conservation mismatch');
  if(variable.issuedUnits!==f.variable.before.issuedUnits||variable.maxUnits!==f.variable.before.maxUnits)
    throw new Error('supply changed during allocation');
  return Object.freeze({mode:'SYNTHETIC',purpose:'WHAT_IF_ONLY',
    stable:Object.freeze({after:stable,steps:f.stable.steps.length,
      simulatedSettlementUsdMinor:String(simulatedSettlements),
      initialArithmeticCovered:initialStable.arithmeticCovered,
      arithmeticCovered:stableReview.arithmeticCovered,shortfallUsdMinor:stableReview.shortfallUsdMinor,
      reserveVerified:false,redemptionAuthorized:false}),
    variable:Object.freeze({after:variable,steps:f.variable.steps.length,
      unallocatedUnits:variableReview.unallocatedUnits,issuanceAuthorized:false,marketPriceVerified:false}),
    realMoneyEnabled:false,conversionAuthorized:false,transferAuthorized:false,
    paymentAuthorized:false,persistenceEnabled:false});
}
module.exports=Object.freeze({reviewDigitalScenarios});
