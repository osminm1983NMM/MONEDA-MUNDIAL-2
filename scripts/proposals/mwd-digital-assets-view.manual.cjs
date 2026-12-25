'use strict';
// Synthetic arithmetic only. No mint, redemption, market price or actual reserves.
const {reviewVariableSupply,reviewStableReserve}=require('./mwd-parallel-financial-boundaries.manual.cjs');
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
module.exports=Object.freeze({buildDigitalAssetsView});
