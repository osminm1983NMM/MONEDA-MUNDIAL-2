'use strict';
// Manual synthetic cases only; do not execute without owner authorization.
if(process.argv.length!==3||process.argv[2]!=='MWD_ASSET_16_AUTHORIZED')process.exit(2);
const assert=require('node:assert/strict');
const {reviewAllocation:a}=require('./mwd-variable-allocation-transition.manual.cjs');
const {reviewRedemptionTransition:r}=require('./mwd-stable-redemption-transition.manual.cjs');
const mode='SYNTHETIC';
const v={mode,before:{mode,maxUnits:'5000000000',issuedUnits:'0',reservedUnits:'100'},action:'RESERVE',units:'50'};
const s={mode,before:{mode,outstandingUsdMinor:'1000',eligibleReserveUsdMinor:'1000',pendingRedemptionUsdMinor:'100'},action:'REQUEST',amountUsdMinor:'50'};
const cases=[
()=>assert.equal(a(v).after.reservedUnits,'150'),
()=>assert.equal(a({...v,action:'RELEASE'}).after.reservedUnits,'50'),
()=>assert.throws(()=>a({...v,units:'5000000000'})),
()=>assert.throws(()=>a({...v,action:'RELEASE',units:'101'})),
()=>assert.throws(()=>a({...v,action:'MINT'})),
()=>assert.throws(()=>a({...v,units:'0'})),
()=>assert.throws(()=>a({...v,mode:'LIVE'})),
()=>{const x=a(v);assert.equal(x.after.issuedUnits,'0');assert.equal(x.issuanceAuthorized,false);assert.equal(x.transferAuthorized,false);},
()=>assert.equal(r(s).after.pendingRedemptionUsdMinor,'150'),
()=>assert.equal(r({...s,action:'CANCEL'}).after.pendingRedemptionUsdMinor,'50'),
()=>{const x=r({...s,action:'SIMULATE_SETTLEMENT'});assert.equal(x.after.outstandingUsdMinor,'950');assert.equal(x.after.eligibleReserveUsdMinor,'950');assert.equal(x.after.pendingRedemptionUsdMinor,'50');},
()=>assert.throws(()=>r({...s,amountUsdMinor:'901'})),
()=>assert.throws(()=>r({...s,action:'CANCEL',amountUsdMinor:'101'})),
()=>assert.throws(()=>r({...s,action:'SIMULATE_SETTLEMENT',before:{...s.before,eligibleReserveUsdMinor:'999'}})),
()=>assert.throws(()=>r({...s,action:'SIMULATE_SETTLEMENT',amountUsdMinor:'101'})),
()=>{const x=r(s);for(const k of ['reserveVerified','redemptionAuthorized','paymentAuthorized','tokenBurnAuthorized'])assert.equal(x[k],false);}
];
assert.equal(cases.length,16);
cases.forEach((fn,i)=>{fn();console.log('PASS A'+String(i+1).padStart(2,'0'));});
console.log('PASS 16 synthetic asset transition checks only.');
