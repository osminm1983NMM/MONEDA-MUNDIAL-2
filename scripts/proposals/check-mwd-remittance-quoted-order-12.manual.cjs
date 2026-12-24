'use strict';
// Draft only. Run after explicit authorization; no real payment or connection.
if(process.argv.length!==3||process.argv[2]!=='MWD_QUOTED_ORDER_12_AUTHORIZED')
  throw new Error('Explicit owner authorization required');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {reviewQuotedOrder:review}=require('./mwd-remittance-quoted-order.manual.cjs');
const NOW=1700000000000;
const ID='demo-abcdefghijklmnop';
const BENEFICIARY='demo-qrstuvwxyzabcdef';
function fixture(){return {mode:'SYNTHETIC',orderId:ID,beneficiaryRef:BENEFICIARY,createdAtMs:NOW,
  fxQuote:{mode:'SYNTHETIC',principalMinor:'10000',feeMinor:'200',
    rateNumerator:'25',rateDenominator:'1',expiresAtMs:NOW+60000},events:[]};}
function event(n,to,atMs){return {mode:'SYNTHETIC',eventId:'demo-event0000000000'+String(n),orderId:ID,to,atMs};}
test('01 quote recomputed from principal and fee',()=>{
  const r=review(fixture());assert.equal(r.state,'QUOTED');
  assert.equal(r.quote.totalMinor,'10200');assert.equal(r.quote.destinationMinor,'250000');
  assert.equal(r.quoteArithmeticMatched,true);
});
test('02 fractional rate produces same amount in history',()=>{
  const f=fixture();f.fxQuote.principalMinor='1';f.fxQuote.rateNumerator='49';f.fxQuote.rateDenominator='2';
  f.events=[event(1,'CONFIRMED',NOW+1)];const r=review(f);
  assert.equal(r.state,'CONFIRMED');assert.equal(r.quote.destinationMinor,'25');assert.equal(r.quote.rounding.roundedUp,true);
});
test('03 confirmation before expiration accepted',()=>{
  const f=fixture();f.events=[event(1,'CONFIRMED',NOW+59999)];assert.equal(review(f).state,'CONFIRMED');
});
test('04 confirmation at expiration rejected',()=>{
  const f=fixture();f.events=[event(1,'CONFIRMED',NOW+60000)];assert.throws(()=>review(f));
});
test('05 expiry cannot be declared prematurely',()=>{
  const f=fixture();f.events=[event(1,'EXPIRED',NOW+59999)];assert.throws(()=>review(f));
  f.events=[event(1,'EXPIRED',NOW+60000)];assert.equal(review(f).state,'EXPIRED');
});
test('06 simulated paid then refunded is not evidence of settlement',()=>{
  const f=fixture();f.events=[event(1,'CONFIRMED',NOW+1),event(2,'SIMULATED_PAID',NOW+2),event(3,'SIMULATED_REFUNDED',NOW+3)];
  const r=review(f);assert.equal(r.state,'SIMULATED_REFUNDED');assert.equal(r.historicalSettlementVerified,false);
  assert.equal(r.refundAuthorized,false);
});
test('07 direct payout and terminal state reversal rejected',()=>{
  const f=fixture();f.events=[event(1,'SIMULATED_PAID',NOW+1)];assert.throws(()=>review(f));
  f.events=[event(1,'CANCELLED',NOW+1),event(2,'CONFIRMED',NOW+2)];assert.throws(()=>review(f));
});
test('08 identical replay does not increment event count',()=>{
  const f=fixture(),e=event(1,'CONFIRMED',NOW+1);f.events=[e,{...e}];
  const r=review(f);assert.equal(r.uniqueEvents,1);assert.equal(r.state,'CONFIRMED');
});
test('09 conflicting event replay and wrong order rejected',()=>{
  const f=fixture(),e=event(1,'CONFIRMED',NOW+1);f.events=[e,{...e,atMs:NOW+2}];assert.throws(()=>review(f));
  f.events=[{...e,orderId:BENEFICIARY}];assert.throws(()=>review(f));
});
test('10 client-supplied totals and live input rejected',()=>{
  const f=fixture();f.fxQuote.destinationMinor='1';assert.throws(()=>review(f));
  const g=fixture();g.mode='LIVE';assert.throws(()=>review(g));
  const h=fixture();h.fxQuote.mode='LIVE';assert.throws(()=>review(h));
});
test('11 no identifiers echoed and no mutation',()=>{
  const f=fixture();f.events=[event(1,'CONFIRMED',NOW+1)];const before=JSON.stringify(f),r=review(f),out=JSON.stringify(r);
  assert.equal(JSON.stringify(f),before);
  for(const id of [ID,BENEFICIARY,f.events[0].eventId])assert.equal(out.includes(id),false);
  for(const obj of [r,r.quote,r.quote.rate,r.quote.rounding])assert.ok(Object.isFrozen(obj));
});
test('12 no operational or authenticity authority',()=>{
  const r=review(fixture());assert.equal(r.mode,'SYNTHETIC');assert.equal(r.purpose,'QUOTE_HISTORY_SCENARIO');
  for(const k of ['quoteAuthenticityVerified','fxRateVerified','providerVerified','historicalSettlementVerified',
    'fundingAuthorized','payoutAuthorized','settlementAuthorized','refundAuthorized','receiptIssued',
    'realMoneyEnabled','persistenceEnabled','networkEnabled'])assert.equal(r[k],false);
});
