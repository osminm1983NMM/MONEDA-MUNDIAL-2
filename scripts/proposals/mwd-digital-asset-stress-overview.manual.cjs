'use strict';
// Independent fixed-fixture risk rehearsal, never an asset, wallet or settlement.
// Does not change the integrated Android candidate or remittance state.
const {reviewStableReserve,reviewVariableSupply}=require('./mwd-parallel-financial-boundaries.manual.cjs');
const {reviewRedemptionTransition}=require('./mwd-stable-redemption-transition.manual.cjs');
const {reviewAllocation}=require('./mwd-variable-allocation-transition.manual.cjs');
const mode='SYNTHETIC';
function requireCondition(ok){if(!ok)throw new Error('unexpected synthetic stress result');}
function expectedBlock(action,message){
 try{action();}catch(error){
  if(error instanceof Error&&error.message===message)return true;
  throw error;
 }
 throw new Error('expected arithmetic boundary did not block');
}
function stableTransition(before,action,amountUsdMinor){
 const r=reviewRedemptionTransition({mode,before,action,amountUsdMinor});
 requireCondition(r.mode===mode&&r.reserveVerified===false&&r.redemptionAuthorized===false&&
  r.paymentAuthorized===false&&r.tokenBurnAuthorized===false);
 return r;
}
function variableTransition(before,action,units){
 const r=reviewAllocation({mode,before,action,units});
 requireCondition(r.mode===mode&&r.issuanceAuthorized===false&&r.transferAuthorized===false&&r.marketPriceVerified===false);
 return r;
}
function reviewDigitalAssetStressOverview(){
 // Stable reserve shortfall: requests remain outstanding hypothetical liabilities.
 const short={mode,outstandingUsdMinor:'100000',eligibleReserveUsdMinor:'80000',pendingRedemptionUsdMinor:'10000'};
 const prior=reviewStableReserve(short);
 requireCondition(prior.arithmeticCovered===false&&prior.shortfallUsdMinor==='20000'&&prior.reserveVerified===false);
 const request=stableTransition(short,'REQUEST','1000');
 requireCondition(request.after.outstandingUsdMinor===short.outstandingUsdMinor&&
  request.after.eligibleReserveUsdMinor===short.eligibleReserveUsdMinor&&request.after.pendingRedemptionUsdMinor==='11000');
 const settlementBlocked=expectedBlock(()=>stableTransition(request.after,'SIMULATE_SETTLEMENT','1000'),'settlement blocked');
 // Request cancellation: no token burn, no reduction in underlying obligations.
 const cancellation=stableTransition(request.after,'CANCEL','5000');
 requireCondition(cancellation.after.outstandingUsdMinor===short.outstandingUsdMinor&&
  cancellation.after.eligibleReserveUsdMinor===short.eligibleReserveUsdMinor&&cancellation.after.pendingRedemptionUsdMinor==='6000');
 // Separate variable asset: reserving units cannot increase issued supply.
 const supply={mode,maxUnits:'10000',issuedUnits:'7000',reservedUnits:'2500'};
 const supplyPrior=reviewVariableSupply(supply);
 requireCondition(supplyPrior.unallocatedUnits==='500'&&supplyPrior.issuanceAuthorized===false);
 const atLimit=variableTransition(supply,'RESERVE','500');
 requireCondition(atLimit.unallocatedUnits==='0'&&atLimit.after.issuedUnits===supply.issuedUnits&&atLimit.after.reservedUnits==='3000');
 const overLimitBlocked=expectedBlock(()=>variableTransition(atLimit.after,'RESERVE','1'),'allocation ceiling');
 const released=variableTransition(atLimit.after,'RELEASE','750');
 requireCondition(released.unallocatedUnits==='750'&&released.after.issuedUnits===supply.issuedUnits&&
  released.after.reservedUnits==='2250');
 return Object.freeze({
  mode,classification:'FIXED_STRESS_FIXTURES_ONLY',
  stable:Object.freeze({coverageInExample:false,shortfallUsdMinor:prior.shortfallUsdMinor,
   pendingBeforeMinor:short.pendingRedemptionUsdMinor,pendingAfterRequestMinor:request.after.pendingRedemptionUsdMinor,
   pendingAfterCancellationMinor:cancellation.after.pendingRedemptionUsdMinor,
   insufficientReserveSettlementBlocked:settlementBlocked,reserveVerified:false,redemptionAuthorized:false,paymentAuthorized:false}),
  variable:Object.freeze({maxExampleUnits:supply.maxUnits,issuedExampleUnits:supply.issuedUnits,
   unallocatedBeforeUnits:supplyPrior.unallocatedUnits,unallocatedAtLimitUnits:atLimit.unallocatedUnits,
   overLimitReservationBlocked:overLimitBlocked,unallocatedAfterReleaseUnits:released.unallocatedUnits,
   issuanceAuthorized:false,transferAuthorized:false,marketPriceVerified:false}),
  actualReservesVerified:false,actualSupplyVerified:false,realFundsEnabled:false,
  remittanceEffectsAuthorized:false,persistenceAuthorized:false
 });
}
module.exports=Object.freeze({reviewDigitalAssetStressOverview});
