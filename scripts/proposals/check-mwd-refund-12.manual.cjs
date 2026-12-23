'use strict';
if(process.argv.length!==3||process.argv[2]!=='MWD_REFUND_12_AUTHORIZED')process.exit(2);
const assert=require('node:assert/strict');
const {reviewSyntheticRefunds:review}=require('./mwd-remittance-refund-reconciliation.manual.cjs');
const id='demo-aaaaaaaaaaaaaaaa', beneficiary='demo-bbbbbbbbbbbbbbbb', now=1800000000000;
const quote={mode:'SYNTHETIC',sourceCountry:'US',destinationCountry:'HN',sourceCurrency:'USD',destinationCurrency:'HNL',principalMinor:'10000',feeMinor:'200',totalMinor:'10200',destinationMinor:'250000',expiresAtMs:now+60000};
const event=(n,to)=>({mode:'SYNTHETIC',eventId:'demo-'+String(n).padStart(16,'0'),orderId:id,to,atMs:now+n*1000});
const order={mode:'SYNTHETIC',orderId:id,beneficiaryRef:beneficiary,quote,createdAtMs:now,events:[event(1,'CONFIRMED'),event(2,'SIMULATED_PAID')]};
const payout={mode:'SYNTHETIC',payoutRef:'demo-cccccccccccccccc',orderId:id,beneficiaryRef:beneficiary,currency:'HNL',amountMinor:'250000'};

const refunded={...order,events:[...order.events,event(3,'SIMULATED_REFUNDED')]};
const refund={mode:'SYNTHETIC',refundRef:'demo-eeeeeeeeeeeeeeee',orderId:id,currency:'USD',amountMinor:'10200'};
const batch={mode:'SYNTHETIC',policy:'FIXTURE_FULL_CHARGE',orders:[refunded],refunds:[refund]};
const cases=[
()=>assert.equal(review(batch).fixtureRefundsMatched,true),
()=>assert.equal(review({...batch,refunds:[]}).exceptions[0].code,'MISSING_REFUND'),
()=>assert.equal(review({...batch,refunds:[{...refund,amountMinor:'10199'}]}).exceptions[0].code,'REFUND_AMOUNT_MISMATCH'),
()=>assert.throws(()=>review({...batch,refunds:[refund,refund]})),
()=>assert.equal(review({...batch,refunds:[refund,{...refund,refundRef:'demo-ffffffffffffffff'}]}).exceptions[0].code,'MULTIPLE_REFUNDS'),
()=>assert.equal(review({...batch,orders:[]}).exceptions[0].code,'UNKNOWN_ORDER'),
()=>assert.equal(review({...batch,orders:[order]}).exceptions[0].code,'REFUND_STATE_MISMATCH'),
()=>assert.throws(()=>review({...batch,refunds:[{...refund,currency:'HNL'}]})),
()=>assert.throws(()=>review({...batch,policy:'LIVE'})),
()=>assert.throws(()=>review({...batch,orders:[refunded,refunded]})),
()=>assert.equal(review({...batch,refunds:[{...refund,amountMinor:'10300'}]}).differenceMinor,'100'),
()=>{const r=review(batch);for(const k of ['refundPolicyVerified','providerVerified','refundAuthorized','settlementAuthorized'])assert.equal(r[k],false);}
];
assert.equal(cases.length,12);
cases.forEach((fn,i)=>{fn();console.log('PASS R'+String(i+1).padStart(2,'0'));});
console.log('PASS 12 synthetic refund checks only.');
