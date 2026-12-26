'use strict';
// Adapter for the independent offline tracking screen. Reuses existing integer FX arithmetic.
// All fees and FX numbers are fictional: no network, provider, wallet or real money.
const {reviewSyntheticFxQuote}=require('./mwd-remittance-fx-arithmetic.manual.cjs');
function parseDemoAmount(text){
 if(typeof text!=='string'||text.length>7||text.trim()!==text||!/^(0|[1-9][0-9]{0,3})([.,][0-9]{1,2})?$/.test(text))return null;
 const [whole,fraction='']=text.split(/[.,]/);
 const value=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
 return value>=100n&&value<=100000n?String(value):null;
}
function formatDemoMinor(value){
 if(typeof value!=='string'||value.trim()!==value||!/^(0|[1-9][0-9]{0,8})$/.test(value))throw new TypeError('invalid minor units');
 const digits=value.padStart(3,'0');
 return digits.slice(0,-2)+'.'+digits.slice(-2);
}
function buildTrackingQuote(text,nowMs){
 const principal=parseDemoAmount(text);
 if(principal===null||!Number.isSafeInteger(nowMs)||nowMs<0||!Number.isSafeInteger(nowMs+60000))
  throw new TypeError('invalid DEMO quote input');
 const expiresAtMs=nowMs+60000;
 const q=reviewSyntheticFxQuote({mode:'SYNTHETIC',principalMinor:principal,feeMinor:'200',
  rateNumerator:'25',rateDenominator:'1',expiresAtMs},nowMs);
 for(const flag of ['settlementAuthorized','fxRateVerified','fundingAuthorized','payoutAuthorized','realMoneyEnabled','persistenceEnabled','networkEnabled'])
  if(q[flag]!==false)throw new Error('unsafe DEMO quote');
 if(q.mode!=='SYNTHETIC'||q.sourceCurrency!=='USD'||q.destinationCurrency!=='HNL'||
    q.principalMinor!==principal||q.feeMinor!=='200'||
    BigInt(q.totalMinor)!==BigInt(principal)+200n||BigInt(q.destinationMinor)!==BigInt(principal)*25n||
    q.expiresAtMs!==expiresAtMs||q.rate?.verified!==false||q.rate?.source!=='SYNTHETIC_FIXTURE')
  throw new Error('quote mismatch');
 // Exact input contract of simulateOrderHistory; presentation metadata cannot become an event.
 return Object.freeze({mode:'SYNTHETIC',sourceCountry:'US',destinationCountry:'HN',sourceCurrency:'USD',destinationCurrency:'HNL',
  principalMinor:q.principalMinor,feeMinor:q.feeMinor,totalMinor:q.totalMinor,destinationMinor:q.destinationMinor,expiresAtMs});
}
module.exports=Object.freeze({parseDemoAmount,formatDemoMinor,buildTrackingQuote});
