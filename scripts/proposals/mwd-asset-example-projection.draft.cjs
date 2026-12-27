'use strict';
// Future DEMO selector projections; no transport, wallets, price feeds, real supply or funds.
// Reuse established integer models. Only named hard-coded fixtures are accepted.
const {reviewStableReserve,reviewVariableSupply}=require('./mwd-parallel-financial-boundaries.manual.cjs');
const {reviewRedemptionTransition}=require('./mwd-stable-redemption-transition.manual.cjs');
const {reviewAllocation}=require('./mwd-variable-allocation-transition.manual.cjs');
const mode='SYNTHETIC';
const STABLE_EXAMPLES=Object.freeze(['request','shortfall','cancellation','settlement']);
const VARIABLE_EXAMPLES=Object.freeze(['reserve','ceiling','overlimit','release']);
function requireExample(ok){if(!ok)throw Error('Unsafe fixed asset example');}
function amount(value){return typeof value==='string'&&/^(0|[1-9][0-9]{0,29})$/.test(value);}
function stableRecord(outstandingUsdMinor,eligibleReserveUsdMinor,pendingRedemptionUsdMinor){
 return Object.freeze({mode,outstandingUsdMinor,eligibleReserveUsdMinor,pendingRedemptionUsdMinor});
}
function variableRecord(maxUnits,issuedUnits,reservedUnits){
 return Object.freeze({mode,maxUnits,issuedUnits,reservedUnits});
}
function stableView(record){
 const r=reviewStableReserve(record);
 requireExample(r.mode===mode&&r.track==='STABLE_ASSET'&&r.reserveVerified===false&&r.issuanceAuthorized===false&&
  r.redemptionAuthorized===false&&typeof r.arithmeticCovered==='boolean'&&amount(r.shortfallUsdMinor));
 return Object.freeze({outstandingUsdMinor:record.outstandingUsdMinor,eligibleReserveUsdMinor:record.eligibleReserveUsdMinor,
  pendingRedemptionUsdMinor:record.pendingRedemptionUsdMinor,arithmeticCovered:r.arithmeticCovered,shortfallUsdMinor:r.shortfallUsdMinor});
}
function variableView(record){
 const r=reviewVariableSupply(record);
 requireExample(r.mode===mode&&r.track==='VARIABLE_ASSET'&&r.issuanceAuthorized===false&&r.marketPriceVerified===false&&amount(r.unallocatedUnits));
 requireExample(BigInt(record.issuedUnits)+BigInt(record.reservedUnits)+BigInt(r.unallocatedUnits)===BigInt(record.maxUnits));
 return Object.freeze({maxUnits:record.maxUnits,issuedUnits:record.issuedUnits,reservedUnits:record.reservedUnits,unallocatedUnits:r.unallocatedUnits});
}
function expectRejected(fn,reason){
 try{fn();}catch(error){if(error instanceof Error&&error.message===reason)return;throw error;}
 throw Error('Unsafe: expected model rejection did not occur');
}
function projectStableAssetExample(example='request'){
 requireExample(STABLE_EXAMPLES.includes(example));
 const fixtures={
  request:{before:stableRecord('100000','110000','0'),action:'REQUEST',amount:'1000',
   expected:['100000','110000','1000','0'],blocked:false},
  shortfall:{before:stableRecord('100000','80000','10000'),action:'SIMULATE_SETTLEMENT',amount:'1000',
   expected:['100000','80000','10000','20000'],blocked:true},
  cancellation:{before:stableRecord('100000','80000','11000'),action:'CANCEL',amount:'5000',
   expected:['100000','80000','6000','20000'],blocked:false},
  settlement:{before:stableRecord('100000','120000','10000'),action:'SIMULATE_SETTLEMENT',amount:'2500',
   expected:['97500','117500','7500','0'],blocked:false}
 };
 const f=fixtures[example],before=stableView(f.before);
 let after;
 if(f.blocked){
  expectRejected(()=>reviewRedemptionTransition({mode,before:f.before,action:f.action,amountUsdMinor:f.amount}),'settlement blocked');
  after=stableView(f.before);
 }else{
  const r=reviewRedemptionTransition({mode,before:f.before,action:f.action,amountUsdMinor:f.amount});
  requireExample(r.mode===mode&&r.reserveVerified===false&&r.redemptionAuthorized===false&&r.paymentAuthorized===false&&r.tokenBurnAuthorized===false);
  after=stableView(r.after);
 }
 const observed=[after.outstandingUsdMinor,after.eligibleReserveUsdMinor,after.pendingRedemptionUsdMinor,after.shortfallUsdMinor];
 requireExample(observed.every((v,i)=>v===f.expected[i]));
 if(f.action==='REQUEST'||f.action==='CANCEL'||f.blocked){
  requireExample(before.outstandingUsdMinor===after.outstandingUsdMinor&&before.eligibleReserveUsdMinor===after.eligibleReserveUsdMinor);
 }else{
  // Only the modeled settlement decreases both fictional liabilities and reserve equally.
  requireExample(BigInt(before.outstandingUsdMinor)-BigInt(after.outstandingUsdMinor)===BigInt(f.amount)&&
   BigInt(before.eligibleReserveUsdMinor)-BigInt(after.eligibleReserveUsdMinor)===BigInt(f.amount)&&
   BigInt(before.pendingRedemptionUsdMinor)-BigInt(after.pendingRedemptionUsdMinor)===BigInt(f.amount));
 }
 return Object.freeze({mode,example,action:f.action,exampleAmountUsdMinor:f.amount,before,after,
  blockedByModel:f.blocked,actualReservesVerified:false,reserveVerified:false,issuanceAuthorized:false,
  redemptionAuthorized:false,paymentAuthorized:false,tokenBurnAuthorized:false,executed:false,
  remittanceEffectsAuthorized:false,realMoney:false});
}
function projectVariableAssetExample(example='reserve'){
 requireExample(VARIABLE_EXAMPLES.includes(example));
 const fixtures={
  reserve:{before:variableRecord('10000','0','0'),action:'RESERVE',units:'100',expected:['100','9900'],blocked:false},
  ceiling:{before:variableRecord('10000','7000','2500'),action:'RESERVE',units:'500',expected:['3000','0'],blocked:false},
  overlimit:{before:variableRecord('10000','7000','3000'),action:'RESERVE',units:'1',expected:['3000','0'],blocked:true},
  release:{before:variableRecord('10000','7000','3000'),action:'RELEASE',units:'750',expected:['2250','750'],blocked:false}
 };
 const f=fixtures[example],before=variableView(f.before);
 let after;
 if(f.blocked){
  expectRejected(()=>reviewAllocation({mode,before:f.before,action:f.action,units:f.units}),'allocation ceiling');
  after=variableView(f.before);
 }else{
  const r=reviewAllocation({mode,before:f.before,action:f.action,units:f.units});
  requireExample(r.mode===mode&&r.issuanceAuthorized===false&&r.transferAuthorized===false&&r.marketPriceVerified===false);
  after=variableView(r.after);
 }
 requireExample(after.reservedUnits===f.expected[0]&&after.unallocatedUnits===f.expected[1]&&
  before.issuedUnits===after.issuedUnits&&before.maxUnits===after.maxUnits);
 return Object.freeze({mode,example,action:f.action,exampleUnits:f.units,before,after,blockedByModel:f.blocked,
  actualSupplyVerified:false,issuanceAuthorized:false,transferAuthorized:false,marketPriceVerified:false,
  executed:false,remittanceEffectsAuthorized:false,realMoney:false});
}
module.exports=Object.freeze({STABLE_EXAMPLES,VARIABLE_EXAMPLES,projectStableAssetExample,projectVariableAssetExample});
