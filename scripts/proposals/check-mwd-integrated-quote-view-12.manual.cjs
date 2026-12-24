'use strict';
// Draft: explicit authorization needed before executing.
if(process.env.MWD_COMBINED_QUOTE_VALIDATION!=='MWD_COMBINED_QUOTE_12_AUTHORIZED')
  throw Error('Separate authorization required');
const test=require('node:test');
const assert=require('node:assert/strict');
const {buildCombinedQuoteView,reviewCombinedQuoteView}=require('./mwd-integrated-quote-view.manual.cjs');
const {buildFxPreview}=require('./mwd-fx-preview-projection.manual.cjs');
const {buildDigitalPreview}=require('./mwd-digital-preview-projection.manual.cjs');
const fixtures=()=>[buildFxPreview(),buildDigitalPreview()];
test('combined default',()=>{
 const r=buildCombinedQuoteView('100.00');
 assert.equal(r.status,'READY_FOR_DEMO');
 assert.deepEqual(r.scenario.amounts,{principal:'USD 100.00',fee:'USD 2.00',total:'USD 102.00',destination:'HNL 2500.00'});
});
test('distinct historical and hypothetical classes',()=>{
 const r=buildCombinedQuoteView('100');
 assert.equal(r.historical.classification,'HISTORICAL_FIXTURE');
 assert.equal(r.scenario.classification,'HYPOTHETICAL_QUOTE');
 assert.equal(r.historical.amounts.usd,'USD 0.00');
 assert.equal(r.historical.amounts.hnl,'HNL 2500.00');
 assert.equal(Object.hasOwn(r,'total'),false);
});
test('changing hypothetical quote does not change history or digital values',()=>{
 const a=buildCombinedQuoteView('1.01'),b=buildCombinedQuoteView('1000.00');
 assert.deepEqual(a.historical,b.historical);assert.deepEqual(a.digital,b.digital);
 assert.notDeepEqual(a.scenario.amounts,b.scenario.amounts);
});
test('invalid input hides scenario amounts only',()=>{
 const a=buildCombinedQuoteView('1.001');
 assert.equal(a.status,'READY_FOR_DEMO');assert.equal(a.scenario.status,'INVALID_INPUT');
 assert.equal(a.scenario.amounts,null);assert.ok(a.historical&&a.digital);
});
test('valid-invalid-valid does not reuse prior amounts',()=>{
 const a=buildCombinedQuoteView('100'),b=buildCombinedQuoteView(''),c=buildCombinedQuoteView('2');
 assert.equal(a.scenario.amounts.destination,'HNL 2500.00');
 assert.equal(b.scenario.amounts,null);assert.equal(c.scenario.amounts.destination,'HNL 50.00');
});
function checkBlocked(r){
 assert.equal(r.status,'REVIEW_REQUIRED');assert.equal(r.historical,null);
 assert.equal(r.digital,null);assert.equal(r.scenario,null);assert.equal(r.realMoneyEnabled,false);
}
test('reject unsafe historical flags',()=>{const [f,d]=fixtures();checkBlocked(reviewCombinedQuoteView({...f,realMoneyEnabled:true},d,'100'));});
test('reject unsafe digital flags',()=>{const [f,d]=fixtures();checkBlocked(reviewCombinedQuoteView(f,{...d,realMoneyEnabled:true},'100'));});
test('reject invalid historical currency',()=>{const [f,d]=fixtures();checkBlocked(reviewCombinedQuoteView({...f,amounts:{...f.amounts,usd:'HNL 0.00'}},d,'100'));});
test('reject malformed digital values',()=>{const [f,d]=fixtures();checkBlocked(reviewCombinedQuoteView(f,{...d,values:{...d.values,reservedUnits:'-1'}},'100'));});
test('ignore substituted historical and digital notices',()=>{
 const [f,d]=fixtures();const r=reviewCombinedQuoteView({...f,notice:'REAL'}, {...d,notice:'REAL'},'100');
 assert.match(r.historical.notice,/ficticia/);assert.match(r.digital.notice,/no verificados/);
});
test('all outcomes remain synthetic, nonpersistent and offline',()=>{
 for(const r of [buildCombinedQuoteView('100'),buildCombinedQuoteView(''),reviewCombinedQuoteView(null,null,'100')]){
  assert.equal(r.mode,'SYNTHETIC');
  for(const k of ['realMoneyEnabled','networkEnabled','persistenceEnabled'])assert.equal(r[k],false);
 }
});
test('immutable separated results',()=>{
 const a=buildCombinedQuoteView('100');assert.ok(Object.isFrozen(a)&&Object.isFrozen(a.historical)&&Object.isFrozen(a.digital)&&Object.isFrozen(a.scenario)&&Object.isFrozen(a.scenario.amounts));
 assert.throws(()=>{a.scenario.amounts.total='USD 0.00'},TypeError);
});
