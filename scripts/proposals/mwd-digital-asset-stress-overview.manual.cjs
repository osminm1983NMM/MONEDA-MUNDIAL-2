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
 // Covered arithmetic example: a modeled settlement preserves the reserve surplus.
 // No genuine reserve, redemption, payment or burn is authorized by this example.
 const covered={mode,outstandingUsdMinor:'100000',eligibleReserveUsdMinor:'120000',pendingRedemptionUsdMinor:'10000'};
 const coveredPrior=reviewStableReserve(covered);
 requireCondition(coveredPrior.arithmeticCovered===true&&coveredPrior.reserveVerified===false);
 const settled=stableTransition(covered,'SIMULATE_SETTLEMENT','2500');
 const reserveSurplus=String(BigInt(settled.after.eligibleReserveUsdMinor)-BigInt(settled.after.outstandingUsdMinor));
 requireCondition(settled.arithmeticCovered===true&&settled.after.outstandingUsdMinor==='97500'&&
  settled.after.eligibleReserveUsdMinor==='117500'&&settled.after.pendingRedemptionUsdMinor==='7500'&&
  reserveSurplus===String(BigInt(covered.eligibleReserveUsdMinor)-BigInt(covered.outstandingUsdMinor)));
 const excessSettlementBlocked=expectedBlock(()=>stableTransition(settled.after,'SIMULATE_SETTLEMENT','7501'),'settlement blocked');
 const excessCancellationBlocked=expectedBlock(()=>stableTransition(settled.after,'CANCEL','7501'),'cancel exceeds pending');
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
 const excessReleaseBlocked=expectedBlock(()=>variableTransition(released.after,'RELEASE','2251'),'release exceeds reservation');
 return Object.freeze({
  mode,classification:'FIXED_STRESS_FIXTURES_ONLY',
  stable:Object.freeze({coverageInExample:false,shortfallUsdMinor:prior.shortfallUsdMinor,
   pendingBeforeMinor:short.pendingRedemptionUsdMinor,pendingAfterRequestMinor:request.after.pendingRedemptionUsdMinor,
   pendingAfterCancellationMinor:cancellation.after.pendingRedemptionUsdMinor,
   insufficientReserveSettlementBlocked:settlementBlocked,reserveVerified:false,redemptionAuthorized:false,paymentAuthorized:false}),
  stableCoveredExample:Object.freeze({coverageInExample:true,modeledSettlementUsdMinor:'2500',
   outstandingAfterMinor:settled.after.outstandingUsdMinor,reserveAfterMinor:settled.after.eligibleReserveUsdMinor,
   pendingAfterMinor:settled.after.pendingRedemptionUsdMinor,reserveSurplusAfterMinor:reserveSurplus,
   excessSettlementBlocked,excessCancellationBlocked,reserveVerified:false,redemptionAuthorized:false,
   paymentAuthorized:false,tokenBurnAuthorized:false}),
  variable:Object.freeze({maxExampleUnits:supply.maxUnits,issuedExampleUnits:supply.issuedUnits,
   unallocatedBeforeUnits:supplyPrior.unallocatedUnits,unallocatedAtLimitUnits:atLimit.unallocatedUnits,
   overLimitReservationBlocked:overLimitBlocked,unallocatedAfterReleaseUnits:released.unallocatedUnits,
   excessReleaseBlocked,
   issuanceAuthorized:false,transferAuthorized:false,marketPriceVerified:false}),
  actualReservesVerified:false,actualSupplyVerified:false,realFundsEnabled:false,
  remittanceEffectsAuthorized:false,persistenceAuthorized:false
 });
}
module.exports=Object.freeze({reviewDigitalAssetStressOverview});
