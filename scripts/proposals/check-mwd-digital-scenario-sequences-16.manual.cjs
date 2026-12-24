'use strict';
// Draft: run only with separate owner authorization. Synthetic scenarios only.
if(process.argv.length!==3||process.argv[2]!=='MWD_DIGITAL_SCENARIOS_16_AUTHORIZED')
  throw new Error('Explicit owner authorization required');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {reviewDigitalScenarios:review}=require('./mwd-digital-scenario-sequences.manual.cjs');
function fixture(){
  return {mode:'SYNTHETIC',
    stable:{before:{mode:'SYNTHETIC',outstandingUsdMinor:'100000',eligibleReserveUsdMinor:'110000',pendingRedemptionUsdMinor:'0'},steps:[]},
    variable:{before:{mode:'SYNTHETIC',maxUnits:'10000',issuedUnits:'1000',reservedUnits:'200'},steps:[]}};
}
function stable(f,action,amountUsdMinor){f.stable.steps.push({action,amountUsdMinor});return f;}
function variable(f,action,units){f.variable.steps.push({action,units});return f;}
test('01 empty scenarios preserve original state',()=>{
  const f=fixture(),r=review(f);assert.deepEqual(r.stable.after,f.stable.before);assert.deepEqual(r.variable.after,f.variable.before);
});
test('02 request increases pending only',()=>{
  const r=review(stable(fixture(),'REQUEST','5000'));
  assert.equal(r.stable.after.pendingRedemptionUsdMinor,'5000');assert.equal(r.stable.after.outstandingUsdMinor,'100000');assert.equal(r.stable.after.eligibleReserveUsdMinor,'110000');
});
test('03 cancel releases pending without reducing liability',()=>{
  const f=stable(stable(fixture(),'REQUEST','5000'),'CANCEL','2000');
  const r=review(f);assert.equal(r.stable.after.pendingRedemptionUsdMinor,'3000');assert.equal(r.stable.after.outstandingUsdMinor,'100000');
});
test('04 settlement conserves reserve and liability exactly',()=>{
  const f=stable(stable(stable(fixture(),'REQUEST','5000'),'SIMULATE_SETTLEMENT','1000'),'SIMULATE_SETTLEMENT','2000');
  const r=review(f);assert.equal(r.stable.after.outstandingUsdMinor,'97000');assert.equal(r.stable.after.eligibleReserveUsdMinor,'107000');assert.equal(r.stable.after.pendingRedemptionUsdMinor,'2000');assert.equal(r.stable.simulatedSettlementUsdMinor,'3000');
});
test('05 excess request rejected',()=>assert.throws(()=>review(stable(fixture(),'REQUEST','100001'))));
test('06 excess cancellation rejected',()=>assert.throws(()=>review(stable(fixture(),'CANCEL','1'))));
test('07 settlement without pending rejected',()=>assert.throws(()=>review(stable(fixture(),'SIMULATE_SETTLEMENT','1'))));
test('08 uncovered reserves block settlement',()=>{
  const f=fixture();f.stable.before.eligibleReserveUsdMinor='99999';stable(f,'REQUEST','100');stable(f,'SIMULATE_SETTLEMENT','100');
  assert.throws(()=>review(f));
});
test('09 uncovered scenario reports shortfall without attestation',()=>{
  const f=fixture();f.stable.before.eligibleReserveUsdMinor='99999';const r=review(f);
  assert.equal(r.stable.arithmeticCovered,false);assert.equal(r.stable.shortfallUsdMinor,'1');assert.equal(r.stable.reserveVerified,false);
});
test('10 reserve and release preserve issued supply',()=>{
  const f=variable(variable(fixture(),'RESERVE','500'),'RELEASE','100');const r=review(f);
  assert.equal(r.variable.after.reservedUnits,'600');assert.equal(r.variable.after.issuedUnits,'1000');assert.equal(r.variable.unallocatedUnits,'8400');
});
test('11 allocation ceiling enforced',()=>assert.throws(()=>review(variable(fixture(),'RESERVE','8801'))));
test('12 excessive release rejected',()=>assert.throws(()=>review(variable(fixture(),'RELEASE','201'))));
test('13 integer precision beyond safe Number retained',()=>{
  const f=fixture();f.variable.before.maxUnits='999999999999999999999999999999';f.variable.before.issuedUnits='9007199254740993';f.variable.before.reservedUnits='0';
  variable(f,'RESERVE','9007199254740993');const r=review(f);
  assert.equal(r.variable.after.reservedUnits,'9007199254740993');assert.equal(r.variable.unallocatedUnits,String(999999999999999999999999999999n-2n*9007199254740993n));
});
test('14 no cross-track fields or live mode',()=>{
  const f=fixture();f.remittance={};assert.throws(()=>review(f));
  const g=fixture();g.mode='LIVE';assert.throws(()=>review(g));
  const h=fixture();h.stable.steps=[{action:'REQUEST',amountUsdMinor:'1',units:'1'}];assert.throws(()=>review(h));
});
test('15 bound and noncanonical amount enforced',()=>{
  const f=fixture();for(let i=0;i<33;i++)stable(f,'REQUEST','1');assert.throws(()=>review(f));
  assert.throws(()=>review(variable(fixture(),'RESERVE','01')));
  assert.throws(()=>review(stable(fixture(),'REQUEST','0.5')));
});
test('16 independent tracks immutable and no operational authority',()=>{
  const f=stable(variable(fixture(),'RESERVE','1'),'REQUEST','10'),before=JSON.stringify(f),r=review(f);
  assert.equal(JSON.stringify(f),before);assert.equal(r.purpose,'WHAT_IF_ONLY');
  assert.equal(r.stable.after.pendingRedemptionUsdMinor,'10');assert.equal(r.variable.after.reservedUnits,'201');
  for(const obj of [r,r.stable,r.stable.after,r.variable,r.variable.after])assert.ok(Object.isFrozen(obj));
  for(const k of ['realMoneyEnabled','conversionAuthorized','transferAuthorized','paymentAuthorized','persistenceEnabled'])assert.equal(r[k],false);
  for(const k of ['reserveVerified','redemptionAuthorized'])assert.equal(r.stable[k],false);
  for(const k of ['issuanceAuthorized','marketPriceVerified'])assert.equal(r.variable[k],false);
});
