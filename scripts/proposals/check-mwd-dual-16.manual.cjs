'use strict';
if(process.argv.length!==3||process.argv[2]!=='MWD_DUAL_16_AUTHORIZED')process.exit(2);
const assert=require('node:assert/strict');
const {reviewDualReconciliation:review}=require('./mwd-remittance-dual-reconciliation.manual.cjs');
const id='demo-aaaaaaaaaaaaaaaa', beneficiary='demo-bbbbbbbbbbbbbbbb', now=1800000000000;
const quote={mode:'SYNTHETIC',sourceCountry:'US',destinationCountry:'HN',sourceCurrency:'USD',destinationCurrency:'HNL',principalMinor:'10000',feeMinor:'200',totalMinor:'10200',destinationMinor:'250000',expiresAtMs:now+60000};
const event=(n,to)=>({mode:'SYNTHETIC',eventId:'demo-'+String(n).padStart(16,'0'),orderId:id,to,atMs:now+n*1000});
const order={mode:'SYNTHETIC',orderId:id,beneficiaryRef:beneficiary,quote,createdAtMs:now,events:[event(1,'CONFIRMED'),event(2,'SIMULATED_PAID')]};
const payout={mode:'SYNTHETIC',payoutRef:'demo-cccccccccccccccc',orderId:id,beneficiaryRef:beneficiary,currency:'HNL',amountMinor:'250000'};

const funding={mode:'SYNTHETIC',fundingRef:'demo-eeeeeeeeeeeeeeee',orderId:id,currency:'USD',amountMinor:'10200'};
const batch={mode:'SYNTHETIC',orders:[order],funding:[funding],payouts:[payout]};
const cases=[
()=>assert.equal(review(batch).historicalLegsMatched,true),
()=>assert.equal(review({...batch,funding:[]}).usd.exceptions[0].code,'MISSING_FUNDING'),
()=>assert.equal(review({...batch,payouts:[]}).hnl.exceptions[0].code,'MISSING_PAYOUT'),
()=>assert.equal(review({...batch,funding:[{...funding,amountMinor:'10199'}]}).usd.exceptions[0].code,'FUNDING_AMOUNT_MISMATCH'),
()=>assert.equal(review({...batch,payouts:[{...payout,amountMinor:'249999'}]}).historicalLegsMatched,false),
()=>assert.throws(()=>review({...batch,funding:[funding,funding]})),
()=>assert.equal(review({...batch,funding:[funding,{...funding,fundingRef:'demo-ffffffffffffffff'}]}).usd.exceptions[0].code,'MULTIPLE_FUNDING'),
()=>assert.equal(review({...batch,orders:[]}).usd.exceptions[0].code,'UNKNOWN_ORDER'),
()=>assert.throws(()=>review({...batch,funding:[{...funding,currency:'HNL'}]})),
()=>assert.throws(()=>review({...batch,mode:'LIVE'})),
()=>assert.throws(()=>review({...batch,orders:Array(1)})),
()=>assert.throws(()=>review({...batch,funding:[{...funding,get amountMinor(){throw Error('getter');}}]})),
()=>assert.equal(review({...batch,orders:[{...order,events:[]}]}).usd.exceptions[0].code,'FUNDING_STATE_REVIEW'),
()=>assert.equal(review({...batch,orders:[{...order,events:[...order.events,event(3,'SIMULATED_REFUNDED')]}]}).refundReconciled,false),
()=>{const r=review(batch);assert.equal(r.usd.matchedMinor,'10200');assert.equal(r.hnl.matchedMinor,'250000');},
()=>{const r=review(batch);for(const k of ['refundReconciled','fxVerified','providerVerified','settlementAuthorized'])assert.equal(r[k],false);}
];
assert.equal(cases.length,16);
cases.forEach((fn,i)=>{fn();console.log('PASS D'+String(i+1).padStart(2,'0'));});
console.log('PASS 16 synthetic dual reconciliation checks only.');
