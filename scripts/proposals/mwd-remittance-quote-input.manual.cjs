'use strict';
// Independent synthetic quotation input adapter. Not a provider quote,
// transfer, receipt, or actual fee policy. No account, network or persistence.
const {reviewSyntheticFxQuote}=require('./mwd-remittance-fx-arithmetic.manual.cjs');
const NOTICE='DEMO — comisión y tasa ficticias; no es oferta ni comprobante de pago.';
function formatMinor(value,currency){
  if(typeof value!=='string'||!/^(0|[1-9][0-9]{0,8})$/.test(value))throw new TypeError('invalid amount');
  const digits=value.padStart(3,'0');
  return currency+' '+digits.slice(0,-2)+'.'+digits.slice(-2);
}
function previewSyntheticQuote(text){
  const unavailable=()=>Object.freeze({mode:'SYNTHETIC',status:'INVALID_INPUT',amounts:null,
    realMoneyEnabled:false,networkEnabled:false,persistenceEnabled:false,
    notice:'DEMO — ingresa un importe ficticio válido entre USD 1.00 y USD 1000.00.'});
  try{
    // Explicit decimal convention: dot separator, no grouping, exponent, sign or whitespace.
    if(typeof text!=='string'||text.length>7||text.trim()!==text||!/^(0|[1-9][0-9]{0,3})(\.[0-9]{1,2})?$/.test(text))
      return unavailable();
    const [whole,fraction='']=text.split('.');
    const principal=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
    if(principal<100n||principal>100000n)return unavailable();
    const now=1800000000000; // fixed synthetic clock, not current FX availability
    const q=reviewSyntheticFxQuote({mode:'SYNTHETIC',principalMinor:String(principal),
      feeMinor:'200',rateNumerator:'25',rateDenominator:'1',expiresAtMs:now+60000},now);
    for(const flag of ['settlementAuthorized','fxRateVerified','fundingAuthorized','payoutAuthorized',
      'realMoneyEnabled','persistenceEnabled','networkEnabled'])
      if(q[flag]!==false)throw new Error('unsafe result');
    if(q.mode!=='SYNTHETIC'||q.sourceCurrency!=='USD'||q.destinationCurrency!=='HNL'||
       q.principalMinor!==String(principal)||q.feeMinor!=='200'||
       BigInt(q.totalMinor)!==principal+200n||BigInt(q.destinationMinor)!==principal*25n||
       q.rate?.verified!==false||q.rate?.source!=='SYNTHETIC_FIXTURE')throw new Error('quote mismatch');
    return Object.freeze({mode:'SYNTHETIC',status:'SCENARIO_ONLY',
      amounts:Object.freeze({principal:formatMinor(q.principalMinor,'USD'),
        fee:formatMinor(q.feeMinor,'USD'),total:formatMinor(q.totalMinor,'USD'),
        destination:formatMinor(q.destinationMinor,'HNL')}),
      realMoneyEnabled:false,networkEnabled:false,persistenceEnabled:false,notice:NOTICE});
  }catch{
    return Object.freeze({mode:'SYNTHETIC',status:'REVIEW_REQUIRED',amounts:null,
      realMoneyEnabled:false,networkEnabled:false,persistenceEnabled:false,
      notice:'DEMO — revisión pendiente; importes ocultos.'});
  }
}
module.exports=Object.freeze({previewSyntheticQuote});
