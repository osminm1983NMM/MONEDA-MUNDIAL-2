'use strict';
// Draft: 12 isolated checks of the transparent quote adapter. No execution
// without explicit approval. Synthetic amounts only; no network or storage.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const vm=require('node:vm');
const sourcePath=path.join(__dirname,'mwd-transparent-quote-view.manual.cjs');
const source=fs.readFileSync(sourcePath);
const blob=crypto.createHash('sha1').update('blob '+source.length+'\0').update(source).digest('hex');
assert.equal(blob,'3f879e71ac55b3c5dc24857a6690adcb8bb689fa');
const {buildTransparentQuoteView:build}=require(sourcePath);
const {buildCombinedQuoteView:base}=require('./mwd-integrated-quote-view.manual.cjs');
const RATE='Tasa ficticia: 1 USD = 25 HNL';
function valid(input,principal,total,destination){
  const v=build(input);
  assert.equal(v.status,'READY_FOR_DEMO');
  assert.equal(v.scenario.status,'SCENARIO_ONLY');
  assert.equal(v.scenario.rateLabel,RATE);
  assert.equal(v.scenario.rateVerified,false);
  assert.equal(v.scenario.rateSource,'SYNTHETIC_FIXTURE');
  assert.deepEqual(v.scenario.amounts,{principal,fee:'USD 2.00',total,destination});
  for(const x of [v,v.scenario])
    for(const flag of ['realMoneyEnabled','networkEnabled','persistenceEnabled'])
      assert.equal(x[flag],false);
  return v;
}
function withFixture(make){
  const module={exports:{}};
  vm.runInNewContext(source.toString('utf8'),{
    module,require(name){
      assert.equal(name,'./mwd-integrated-quote-view.manual.cjs');
      return {buildCombinedQuoteView:make};
    }
  },{timeout:1000,filename:'transparent-quote-fixture.cjs'});
  return module.exports.buildTransparentQuoteView('100.00');
}
function altered(changes){
  const v=base('100.00');
  return {...v,scenario:{...v.scenario,amounts:{...v.scenario.amounts,...changes}}};
}
function blocked(v){
  assert.equal(v.status,'REVIEW_REQUIRED');
  for(const key of ['historical','digital','scenario'])assert.equal(v[key],null);
  for(const flag of ['realMoneyEnabled','networkEnabled','persistenceEnabled'])assert.equal(v[flag],false);
}
test('01 initial quote, fee, total, payout and synthetic rate',()=>valid('100.00','USD 100.00','USD 102.00','HNL 2500.00'));
test('02 minimum quote',()=>valid('1','USD 1.00','USD 3.00','HNL 25.00'));
test('03 exact fractional amount',()=>valid('1.01','USD 1.01','USD 3.01','HNL 25.25'));
test('04 maximum quote',()=>valid('1000.00','USD 1000.00','USD 1002.00','HNL 25000.00'));
test('05 invalid inputs hide rate and all scenario amounts',()=>{
  for(const text of ['','0','1000.01','1.001','1,50','1e2',null]){
    const v=build(text);
    assert.equal(v.status,'READY_FOR_DEMO');
    assert.equal(v.scenario.status,'INVALID_INPUT');
    assert.equal(v.scenario.rateLabel,null);
    assert.equal(v.scenario.amounts,null);
  }
});
test('06 recovery after invalid input has no stale amounts',()=>{
  valid('100.00','USD 100.00','USD 102.00','HNL 2500.00');
  assert.equal(build('1.001').scenario.rateLabel,null);
  valid('2','USD 2.00','USD 4.00','HNL 50.00');
});
test('07 history and both digital lines remain unchanged',()=>{
  const expected=base('100.00');
  for(const input of ['1.01','1000.00','1.001']){
    const v=build(input);
    assert.deepEqual(v.historical,expected.historical);
    assert.deepEqual(v.digital,expected.digital);
    assert.equal(v.historical.classification,'HISTORICAL_FIXTURE');
    assert.equal(v.scenario.classification,'HYPOTHETICAL_QUOTE');
  }
});
test('08 published view and scenario are frozen',()=>{
  const v=build('100.00');
  for(const x of [v,v.scenario,v.scenario.amounts])assert.ok(Object.isFrozen(x));
  assert.throws(()=>{v.scenario.rateLabel='real rate'},TypeError);
});
test('09 inconsistent fee rejected',()=>blocked(withFixture(()=>altered({fee:'USD 3.00',total:'USD 103.00'}))));
test('10 inconsistent total rejected',()=>blocked(withFixture(()=>altered({total:'USD 103.00'}))));
test('11 inconsistent destination or wrong currency rejected',()=>{
  blocked(withFixture(()=>altered({destination:'HNL 2500.01'})));
  blocked(withFixture(()=>altered({destination:'USD 2500.00'})));
});
test('12 unsafe or failed dependency rejected',()=>{
  blocked(withFixture(()=>({...base('100.00'),networkEnabled:true})));
  blocked(withFixture(()=>{const v=base('100.00');return {...v,scenario:{...v.scenario,realMoneyEnabled:true}}}));
  blocked(withFixture(()=>{throw Error('synthetic dependency failure')}));
});
