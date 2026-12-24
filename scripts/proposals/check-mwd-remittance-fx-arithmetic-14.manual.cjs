'use strict';
// Prepared only. Synthetic integer arithmetic; no real provider or network.
if(process.argv.length!==3||process.argv[2]!=='MWD_FX_ARITHMETIC_14_AUTHORIZED')
  throw new Error('Explicit owner authorization required');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {reviewSyntheticFxQuote:review}=require('./mwd-remittance-fx-arithmetic.manual.cjs');
const NOW=1700000000000;
const fixture=(overrides={})=>({mode:'SYNTHETIC',principalMinor:'10000',feeMinor:'200',
  rateNumerator:'25',rateDenominator:'1',expiresAtMs:NOW+60000,...overrides});
const quote=(overrides={})=>review(fixture(overrides),NOW);
test('01 principal and fee stay separate from destination',()=>{
  const r=quote();
  assert.equal(r.principalMinor,'10000');assert.equal(r.feeMinor,'200');
  assert.equal(r.totalMinor,'10200');assert.equal(r.destinationMinor,'250000');
  assert.equal(r.sourceCurrency,'USD');assert.equal(r.destinationCurrency,'HNL');
});
test('02 zero fee is allowed',()=>{
  const r=quote({feeMinor:'0'});assert.equal(r.totalMinor,'10000');assert.equal(r.destinationMinor,'250000');
});
test('03 exact fractional ratio',()=>{
  const r=quote({rateNumerator:'2475',rateDenominator:'100'});
  assert.equal(r.destinationMinor,'247500');assert.equal(r.rounding.remainderNumerator,'0');
  assert.equal(r.rounding.roundedUp,false);
});
test('04 exact half cent rounds up',()=>{
  const r=quote({principalMinor:'1',rateNumerator:'49',rateDenominator:'2'});
  assert.equal(r.destinationMinor,'25');assert.equal(r.rounding.floorMinor,'24');assert.equal(r.rounding.roundedUp,true);
});
test('05 below half rounds down',()=>{
  const r=quote({principalMinor:'1',rateNumerator:'244',rateDenominator:'10'});
  assert.equal(r.destinationMinor,'24');assert.equal(r.rounding.remainderNumerator,'4');assert.equal(r.rounding.roundedUp,false);
});
test('06 above half rounds up',()=>{
  const r=quote({principalMinor:'1',rateNumerator:'246',rateDenominator:'10'});
  assert.equal(r.destinationMinor,'25');assert.equal(r.rounding.remainderNumerator,'6');assert.equal(r.rounding.roundedUp,true);
});
test('07 large intermediate product retains exact integer precision',()=>{
  const r=quote({principalMinor:'100000000',feeMinor:'0',rateNumerator:'999999999',rateDenominator:'999999999'});
  assert.equal(r.destinationMinor,'100000000');assert.equal(r.rounding.remainderNumerator,'0');
});
test('08 zero rounded payout is rejected',()=>assert.throws(()=>quote({principalMinor:'1',rateNumerator:'1',rateDenominator:'3'})));
test('09 source and destination limits enforced',()=>{
  assert.throws(()=>quote({principalMinor:'100000000',feeMinor:'1'}));
  assert.throws(()=>quote({principalMinor:'100000000',feeMinor:'0',rateNumerator:'2'}));
});
test('10 zero or malformed ratio rejected',()=>{
  for(const rateDenominator of ['0','01','-1','1.5',1])assert.throws(()=>quote({rateDenominator}));
  assert.throws(()=>quote({rateNumerator:'0'}));
});
test('11 invalid monetary representations rejected',()=>{
  for(const principalMinor of ['0','-1','01','0.5',100])assert.throws(()=>quote({principalMinor}));
  assert.throws(()=>quote({feeMinor:'-1'}));
});
test('12 expiry boundaries enforced',()=>{
  assert.throws(()=>quote({expiresAtMs:NOW}));
  assert.throws(()=>quote({expiresAtMs:NOW+900001}));
  assert.equal(quote({expiresAtMs:NOW+900000}).expiresAtMs,NOW+900000);
  assert.throws(()=>review(fixture(),NaN));
});
test('13 live data and extraneous fields rejected',()=>{
  assert.throws(()=>quote({mode:'LIVE'}));
  assert.throws(()=>quote({destinationMinor:'1'}));
  assert.throws(()=>quote({providerVerified:true}));
});
test('14 immutable synthetic result without operational authority',()=>{
  const f=fixture(),original=JSON.stringify(f),r=review(f,NOW);
  assert.equal(JSON.stringify(f),original);
  for(const obj of [r,r.rate,r.rounding])assert.ok(Object.isFrozen(obj));
  for(const k of ['settlementAuthorized','fxRateVerified','fundingAuthorized','payoutAuthorized','realMoneyEnabled','persistenceEnabled','networkEnabled'])assert.equal(r[k],false);
  assert.equal(r.rate.verified,false);assert.equal(r.rate.source,'SYNTHETIC_FIXTURE');
});
