'use strict';
// Draft, not executed. Synthetic presentation integration only.
if(process.argv.length!==3||process.argv[2]!=='MWD_INTEGRITY_PREVIEW_12_AUTHORIZED')
  throw new Error('Explicit owner authorization required');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createDemoFixture}=require('./mwd-offline-financial-fixture.manual.cjs');
const {buildIntegrityPreview}=require('./mwd-offline-support-integrity-preview.manual.cjs');
function blocked(f){
  const r=buildIntegrityPreview(f);
  assert.equal(r.status,'REVIEW_REQUIRED');
  assert.equal(r.preview,null);
  assert.equal(r.historicalRecordsMatched,false);
  assert.equal(r.realMoneyEnabled,false);
  assert.equal(r.settlementAuthorized,false);
}
test('01 valid synthetic preview preserves all three tracks',()=>{
  const r=buildIntegrityPreview(createDemoFixture());
  assert.equal(r.status,'FIXTURE_MATCH');
  assert.equal(r.preview.summary.remittance.usdNetMinor,'0');
  assert.equal(r.preview.summary.remittance.hnlHistoricalPayoutMinor,'250000');
  assert.equal(r.preview.summary.stable.pendingRedemptionUsdMinor,'1000');
  assert.equal(r.preview.summary.variable.reservedUnits,'100');
});
test('02 missing funding blocks positive preview',()=>{
  const f=createDemoFixture();f.remittance.funding=[];blocked(f);
});
test('03 missing payout blocks positive preview',()=>{
  const f=createDemoFixture();f.remittance.payouts=[];blocked(f);
});
test('04 missing refund blocks positive preview',()=>{
  const f=createDemoFixture();f.remittance.refunds=[];blocked(f);
});
test('05 altered funding blocks positive preview',()=>{
  const f=createDemoFixture();f.remittance.funding[0].amountMinor='10201';blocked(f);
});
test('06 altered beneficiary blocks positive preview',()=>{
  const f=createDemoFixture();f.remittance.payouts[0].beneficiaryRef='demo-zzzzzzzzzzzzzzzz';blocked(f);
});
test('07 altered refund blocks positive preview',()=>{
  const f=createDemoFixture();f.remittance.refunds[0].amountMinor='10199';blocked(f);
});
test('08 conflicting event replay rejected',()=>{
  const f=createDemoFixture(),events=f.remittance.orders[0].events;
  events.push({...events[0],atMs:events[0].atMs+1});
  assert.throws(()=>buildIntegrityPreview(f),/conflicting event replay/);
});
test('09 quoted order must not imply historical payment',()=>{
  const f=createDemoFixture();f.remittance.orders[0].events=[];
  for(const key of ['funding','payouts','refunds'])f.remittance[key]=[];
  const r=buildIntegrityPreview(f);
  assert.equal(r.preview.support.state,'Cotizada');
  assert.equal(r.preview.support.evidence,'Sin liquidación histórica esperada');
  assert.equal(r.preview.support.receiptIssued,false);
});
test('10 rejects live fixture',()=>{
  const f=createDemoFixture();f.mode='LIVE';
  assert.throws(()=>buildIntegrityPreview(f));
});
test('11 stable and variable invalid transitions rejected',()=>{
  const f=createDemoFixture();f.stable.amountUsdMinor='100001';
  assert.throws(()=>buildIntegrityPreview(f));
  const g=createDemoFixture();g.variable.units='10001';
  assert.throws(()=>buildIntegrityPreview(g));
});
test('12 no real authorization, mutation or identifier disclosure',()=>{
  const f=createDemoFixture(),before=JSON.stringify(f),r=buildIntegrityPreview(f);
  assert.equal(JSON.stringify(f),before);
  assert.ok(Object.isFrozen(r));assert.ok(Object.isFrozen(r.preview));
  assert.equal(r.realMoneyEnabled,false);assert.equal(r.settlementAuthorized,false);
  for(const key of ['networkEnabled','persistenceEnabled','realMoneyEnabled','settlementAuthorized','issuanceAuthorized','redemptionAuthorized'])
    assert.equal(r.preview.summary[key],false);
  assert.equal(r.preview.support.receiptIssued,false);
  const text=JSON.stringify(r);
  for(const id of [f.remittance.orders[0].orderId,f.remittance.orders[0].beneficiaryRef])
    assert.ok(!text.includes(id));
});
