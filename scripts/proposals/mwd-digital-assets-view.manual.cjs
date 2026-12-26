'use strict';
// Synthetic arithmetic only. No mint, redemption, market price or actual reserves.
const {reviewVariableSupply,reviewStableReserve}=require('./mwd-parallel-financial-boundaries.manual.cjs');
const {reviewRedemptionTransition}=require('./mwd-stable-redemption-transition.manual.cjs');
const {reviewAllocation}=require('./mwd-variable-allocation-transition.manual.cjs');
function buildDigitalAssetsView(stable,variable){
 const s=reviewStableReserve(stable);
 const v=reviewVariableSupply(variable);
 return Object.freeze({mode:'SYNTHETIC',stable:Object.freeze({
  arithmeticCovered:s.arithmeticCovered,shortfallUsdMinor:s.shortfallUsdMinor,
  reserveVerified:false,issuanceAuthorized:false,redemptionAuthorized:false
 }),variable:Object.freeze({
  unallocatedUnits:v.unallocatedUnits,issuanceAuthorized:false,marketPriceVerified:false
 })});
}
function buildDigitalAssetsScenario(stableInput,variableInput){
 // Only these two example transitions are displayed. No payment/settlement action.
 if(stableInput.action!=='REQUEST'||variableInput.action!=='RESERVE')throw new Error('unsupported preview action');
 const before=buildDigitalAssetsView(stableInput.before,variableInput.before);
 const stable=reviewRedemptionTransition(stableInput),variable=reviewAllocation(variableInput);
 if(stable.mode!=='SYNTHETIC'||stable.reserveVerified!==false||stable.redemptionAuthorized!==false||
    stable.paymentAuthorized!==false||stable.tokenBurnAuthorized!==false||
    variable.mode!=='SYNTHETIC'||variable.issuanceAuthorized!==false||variable.transferAuthorized!==false||
    variable.marketPriceVerified!==false)throw new Error('unsafe asset scenario');
 const after=buildDigitalAssetsView(stable.after,variable.after);
 return Object.freeze({mode:'SYNTHETIC',before,after,
  stablePendingBeforeMinor:stableInput.before.pendingRedemptionUsdMinor,stablePendingAfterMinor:stable.after.pendingRedemptionUsdMinor,
  variableReservedBeforeUnits:variableInput.before.reservedUnits,variableReservedAfterUnits:variable.after.reservedUnits,
  stableExecuted:false,variableExecuted:false});
}
module.exports=Object.freeze({buildDigitalAssetsView,buildDigitalAssetsScenario});
