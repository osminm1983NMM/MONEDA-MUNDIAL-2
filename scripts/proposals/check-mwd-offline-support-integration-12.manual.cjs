'use strict';
// Authorized synthetic integration checks only; no network, device or real funds.
if(process.argv.length!==3||process.argv[2]!=='MWD_OFFLINE_SUPPORT_INTEGRATION_12_AUTHORIZED')throw new Error('Explicit owner authorization required');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {buildSupportDemoView}=require('./mwd-offline-support-demo.manual.cjs');
const {buildDemoView}=require('./mwd-offline-financial-demo.manual.cjs');
const {createDemoFixture}=require('./mwd-offline-financial-fixture.manual.cjs');
test('01 previous financial summary preserved',()=>{
  const f=createDemoFixture();assert.deepEqual(buildSupportDemoView(f).summary,buildDemoView(f));
});
test('02 expected remittance card',()=>{
  assert.deepEqual(buildSupportDemoView(createDemoFixture()).support,{
    notice:'DEMO — NO ES COMPROBANTE DE PAGO',state:'Reembolso simulado',evidence:'Historial ficticio coincide',
    principalMinor:'10000',feeMinor:'200',totalMinor:'10200',destinationMinor:'250000',issueCount:0,
    realMoneyEnabled:false,receiptIssued:false
  });
});
test('03 paid order remains simulated',()=>{
  const f=createDemoFixture();f.remittance.orders[0].events.pop();f.remittance.refunds=[];
  assert.equal(buildSupportDemoView(f).support.state,'Pago simulado');
});
test('04 missing payout flagged in both views',()=>{
  const f=createDemoFixture();f.remittance.payouts=[];
  const v=buildSupportDemoView(f);assert.equal(v.support.evidence,'Revisar orden');
  assert.equal(v.support.issueCount,1);assert.equal(v.summary.remittance.historicalRecordsMatched,false);
});
test('05 separate funding payout refund exceptions',()=>{
  const f=createDemoFixture();f.remittance.funding=[];f.remittance.payouts=[];f.remittance.refunds=[];
  assert.equal(buildSupportDemoView(f).support.issueCount,3);
});
test('06 confirmed order without settlement',()=>{
  const f=createDemoFixture();f.remittance.orders[0].events=f.remittance.orders[0].events.slice(0,1);
  f.remittance.funding=[];f.remittance.payouts=[];f.remittance.refunds=[];
  const v=buildSupportDemoView(f).support;assert.equal(v.state,'Confirmada');assert.equal(v.evidence,'Sin liquidación histórica esperada');
});
test('07 stable and variable assets preserved',()=>{
  const v=buildSupportDemoView(createDemoFixture()).summary;
  assert.equal(v.stable.arithmeticCovered,true);assert.equal(v.stable.pendingRedemptionUsdMinor,'1000');
  assert.equal(v.variable.issuedUnits,'0');assert.equal(v.variable.reservedUnits,'100');
});
test('08 live mode rejected',()=>{
  const f=createDemoFixture();f.mode='LIVE';assert.throws(()=>buildSupportDemoView(f));
});
test('09 empty orders rejected',()=>{
  const f=createDemoFixture();f.remittance.orders=[];f.remittance.funding=[];f.remittance.payouts=[];f.remittance.refunds=[];
  assert.throws(()=>buildSupportDemoView(f),/single synthetic preview order/);
});
test('10 accessors rejected without invocation',()=>{
  const f=createDemoFixture();let invoked=false;
  Object.defineProperty(f,'remittance',{get(){invoked=true;return {};}});
  assert.throws(()=>buildSupportDemoView(f));assert.equal(invoked,false);
});
test('11 immutable projection and no exposed references',()=>{
  const f=createDemoFixture();const v=buildSupportDemoView(f);
  for(const x of [v,v.summary,v.support,v.summary.remittance,v.summary.stable,v.summary.variable])assert.ok(Object.isFrozen(x));
  const serialized=JSON.stringify(v);
  for(const key of ['orderId','beneficiaryRef','fundingRef','refundRef','payoutRef'])assert.ok(!serialized.includes(key));
  assert.ok(!serialized.includes(f.remittance.orders[0].beneficiaryRef));
});
test('12 no real money network persistence or issuance',()=>{
  const v=buildSupportDemoView(createDemoFixture());
  for(const key of ['networkEnabled','persistenceEnabled','realMoneyEnabled','settlementAuthorized','issuanceAuthorized','redemptionAuthorized'])assert.equal(v.summary[key],false);
  assert.equal(v.support.realMoneyEnabled,false);assert.equal(v.support.receiptIssued,false);
});
