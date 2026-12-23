'use strict';
if(process.argv.length!==3||process.argv[2]!=='MWD_OFFLINE_DEMO_AUTHORIZED')process.exit(2);
const assert=require('node:assert/strict');
const {buildDemoView}=require('./mwd-offline-financial-demo.manual.cjs');
const {createDemoFixture}=require('./mwd-offline-financial-fixture.manual.cjs');
const fresh=()=>createDemoFixture();
const cases=[
()=>assert.equal(buildDemoView(fresh()).remittance.historicalRecordsMatched,true),
()=>assert.equal(buildDemoView(fresh()).remittance.usdNetMinor,'0'),
()=>assert.equal(buildDemoView(fresh()).remittance.hnlHistoricalPayoutMinor,'250000'),
()=>assert.equal(buildDemoView(fresh()).stable.arithmeticCovered,true),
()=>assert.equal(buildDemoView(fresh()).stable.pendingRedemptionUsdMinor,'1000'),
()=>assert.equal(buildDemoView(fresh()).variable.issuedUnits,'0'),
()=>assert.equal(buildDemoView(fresh()).variable.reservedUnits,'100'),
()=>{const r=buildDemoView(fresh());for(const k of ['networkEnabled','persistenceEnabled','realMoneyEnabled','settlementAuthorized','issuanceAuthorized','redemptionAuthorized'])assert.equal(r[k],false);},
()=>assert.throws(()=>buildDemoView({...fresh(),mode:'LIVE'})),
()=>{const f=fresh();f.stable.mode='LIVE';assert.throws(()=>buildDemoView(f));},
()=>{const f=fresh();f.variable.mode='LIVE';assert.throws(()=>buildDemoView(f));},
()=>{const f=fresh();f.remittance.mode='LIVE';assert.throws(()=>buildDemoView(f));}
];
cases.forEach((fn,i)=>{fn();console.log('PASS V'+String(i+1).padStart(2,'0'));});
console.log('PASS 12 synthetic offline demo adapter checks only.');
