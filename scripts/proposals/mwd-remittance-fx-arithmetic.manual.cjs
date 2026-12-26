'use strict';
// Synthetic USD–HNL quotation arithmetic only. No provider quote, exchange,
// transfer, payment, database access, real balances or network operations.
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
const {reviewRemittanceQuote}=require('./mwd-parallel-financial-boundaries.manual.cjs');
function exact(o,keys){
  if(!o||Object.getPrototypeOf(o)!==Object.prototype||
     Reflect.ownKeys(o).length!==keys.length||!keys.every(k=>Object.hasOwn(o,k)))
    throw new TypeError('unexpected quote fields');
}
function integer(s,allowZero=false){
  if(typeof s!=='string'||!/^(0|[1-9][0-9]{0,8})$/.test(s)||(!allowZero&&s==='0'))
    throw new TypeError('canonical integer string required');
  return BigInt(s);
}
function reviewSyntheticFxQuote(input,nowMs){
  const f=snapshotFixture(input);
  exact(f,['mode','principalMinor','feeMinor','rateNumerator','rateDenominator','expiresAtMs']);
  if(f.mode!=='SYNTHETIC')throw new Error('synthetic quote only');
  const principal=integer(f.principalMinor),fee=integer(f.feeMinor,true);
  const numerator=integer(f.rateNumerator),denominator=integer(f.rateDenominator);
  // Both currencies have two decimal places. Ratio is HNL per USD.
  // Calculate destination on principal only, using integer half-up rounding.
  const product=principal*numerator;
  const floor=product/denominator,remainder=product%denominator;
  const roundedUp=2n*remainder>=denominator;
  const destination=floor+(roundedUp?1n:0n);
  const total=principal+fee;
  const quote=reviewRemittanceQuote({
    mode:'SYNTHETIC',sourceCountry:'US',destinationCountry:'HN',
    sourceCurrency:'USD',destinationCurrency:'HNL',
    principalMinor:String(principal),feeMinor:String(fee),
    totalMinor:String(total),destinationMinor:String(destination),expiresAtMs:f.expiresAtMs
  },nowMs);
  if(quote.settlementAuthorized!==false||quote.fxRateVerified!==false)
    throw new Error('unsafe quote result');
  return Object.freeze({
    ...quote,rate:Object.freeze({numerator:f.rateNumerator,denominator:f.rateDenominator,
      basis:'HNL_PER_USD',verified:false,source:'SYNTHETIC_FIXTURE'}),
    rounding:Object.freeze({policy:'HALF_UP_TO_HNL_MINOR',floorMinor:String(floor),
      remainderNumerator:String(remainder),remainderDenominator:String(denominator),roundedUp}),
    fundingAuthorized:false,payoutAuthorized:false,realMoneyEnabled:false,
    persistenceEnabled:false,networkEnabled:false,
    notice:'Cotización ficticia; no es una tasa de cambio ni una oferta verificada.'
  });
}
module.exports=Object.freeze({reviewSyntheticFxQuote});
