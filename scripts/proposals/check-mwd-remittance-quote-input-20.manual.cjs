'use strict';
// Prepared only; execute after explicit authorization in an isolated environment.
if(process.env.MWD_QUOTE_INPUT_VALIDATION!=='MWD_QUOTE_INPUT_20_AUTHORIZED')
  throw new Error('Separate isolated validation authorization required');
const test=require('node:test');
const assert=require('node:assert/strict');
const {previewSyntheticQuote}=require('./mwd-remittance-quote-input.manual.cjs');
const valid=[
 ['1','USD 1.00','USD 3.00','HNL 25.00'],
 ['1.01','USD 1.01','USD 3.01','HNL 25.25'],
 ['1.1','USD 1.10','USD 3.10','HNL 27.50'],
 ['100.00','USD 100.00','USD 102.00','HNL 2500.00'],
 ['999.99','USD 999.99','USD 1001.99','HNL 24999.75'],
 ['1000.00','USD 1000.00','USD 1002.00','HNL 25000.00'],
 ['12.34','USD 12.34','USD 14.34','HNL 308.50']
];
for(const [input,principal,total,destination] of valid)
 test('exact synthetic quote '+input,()=>{
   const r=previewSyntheticQuote(input);
   assert.equal(r.status,'SCENARIO_ONLY');
   assert.deepEqual(r.amounts,{principal,fee:'USD 2.00',total,destination});
 });
const invalid=['','.99','0.99','1000.01','1000.001','1.001','1\n',' 1','1,00','1e2'];
for(const [i,input] of invalid.entries())
 test('reject invalid decimal input '+(i+1),()=>{
   const r=previewSyntheticQuote(input);
   assert.equal(r.status,'INVALID_INPUT');
   assert.equal(r.amounts,null);
 });
test('synthetic-only safety flags for both outcomes',()=>{
 for(const v of ['100.00','-1']){
  const r=previewSyntheticQuote(v);
  assert.equal(r.mode,'SYNTHETIC');
  for(const k of ['realMoneyEnabled','networkEnabled','persistenceEnabled'])assert.equal(r[k],false);
  assert.match(r.notice,/DEMO/);
 }
});
test('immutable fresh projections',()=>{
 const r=previewSyntheticQuote('100.00'),s=previewSyntheticQuote('100.00');
 assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.amounts));
 assert.notEqual(r,s);assert.deepEqual(r,s);
 assert.throws(()=>{r.amounts.total='USD 0.00'},TypeError);
});
test('reject nonstrings without coercion',()=>{
 let invoked=false;
 const hostile={toString(){invoked=true;throw Error('unexpected coercion')}};
 for(const v of [100,null,undefined,100n,[],hostile]){
  const r=previewSyntheticQuote(v);
  assert.equal(r.status,'INVALID_INPUT');assert.equal(r.amounts,null);
 }
 assert.equal(invoked,false);
});
