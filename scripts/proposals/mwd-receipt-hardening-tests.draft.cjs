'use strict';
// Draft, not wired to CI. Explicit approval required before execution.
if(process.argv[2]!=='MWD_RECEIPT_HARDENING_AUTHORIZED') throw Error('Approval required');
const assert=require('node:assert/strict');
const {emptyReceiptSession,saveSessionReceipt}=require('./mwd-remittance-receipt-session-hardened.draft.cjs');
const fixture=(p=100n)=>({mode:'SYNTHETIC',orderId:'demo-order000000000000',status:'CONFIRMED',sourceCurrency:'USD',destinationCurrency:'HNL',principalMinor:String(p),feeMinor:'200',totalMinor:String(p+200n),destinationMinor:String(p*25n),uniqueEvents:1,lastEventAtMs:2000,settlementAuthorized:false,refundAuthorized:false,providerVerified:false});
const cases=[
 ['minimum',fixture(100n),'SAVED'],
 ['maximum',fixture(100000n),'SAVED'],
 ['below minimum',fixture(99n),'REJECTED'],
 ['above maximum',fixture(100001n),'REJECTED'],
 ['wrong fee',{...fixture(),feeMinor:'201',totalMinor:'301'},'REJECTED'],
 ['wrong destination',{...fixture(),destinationMinor:'2501'},'REJECTED'],
 ['wrong total',{...fixture(),totalMinor:'301'},'REJECTED'],
 ['real settlement flag',{...fixture(),settlementAuthorized:true},'REJECTED']
];
for(const [name,view,expected] of cases) assert.equal(saveSessionReceipt(emptyReceiptSession(),view).outcome,expected,name);
const saved=saveSessionReceipt(emptyReceiptSession(),fixture());
assert.equal(saveSessionReceipt(saved,fixture()).outcome,'UNCHANGED');
assert.equal(saveSessionReceipt(saved,{...fixture(),status:'SIMULATED_PAID',uniqueEvents:2,lastEventAtMs:2001}).outcome,'UPDATED');
console.log('10/10 synthetic receipt assertions passed');
