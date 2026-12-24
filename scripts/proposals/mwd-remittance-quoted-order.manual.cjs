'use strict';
// Draft adapter: bind a synthetic FX calculation to a synthetic order history.
// Not a signed quote, persistent order, anti-replay database or payment confirmation.
const {snapshotFixture}=require('./mwd-remittance-fixture-snapshot.manual.cjs');
const {reviewSyntheticFxQuote}=require('./mwd-remittance-fx-arithmetic.manual.cjs');
const {simulateOrderHistory}=require('./mwd-remittance-order-lifecycle.manual.cjs');
function reviewQuotedOrder(input){
  const f=snapshotFixture(input);
  const keys=['mode','orderId','beneficiaryRef','createdAtMs','fxQuote','events'];
  if(!f||Object.getPrototypeOf(f)!==Object.prototype||
     Reflect.ownKeys(f).length!==keys.length||!keys.every(k=>Object.hasOwn(f,k))||
     f.mode!=='SYNTHETIC')throw new TypeError('synthetic order scenario required');
  // Recompute the payout, fee and total rather than accepting client-supplied totals.
  const calculated=reviewSyntheticFxQuote(f.fxQuote,f.createdAtMs);
  for(const flag of ['settlementAuthorized','fxRateVerified','fundingAuthorized','payoutAuthorized',
    'realMoneyEnabled','persistenceEnabled','networkEnabled'])
    if(calculated[flag]!==false)throw new Error('unsafe FX review');
  const quote={mode:'SYNTHETIC',sourceCountry:'US',destinationCountry:'HN',
    sourceCurrency:'USD',destinationCurrency:'HNL',
    principalMinor:calculated.principalMinor,feeMinor:calculated.feeMinor,
    totalMinor:calculated.totalMinor,destinationMinor:calculated.destinationMinor,
    expiresAtMs:calculated.expiresAtMs};
  const order=simulateOrderHistory({mode:'SYNTHETIC',orderId:f.orderId,
    beneficiaryRef:f.beneficiaryRef,createdAtMs:f.createdAtMs,quote,events:f.events});
  for(const key of ['principalMinor','feeMinor','totalMinor','destinationMinor'])
    if(order[key]!==calculated[key])throw new Error('quote and history differ');
  if(order.mode!=='SYNTHETIC'||order.settlementAuthorized!==false||
     order.refundAuthorized!==false||order.providerVerified!==false)
    throw new Error('unsafe order history');
  // Do not echo beneficiary, order or event identifiers in this public-facing projection.
  return Object.freeze({mode:'SYNTHETIC',purpose:'QUOTE_HISTORY_SCENARIO',
    state:order.state,uniqueEvents:order.uniqueEvents,lastEventAtMs:order.lastEventAtMs,
    quote:Object.freeze({...quote,rate:calculated.rate,rounding:calculated.rounding}),
    quoteArithmeticMatched:true,quoteAuthenticityVerified:false,fxRateVerified:false,
    providerVerified:false,historicalSettlementVerified:false,
    fundingAuthorized:false,payoutAuthorized:false,settlementAuthorized:false,
    refundAuthorized:false,receiptIssued:false,realMoneyEnabled:false,
    persistenceEnabled:false,networkEnabled:false,
    notice:'DEMO — cotización y seguimiento ficticios; no es comprobante de pago.'});
}
module.exports=Object.freeze({reviewQuotedOrder});
