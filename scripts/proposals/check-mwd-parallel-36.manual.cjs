'use strict';
// Manual synthetic checks only. Do not execute without owner authorization.
if (process.argv.length !== 3 || process.argv[2] !== 'MWD_PARALLEL_36_SYNTHETIC_AUTHORIZED') {
  console.error('Explicit owner authorization required; no checks executed.');
  process.exit(2);
}
const assert = require('node:assert/strict');
const {reviewRemittanceQuote,reviewVariableSupply,reviewStableReserve} = require('./mwd-parallel-financial-boundaries.manual.cjs');
const now = 1800000000000;
const q = {mode:'SYNTHETIC',sourceCountry:'US',destinationCountry:'HN',sourceCurrency:'USD',
  destinationCurrency:'HNL',principalMinor:'10000',feeMinor:'200',totalMinor:'10200',
  destinationMinor:'250000',expiresAtMs:now+60000};
const v = {mode:'SYNTHETIC',maxUnits:'5000000000',issuedUnits:'10',reservedUnits:'20'};
const s = {mode:'SYNTHETIC',outstandingUsdMinor:'10000',eligibleReserveUsdMinor:'10000',pendingRedemptionUsdMinor:'1000'};
const checks = [
  ['R01 valid synthetic quote',()=>assert.equal(reviewRemittanceQuote(q,now).totalMinor,'10200')],
  ['R02 no settlement or verified FX',()=>{const r=reviewRemittanceQuote(q,now);assert.equal(r.settlementAuthorized,false);assert.equal(r.fxRateVerified,false);}],
  ['R03 zero fee allowed',()=>assert.equal(reviewRemittanceQuote({...q,feeMinor:'0',totalMinor:'10000'},now).feeMinor,'0')],
  ['R04 inconsistent total rejected',()=>assert.throws(()=>reviewRemittanceQuote({...q,totalMinor:'10201'},now))],
  ['R05 negative fee rejected',()=>assert.throws(()=>reviewRemittanceQuote({...q,feeMinor:'-1'},now))],
  ['R06 fractional minor units rejected',()=>assert.throws(()=>reviewRemittanceQuote({...q,principalMinor:'10.5'},now))],
  ['R07 numerical rather than string rejected',()=>assert.throws(()=>reviewRemittanceQuote({...q,principalMinor:10000},now))],
  ['R08 expired quote rejected',()=>assert.throws(()=>reviewRemittanceQuote({...q,expiresAtMs:now},now))],
  ['R09 excessive validity rejected',()=>assert.throws(()=>reviewRemittanceQuote({...q,expiresAtMs:now+900001},now))],
  ['R10 unsupported corridor rejected',()=>assert.throws(()=>reviewRemittanceQuote({...q,destinationCountry:'XX'},now))],
  ['R11 cross-track token rejected',()=>assert.throws(()=>reviewRemittanceQuote({...q,sourceCurrency:'COIN'},now))],
  ['R12 real mode rejected',()=>assert.throws(()=>reviewRemittanceQuote({...q,mode:'LIVE'},now))],
  ['R13 upper boundary accepted',()=>assert.equal(reviewRemittanceQuote({...q,principalMinor:'100000000',feeMinor:'0',totalMinor:'100000000'},now).totalMinor,'100000000')],
  ['R14 excessive amount rejected',()=>assert.throws(()=>reviewRemittanceQuote({...q,principalMinor:'100000001'},now))],
  ['R15 extra instruction rejected',()=>assert.throws(()=>reviewRemittanceQuote({...q,forceSettlement:true},now))],
  ['R16 zero destination rejected',()=>assert.throws(()=>reviewRemittanceQuote({...q,destinationMinor:'0'},now))],
  ['V01 hypothetical supply arithmetic',()=>assert.equal(reviewVariableSupply(v).unallocatedUnits,'4999999970')],
  ['V02 no issuance or market price approval',()=>{const r=reviewVariableSupply(v);assert.equal(r.issuanceAuthorized,false);assert.equal(r.marketPriceVerified,false);}],
  ['V03 exact ceiling accepted',()=>assert.equal(reviewVariableSupply({...v,maxUnits:'30'}).unallocatedUnits,'0')],
  ['V04 ceiling exceeded rejected',()=>assert.throws(()=>reviewVariableSupply({...v,maxUnits:'29'}))],
  ['V05 zero ceiling rejected',()=>assert.throws(()=>reviewVariableSupply({...v,maxUnits:'0'}))],
  ['V06 negative issued rejected',()=>assert.throws(()=>reviewVariableSupply({...v,issuedUnits:'-1'}))],
  ['V07 decimal units rejected',()=>assert.throws(()=>reviewVariableSupply({...v,reservedUnits:'1.2'}))],
  ['V08 large integer exact arithmetic',()=>assert.equal(reviewVariableSupply({...v,maxUnits:'999999999999999999999999999999'}).unallocatedUnits,'999999999999999999999999999969')],
  ['V09 real issuance rejected',()=>assert.throws(()=>reviewVariableSupply({...v,mode:'LIVE'}))],
  ['V10 unexpected price rejected',()=>assert.throws(()=>reviewVariableSupply({...v,price:'1'}))],
  ['S01 equal synthetic coverage',()=>assert.equal(reviewStableReserve(s).arithmeticCovered,true)],
  ['S02 no reserve or issuance or redemption approval',()=>{const r=reviewStableReserve(s);assert.equal(r.reserveVerified,false);assert.equal(r.issuanceAuthorized,false);assert.equal(r.redemptionAuthorized,false);}],
  ['S03 shortfall calculated',()=>assert.equal(reviewStableReserve({...s,eligibleReserveUsdMinor:'9000'}).shortfallUsdMinor,'1000')],
  ['S04 shortfall not covered',()=>assert.equal(reviewStableReserve({...s,eligibleReserveUsdMinor:'9999'}).arithmeticCovered,false)],
  ['S05 pending redemption still outstanding',()=>assert.equal(reviewStableReserve({...s,pendingRedemptionUsdMinor:'10000',eligibleReserveUsdMinor:'9000'}).shortfallUsdMinor,'1000')],
  ['S06 excessive pending redemption rejected',()=>assert.throws(()=>reviewStableReserve({...s,pendingRedemptionUsdMinor:'10001'}))],
  ['S07 negative reserve rejected',()=>assert.throws(()=>reviewStableReserve({...s,eligibleReserveUsdMinor:'-1'}))],
  ['S08 zero liabilities accepted',()=>assert.equal(reviewStableReserve({...s,outstandingUsdMinor:'0',eligibleReserveUsdMinor:'0',pendingRedemptionUsdMinor:'0'}).arithmeticCovered,true)],
  ['S09 live reserve claim rejected',()=>assert.throws(()=>reviewStableReserve({...s,mode:'LIVE'}))],
  ['S10 cross-track payload rejected',()=>assert.throws(()=>reviewStableReserve(v))]
];
assert.equal(checks.length,36);
let passed=0;
for (const [name, check] of checks) { check(); passed++; console.log('PASS '+name); }
console.log('PASS '+passed+' synthetic checks only; no network, funds, reserve verification, real issuance or settlement.');
