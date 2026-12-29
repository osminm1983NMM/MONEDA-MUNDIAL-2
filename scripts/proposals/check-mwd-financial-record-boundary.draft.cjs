'use strict';
// Inactive proposal: twelve local synthetic checks for strict record snapshots.
// No tests run on import. Separate owner authorization required before invocation.
const assert=require('node:assert/strict');
const {reviewRemittanceQuote,reviewVariableSupply,reviewStableReserve}=require('./mwd-parallel-financial-boundaries.manual.cjs');
const AUTH='MWD_FINANCIAL_RECORD_BOUNDARY_CHECKS_AUTHORIZED';

function main(){
 if(process.argv.length!==3||process.argv[2]!==AUTH)throw Error('Separate approval required');
 let checks=0;
 function pass(name,fn){fn();checks++;console.log('PASS '+String(checks).padStart(2,'0')+': '+name);}
 const cases=[
  {name:'remittance',key:'principalMinor',fixture:{mode:'SYNTHETIC',sourceCountry:'US',destinationCountry:'HN',
    sourceCurrency:'USD',destinationCurrency:'HNL',principalMinor:'10000',feeMinor:'200',totalMinor:'10200',
    destinationMinor:'250000',expiresAtMs:61000},review:x=>reviewRemittanceQuote(x,1000),
    verify:r=>{assert.equal(r.totalMinor,'10200');assert.equal(r.destinationMinor,'250000');assert.equal(r.settlementAuthorized,false);assert.equal(r.fxRateVerified,false);}},
  {name:'stable',key:'eligibleReserveUsdMinor',fixture:{mode:'SYNTHETIC',outstandingUsdMinor:'100000',
    eligibleReserveUsdMinor:'120000',pendingRedemptionUsdMinor:'10000'},review:reviewStableReserve,
    verify:r=>{assert.equal(r.arithmeticCovered,true);assert.equal(r.shortfallUsdMinor,'0');assert.equal(r.reserveVerified,false);assert.equal(r.issuanceAuthorized,false);assert.equal(r.redemptionAuthorized,false);}},
  {name:'variable',key:'reservedUnits',fixture:{mode:'SYNTHETIC',maxUnits:'10000',issuedUnits:'7000',reservedUnits:'2500'},
    review:reviewVariableSupply,verify:r=>{assert.equal(r.unallocatedUnits,'500');assert.equal(r.issuanceAuthorized,false);assert.equal(r.marketPriceVerified,false);}}
 ];
 for(const c of cases){
  pass(c.name+' accepts exact frozen synthetic record without authorization',()=>{
   const result=c.review(Object.freeze({...c.fixture}));assert.equal(result.mode,'SYNTHETIC');c.verify(result);
  });
  pass(c.name+' rejects accessor without invoking it',()=>{
   let reads=0;const input={...c.fixture};
   Object.defineProperty(input,c.key,{enumerable:true,get(){reads++;return c.fixture[c.key];}});
   assert.throws(()=>c.review(input),TypeError);assert.equal(reads,0);
  });
  pass(c.name+' rejects hidden extra field',()=>{
   const input={...c.fixture};Object.defineProperty(input,'unreviewed',{value:true,enumerable:false});
   assert.throws(()=>c.review(input),TypeError);
   const symbolic={...c.fixture,[Symbol('unreviewed')]:true};assert.throws(()=>c.review(symbolic),TypeError);
  });
  pass(c.name+' rejects non-enumerable required financial field',()=>{
   const input={...c.fixture};Object.defineProperty(input,c.key,{value:c.fixture[c.key],enumerable:false});
   assert.throws(()=>c.review(input),TypeError);
  });
 }
 assert.equal(checks,12);
 console.log('MWD_FINANCIAL_RECORD_BOUNDARY_OK: 12/12 synthetic checks; no real money');
}
if(require.main===module){
 try{main();}catch(error){console.error('MWD_FINANCIAL_RECORD_BOUNDARY_NOT_ACCEPTED');process.exitCode=1;}
}
