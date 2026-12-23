'use strict';
// Manual synthetic fixtures; execution requires explicit owner authorization.
if(process.argv[2]!=='MWD_PAYOUT_12_AUTHORIZED'||process.argv.length!==3)process.exit(2);
const assert=require('node:assert/strict');
const {reviewSyntheticPayoutBatch:review}=require('./mwd-remittance-payout-reconciliation.manual.cjs');
const id='demo-aaaaaaaaaaaaaaaa', beneficiary='demo-bbbbbbbbbbbbbbbb', now=1800000000000;
const quote={mode:'SYNTHETIC',sourceCountry:'US',destinationCountry:'HN',sourceCurrency:'USD',destinationCurrency:'HNL',principalMinor:'10000',feeMinor:'200',totalMinor:'10200',destinationMinor:'250000',expiresAtMs:now+60000};
const event=(n,to)=>({mode:'SYNTHETIC',eventId:'demo-'+String(n).padStart(16,'0'),orderId:id,to,atMs:now+n*1000});
const order={mode:'SYNTHETIC',orderId:id,beneficiaryRef:beneficiary,quote,createdAtMs:now,events:[event(1,'CONFIRMED'),event(2,'SIMULATED_PAID')]};
const payout={mode:'SYNTHETIC',payoutRef:'demo-cccccccccccccccc',orderId:id,beneficiaryRef:beneficiary,currency:'HNL',amountMinor:'250000'};
const batch={mode:'SYNTHETIC',orders:[order],payouts:[payout]};
const cases=[
()=>assert.equal(review(batch).payoutsMatched,true),
()=>assert.equal(review({...batch,payouts:[]}).exceptions[0].code,'MISSING_PAYOUT'),
()=>assert.equal(review({...batch,payouts:[{...payout,amountMinor:'249999'}]}).exceptions[0].code,'AMOUNT_MISMATCH'),
()=>assert.equal(review({...batch,payouts:[{...payout,beneficiaryRef:id}]}).exceptions[0].code,'BENEFICIARY_MISMATCH'),
()=>assert.throws(()=>review({...batch,payouts:[payout,payout]})),
()=>assert.equal(review({...batch,payouts:[payout,{...payout,payoutRef:'demo-dddddddddddddddd'}]}).exceptions[0].code,'MULTIPLE_PAYOUTS'),
()=>assert.equal(review({...batch,orders:[]}).exceptions[0].code,'UNKNOWN_ORDER'),
()=>assert.equal(review({...batch,orders:[{...order,events:[]}]}).exceptions[0].code,'PAYOUT_WITHOUT_PAID_STATE'),
()=>assert.throws(()=>review({...batch,orders:[order,order]})),
()=>assert.throws(()=>review({...batch,payouts:[{...payout,currency:'USD'}]})),
()=>assert.equal(review({...batch,orders:[{...order,events:[...order.events,event(3,'SIMULATED_REFUNDED')]}]}).refundReviewCount,1),
()=>{const r=review(batch);assert.equal(r.settlementAuthorized,false);assert.equal(r.providerVerified,false);assert.equal(r.usdFundingReconciled,false);assert.equal(r.refundReconciled,false);}
];
assert.equal(cases.length,12);
cases.forEach((fn,i)=>{fn();console.log('PASS P'+String(i+1).padStart(2,'0'));});
console.log('PASS 12 synthetic payout checks only.');
