'use strict';
// Adapter for the independent offline tracking screen. Reuses existing integer FX arithmetic.
// All fees and FX numbers are fictional: no network, provider, wallet or real money.
const {reviewSyntheticFxQuote}=require('./mwd-remittance-fx-arithmetic.manual.cjs');
const FIXTURE_FEE_MINOR='200',FIXTURE_RATE_NUMERATOR='25',FIXTURE_RATE_DENOMINATOR='1';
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
function buildTrackingQuoteBundle(text,nowMs){
 const principal=parseDemoAmount(text);
 if(principal===null||!Number.isSafeInteger(nowMs)||nowMs<0||!Number.isSafeInteger(nowMs+60000))
  throw new TypeError('invalid DEMO quote input');
 const expiresAtMs=nowMs+60000;
 const q=reviewSyntheticFxQuote({mode:'SYNTHETIC',principalMinor:principal,feeMinor:FIXTURE_FEE_MINOR,
  rateNumerator:FIXTURE_RATE_NUMERATOR,rateDenominator:FIXTURE_RATE_DENOMINATOR,expiresAtMs},nowMs);
 for(const flag of ['settlementAuthorized','fxRateVerified','fundingAuthorized','payoutAuthorized','realMoneyEnabled','persistenceEnabled','networkEnabled'])
  if(q[flag]!==false)throw new Error('unsafe DEMO quote');
 const product=BigInt(principal)*BigInt(FIXTURE_RATE_NUMERATOR),denominator=BigInt(FIXTURE_RATE_DENOMINATOR);
 const expectedDestination=product/denominator+(2n*(product%denominator)>=denominator?1n:0n);
 if(q.mode!=='SYNTHETIC'||q.sourceCurrency!=='USD'||q.destinationCurrency!=='HNL'||
    q.principalMinor!==principal||q.feeMinor!==FIXTURE_FEE_MINOR||
    BigInt(q.totalMinor)!==BigInt(principal)+BigInt(FIXTURE_FEE_MINOR)||BigInt(q.destinationMinor)!==expectedDestination||
    q.expiresAtMs!==expiresAtMs||q.rate?.verified!==false||q.rate?.source!=='SYNTHETIC_FIXTURE'||
    q.rate?.numerator!==FIXTURE_RATE_NUMERATOR||q.rate?.denominator!==FIXTURE_RATE_DENOMINATOR||q.rate?.basis!=='HNL_PER_USD'||
    q.rounding?.policy!=='HALF_UP_TO_HNL_MINOR')
  throw new Error('quote mismatch');
 // Exact input contract of simulateOrderHistory; presentation metadata cannot become an event.
 const quote=Object.freeze({mode:'SYNTHETIC',sourceCountry:'US',destinationCountry:'HN',sourceCurrency:'USD',destinationCurrency:'HNL',
  principalMinor:q.principalMinor,feeMinor:q.feeMinor,totalMinor:q.totalMinor,destinationMinor:q.destinationMinor,expiresAtMs});
 // Retain the exact rational rate from that same model result for local review.
 // The existing tracking order contract deliberately excludes view metadata.
 const reviewTerms=Object.freeze({mode:'SYNTHETIC',sourceCurrency:q.sourceCurrency,destinationCurrency:q.destinationCurrency,
  principalMinor:q.principalMinor,feeMinor:q.feeMinor,totalMinor:q.totalMinor,destinationMinor:q.destinationMinor,
  rateNumerator:q.rate.numerator,rateDenominator:q.rate.denominator,roundingPolicy:q.rounding.policy,
  fxRateVerified:false,executable:false});
 return Object.freeze({quote,reviewTerms});
}
function buildTrackingQuote(text,nowMs){return buildTrackingQuoteBundle(text,nowMs).quote;}
module.exports=Object.freeze({parseDemoAmount,formatDemoMinor,buildTrackingQuote,buildTrackingQuoteBundle});
