'use strict';
// Stateless offline presentation adapter. No network, persistence, credentials or live actions.
const {reviewCompleteReconciliation}=require('./mwd-remittance-complete-reconciliation.manual.cjs');
const {reviewRedemptionTransition}=require('./mwd-stable-redemption-transition.manual.cjs');
const {reviewAllocation}=require('./mwd-variable-allocation-transition.manual.cjs');
function buildDemoView(input){
  const keys=['mode','remittance','stable','variable'];
  if(!input||Object.getPrototypeOf(input)!==Object.prototype||Reflect.ownKeys(input).length!==keys.length||!keys.every(k=>Object.hasOwn(input,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(input,k),'value'))||input.mode!=='SYNTHETIC')throw new TypeError('synthetic demo only');
  const remittance=reviewCompleteReconciliation(input.remittance);
  const stable=reviewRedemptionTransition(input.stable);
  const variable=reviewAllocation(input.variable);
  return Object.freeze({
    mode:'SYNTHETIC',banner:'DEMO — SIN DINERO REAL',
    remittance:Object.freeze({historicalRecordsMatched:remittance.historicalRecordsMatched,usdNetMinor:remittance.usdNetReportedMinor,hnlHistoricalPayoutMinor:remittance.hnlHistoricalPayoutMinor}),
    stable:Object.freeze({arithmeticCovered:stable.arithmeticCovered,shortfallUsdMinor:stable.shortfallUsdMinor,pendingRedemptionUsdMinor:stable.after.pendingRedemptionUsdMinor}),
    variable:Object.freeze({issuedUnits:variable.after.issuedUnits,reservedUnits:variable.after.reservedUnits,unallocatedUnits:variable.unallocatedUnits}),
    networkEnabled:false,persistenceEnabled:false,realMoneyEnabled:false,settlementAuthorized:false,issuanceAuthorized:false,redemptionAuthorized:false
  });
}
module.exports=Object.freeze({buildDemoView});
