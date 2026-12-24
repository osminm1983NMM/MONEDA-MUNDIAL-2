'use strict';
// Standalone offline preview proposal; not wired to the current Android entry.
// Fixture values only. Never present this as a live FX offer or receipt.
const {createDemoFixture}=require('./mwd-offline-financial-fixture.manual.cjs');
const {reviewFxBatch}=require('./mwd-remittance-fx-batch-reconciliation.manual.cjs');
const {reviewQuotedOrder}=require('./mwd-remittance-quoted-order.manual.cjs');
const {buildRefundDisclosure}=require('./mwd-refund-disclosure.manual.cjs');
function money(value,currency){
  if(typeof value!=='string'||!/^(0|[1-9][0-9]{0,29})$/.test(value))throw Error('invalid fixture amount');
  const d=value.padStart(3,'0');return currency+' '+d.slice(0,-2)+'.'+d.slice(-2);
}
function buildFxPreview(){
  const fixture=createDemoFixture(),b=fixture.remittance;
  const unavailable=()=>Object.freeze({mode:'SYNTHETIC',status:'REVIEW_REQUIRED',amounts:null,realMoneyEnabled:false,notice:'DEMO — revisión pendiente; importes ocultos.'});
  try{
    const orders=b.orders.map(({quote,...order})=>{
      const fxQuote={mode:'SYNTHETIC',principalMinor:quote.principalMinor,feeMinor:quote.feeMinor,
        rateNumerator:'25',rateDenominator:'1',expiresAtMs:quote.expiresAtMs};
      const input={...order,fxQuote};
      const reviewed=reviewQuotedOrder(input);
      for(const key of ['principalMinor','feeMinor','totalMinor','destinationMinor'])
        if(reviewed.quote[key]!==quote[key])throw Error('original fixture differs');
      return input;
    });
    const r=reviewFxBatch({...b,orders});
    const disclosure=buildRefundDisclosure(fixture);
    if(r.mode!=='SYNTHETIC'||r.status!=='FIXTURE_MATCH'||r.eventIntegrityMatched!==true||
       r.historicalRecordsMatched!==true||r.quoteArithmeticMatched!==true||!r.amounts||
       disclosure.status!=='FIXTURE_MATCH'||!disclosure.amounts)return unavailable();
    for(const key of ['providerVerified','fxRateVerified','quoteAuthenticityVerified','refundPolicyVerified','hnlRecoveryVerified','settlementAuthorized','refundAuthorized','fundingAuthorized','payoutAuthorized','receiptIssued','realMoneyEnabled','networkEnabled','persistenceEnabled'])
      if(r[key]!==false)return unavailable();
    const usd=money(r.amounts.usdNetReportedMinor,'USD'),hnl=money(r.amounts.hnlHistoricalGrossPayoutMinor,'HNL');
    if(usd!==disclosure.amounts.usdNet||hnl!==disclosure.amounts.hnlPayout)return unavailable();
    return Object.freeze({mode:'SYNTHETIC',status:'FIXTURE_MATCH',realMoneyEnabled:false,
      amounts:Object.freeze({usd,hnl}),notice:'DEMO — cotización ficticia; no es oferta ni comprobante de pago.',
      recoveryNotice:'Desembolso histórico HNL bruto; recuperación no verificada.'});
  }catch{return unavailable();}
}
module.exports=Object.freeze({buildFxPreview});
