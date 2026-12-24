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

test('09 stable redemption request cannot exceed liability',()=>{
  const f=createDemoFixture();f.stable.amountUsdMinor='100001';
  assert.throws(()=>buildSupportDemoView(f),/request exceeds available liability/);
});
test('10 uncovered stable reserve stays visibly uncovered',()=>{
  const f=createDemoFixture();f.stable.before.eligibleReserveUsdMinor='90000';
  const s=buildSupportDemoView(f).summary;
  assert.equal(s.stable.arithmeticCovered,false);
  assert.equal(s.stable.shortfallUsdMinor,'10000');
  assert.equal(s.redemptionAuthorized,false);
});
test('11 stable simulated settlement blocked with insufficient coverage',()=>{
  const f=createDemoFixture();f.stable.before.eligibleReserveUsdMinor='90000';
  f.stable.before.pendingRedemptionUsdMinor='1000';f.stable.action='SIMULATE_SETTLEMENT';
  assert.throws(()=>buildSupportDemoView(f),/settlement blocked/);
});
test('12 stable cancellation cannot exceed pending',()=>{
  const f=createDemoFixture();f.stable.action='CANCEL';
  assert.throws(()=>buildSupportDemoView(f),/cancel exceeds pending/);
});
test('13 variable allocation cannot exceed maximum supply',()=>{
  const f=createDemoFixture();f.variable.units='10001';
  assert.throws(()=>buildSupportDemoView(f),/allocation ceiling/);
});
test('14 variable release cannot exceed reserved units',()=>{
  const f=createDemoFixture();f.variable.action='RELEASE';
  assert.throws(()=>buildSupportDemoView(f),/release exceeds reservation/);
});
test('15 exact variable allocation ceiling remains synthetic',()=>{
  const f=createDemoFixture();f.variable.units='10000';
  const s=buildSupportDemoView(f).summary;
  assert.equal(s.variable.reservedUnits,'10000');assert.equal(s.variable.unallocatedUnits,'0');
  assert.equal(s.variable.issuedUnits,'0');assert.equal(s.issuanceAuthorized,false);
});
test('16 distinct currency legs stay distinct with altered funding',()=>{
  const f=createDemoFixture();f.remittance.funding[0].amountMinor='10199';
  const v=buildSupportDemoView(f);
  assert.equal(v.summary.remittance.historicalRecordsMatched,false);
  assert.equal(v.summary.remittance.usdNetMinor,'-1');
  assert.equal(v.summary.remittance.hnlHistoricalPayoutMinor,'250000');
  assert.equal(v.summary.settlementAuthorized,false);
});
