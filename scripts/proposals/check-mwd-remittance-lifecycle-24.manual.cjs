'use strict';
// Explicitly authorized manual synthetic checks only.
if(process.argv.length!==3||process.argv[2]!=='MWD_REMITTANCE_LIFECYCLE_24_AUTHORIZED'){
  console.error('Explicit owner authorization required; no checks executed.');process.exit(2);
}
const assert=require('node:assert/strict');
const {simulateOrderHistory:review}=require('./mwd-remittance-order-lifecycle.manual.cjs');
const now=1800000000000, id='demo-aaaaaaaaaaaaaaaa', beneficiary='demo-bbbbbbbbbbbbbbbb';
const quote={mode:'SYNTHETIC',sourceCountry:'US',destinationCountry:'HN',sourceCurrency:'USD',destinationCurrency:'HNL',
 principalMinor:'10000',feeMinor:'200',totalMinor:'10200',destinationMinor:'250000',expiresAtMs:now+60000};
const order={mode:'SYNTHETIC',orderId:id,beneficiaryRef:beneficiary,quote,createdAtMs:now,events:[]};
const event=(n,to,atMs=now+n*1000)=>({mode:'SYNTHETIC',eventId:'demo-'+String(n).padStart(16,'0'),orderId:id,to,atMs});
const confirmed=event(1,'CONFIRMED'), paid=event(2,'SIMULATED_PAID'), refunded=event(3,'SIMULATED_REFUNDED');
const history=(...events)=>review({...order,events});
const cases=[
 ['01 empty history is quoted',()=>assert.equal(history().state,'QUOTED')],
 ['02 confirmation',()=>assert.equal(history(confirmed).state,'CONFIRMED')],
 ['03 simulated payment',()=>assert.equal(history(confirmed,paid).state,'SIMULATED_PAID')],
 ['04 simulated refund',()=>assert.equal(history(confirmed,paid,refunded).state,'SIMULATED_REFUNDED')],
 ['05 cancellation before confirmation',()=>assert.equal(history(event(1,'CANCELLED')).state,'CANCELLED')],
 ['06 cancellation after confirmation',()=>assert.equal(history(confirmed,event(2,'CANCELLED')).state,'CANCELLED')],
 ['07 expiration at deadline',()=>assert.equal(history(event(1,'EXPIRED',quote.expiresAtMs)).state,'EXPIRED')],
 ['08 premature expiration rejected',()=>assert.throws(()=>history(event(1,'EXPIRED')))],
 ['09 late confirmation rejected',()=>assert.throws(()=>history(event(1,'CONFIRMED',quote.expiresAtMs)))],
 ['10 direct payment rejected',()=>assert.throws(()=>history(paid))],
 ['11 direct refund rejected',()=>assert.throws(()=>history(refunded))],
 ['12 payment after cancellation rejected',()=>assert.throws(()=>history(event(1,'CANCELLED'),paid))],
 ['13 refund twice rejected',()=>assert.throws(()=>history(confirmed,paid,refunded,event(4,'SIMULATED_REFUNDED')))],
 ['14 exact replay ignored',()=>assert.equal(history(confirmed,paid,confirmed).uniqueEvents,2)],
 ['15 conflicting replay rejected',()=>assert.throws(()=>history(confirmed,{...confirmed,to:'CANCELLED'}))],
 ['16 foreign order event rejected',()=>assert.throws(()=>history({...confirmed,orderId:beneficiary}))],
 ['17 backwards time rejected',()=>assert.throws(()=>history(confirmed,event(2,'SIMULATED_PAID',now)))],
 ['18 live mode rejected',()=>assert.throws(()=>review({...order,mode:'LIVE'}))],
 ['19 real event rejected',()=>assert.throws(()=>history({...confirmed,mode:'LIVE'}))],
 ['20 invalid beneficiary reference rejected',()=>assert.throws(()=>review({...order,beneficiaryRef:'real-bank-account'}))],
 ['21 excess event count rejected',()=>assert.throws(()=>review({...order,events:Array(33).fill(confirmed)}))],
 ['22 altered quote total rejected',()=>assert.throws(()=>review({...order,quote:{...quote,totalMinor:'10201'}}))],
 ['23 original amounts preserved',()=>{const r=history(confirmed,paid,refunded);assert.equal(r.totalMinor,'10200');assert.equal(r.destinationMinor,'250000');}],
 ['24 no real authority granted',()=>{const r=history(confirmed,paid);assert.equal(r.settlementAuthorized,false);assert.equal(r.refundAuthorized,false);assert.equal(r.providerVerified,false);}]
];
assert.equal(cases.length,24);
for(const [label,check] of cases){check();console.log('PASS R'+label);}
console.log('PASS 24 synthetic order lifecycle checks only; no payment, refund, network or provider validation.');
