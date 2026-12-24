'use strict';
// Draft, not executed. Read-only synthetic regression only. No database,
// network, Android device, provider, real funds, issuance or redemption.
if(process.argv.length!==3||process.argv[2]!=='MWD_INDEPENDENT_ACCOUNTING_AUTHORIZED')
  throw new Error('Explicit owner authorization required');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createDemoFixture}=require('./mwd-offline-financial-fixture.manual.cjs');
const {buildSupportDemoView}=require('./mwd-offline-support-demo.manual.cjs');
const amount=x=>{
  assert.equal(typeof x,'string');
  assert.match(x,/^(0|[1-9][0-9]*)$/);
  return BigInt(x);
};
const sum=xs=>xs.reduce((n,x)=>n+amount(x.amountMinor),0n);
function view(){const fixture=createDemoFixture();return {fixture,v:buildSupportDemoView(fixture)};}
test('01 USD principal plus fee equals charged total',()=>{
  const {fixture,v}=view(),q=fixture.remittance.orders[0].quote,s=v.support;
  assert.equal(amount(q.principalMinor)+amount(q.feeMinor),amount(q.totalMinor));
  assert.equal(amount(s.principalMinor)+amount(s.feeMinor),amount(s.totalMinor));
  assert.equal(s.totalMinor,q.totalMinor);
});
test('02 full synthetic refund balances historical USD funding',()=>{
  const {fixture,v}=view(),b=fixture.remittance;
  assert.equal(sum(b.funding),amount(v.support.totalMinor));
  assert.equal(sum(b.refunds),sum(b.funding));
  assert.equal(BigInt(v.summary.remittance.usdNetMinor),sum(b.funding)-sum(b.refunds));
  assert.equal(v.summary.remittance.usdNetMinor,'0');
});
test('03 historical HNL payout is not erased by USD refund',()=>{
  const {fixture,v}=view(),b=fixture.remittance;
  assert.equal(sum(b.payouts),amount(v.support.destinationMinor));
  assert.equal(amount(v.summary.remittance.hnlHistoricalPayoutMinor),sum(b.payouts));
  assert.equal(v.support.state,'Reembolso simulado');
  assert.equal(v.support.receiptIssued,false);
});
test('04 pending stable redemption arithmetic and capacity',()=>{
  const {fixture,v}=view(),s=fixture.stable;
  const pending=amount(s.before.pendingRedemptionUsdMinor)+amount(s.amountUsdMinor);
  assert.ok(pending<=amount(s.before.outstandingUsdMinor));
  assert.equal(amount(v.summary.stable.pendingRedemptionUsdMinor),pending);
  assert.equal(v.summary.stable.arithmeticCovered,amount(s.before.eligibleReserveUsdMinor)>=amount(s.before.outstandingUsdMinor));
  assert.equal(v.summary.redemptionAuthorized,false);
});
test('05 variable allocation preserves maximum supply',()=>{
  const {fixture,v}=view(),a=fixture.variable,b=a.before,s=v.summary.variable;
  assert.equal(amount(s.issuedUnits),amount(b.issuedUnits));
  assert.equal(amount(s.reservedUnits),amount(b.reservedUnits)+amount(a.units));
  assert.equal(amount(s.issuedUnits)+amount(s.reservedUnits)+amount(s.unallocatedUnits),amount(b.maxUnits));
  assert.equal(v.summary.issuanceAuthorized,false);
});
test('06 altered historical refund cannot appear reconciled',()=>{
  const f=createDemoFixture();f.remittance.refunds[0].amountMinor='10199';
  const v=buildSupportDemoView(f);
  assert.equal(v.summary.remittance.historicalRecordsMatched,false);
  assert.notEqual(v.support.evidence,'Historial ficticio coincide');
  assert.equal(v.support.receiptIssued,false);
});
test('07 altered historical payout cannot appear reconciled',()=>{
  const f=createDemoFixture();f.remittance.payouts[0].amountMinor='249999';
  const v=buildSupportDemoView(f);
  assert.equal(v.summary.remittance.historicalRecordsMatched,false);
  assert.notEqual(v.support.evidence,'Historial ficticio coincide');
  assert.equal(v.support.realMoneyEnabled,false);
});
test('08 three-track preview does not mutate fixture or authorize operations',()=>{
  const f=createDemoFixture(),before=JSON.stringify(f),v=buildSupportDemoView(f);
  assert.equal(JSON.stringify(f),before);
  for(const key of ['networkEnabled','persistenceEnabled','realMoneyEnabled','settlementAuthorized','issuanceAuthorized','redemptionAuthorized'])
    assert.equal(v.summary[key],false);
  assert.equal(v.support.receiptIssued,false);
  assert.equal(v.support.realMoneyEnabled,false);
});
