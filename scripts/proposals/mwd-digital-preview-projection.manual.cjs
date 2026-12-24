'use strict';
// Standalone offline preview proposal. Fixed synthetic scenario, never a reserve attestation.
const {reviewDigitalScenarios}=require('./mwd-digital-scenario-sequences.manual.cjs');
function buildDigitalPreview(){
  const unavailable=()=>Object.freeze({mode:'SYNTHETIC',status:'REVIEW_REQUIRED',values:null,realMoneyEnabled:false,notice:'DEMO — escenarios pendientes de revisión.'});
  try{
    const r=reviewDigitalScenarios({mode:'SYNTHETIC',
      stable:{before:{mode:'SYNTHETIC',outstandingUsdMinor:'100000',eligibleReserveUsdMinor:'110000',pendingRedemptionUsdMinor:'0'},
        steps:[{action:'REQUEST',amountUsdMinor:'1000'}]},
      variable:{before:{mode:'SYNTHETIC',maxUnits:'10000',issuedUnits:'0',reservedUnits:'0'},
        steps:[{action:'RESERVE',units:'100'}]}});
    if(r.mode!=='SYNTHETIC'||r.purpose!=='WHAT_IF_ONLY')return unavailable();
    for(const k of ['realMoneyEnabled','conversionAuthorized','transferAuthorized','paymentAuthorized','persistenceEnabled'])
      if(r[k]!==false)return unavailable();
    if(r.stable.reserveVerified!==false||r.stable.redemptionAuthorized!==false||
       r.variable.issuanceAuthorized!==false||r.variable.marketPriceVerified!==false)return unavailable();
    const pending=r.stable.after.pendingRedemptionUsdMinor,reserved=r.variable.after.reservedUnits;
    if(typeof pending!=='string'||typeof reserved!=='string'||!/^(0|[1-9][0-9]{0,29})$/.test(pending)||!/^(0|[1-9][0-9]{0,29})$/.test(reserved)||typeof r.stable.arithmeticCovered!=='boolean')return unavailable();
    return Object.freeze({mode:'SYNTHETIC',status:'SCENARIO_ONLY',realMoneyEnabled:false,
      values:Object.freeze({arithmeticCovered:r.stable.arithmeticCovered,pendingUsdMinor:pending,reservedUnits:reserved}),
      notice:'DEMO — reservas, precio de mercado y emisión no verificados. Sin conversión ni fondos reales.'});
  }catch{return unavailable();}
}
module.exports=Object.freeze({buildDigitalPreview});
