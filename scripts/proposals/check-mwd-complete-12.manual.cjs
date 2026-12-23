'use strict';
if(process.argv.length!==3||process.argv[2]!=='MWD_COMPLETE_12_AUTHORIZED')process.exit(2);
const assert=require('node:assert/strict');
const {reviewCompleteReconciliation:review}=require('./mwd-remittance-complete-reconciliation.manual.cjs');
const id='demo-aaaaaaaaaaaaaaaa', beneficiary='demo-bbbbbbbbbbbbbbbb', now=1800000000000;
const quote={mode:'SYNTHETIC',sourceCountry:'US',destinationCountry:'HN',sourceCurrency:'USD',destinationCurrency:'HNL',principalMinor:'10000',feeMinor:'200',totalMinor:'10200',destinationMinor:'250000',expiresAtMs:now+60000};
const event=(n,to)=>({mode:'SYNTHETIC',eventId:'demo-'+String(n).padStart(16,'0'),orderId:id,to,atMs:now+n*1000});
const order={mode:'SYNTHETIC',orderId:id,beneficiaryRef:beneficiary,quote,createdAtMs:now,events:[event(1,'CONFIRMED'),event(2,'SIMULATED_PAID')]};
const payout={mode:'SYNTHETIC',payoutRef:'demo-cccccccccccccccc',orderId:id,beneficiaryRef:beneficiary,currency:'HNL',amountMinor:'250000'};

const funding={mode:'SYNTHETIC',fundingRef:'demo-eeeeeeeeeeeeeeee',orderId:id,currency:'USD',amountMinor:'10200'};
const refund={mode:'SYNTHETIC',refundRef:'demo-ffffffffffffffff',orderId:id,currency:'USD',amountMinor:'10200'};
const batch={mode:'SYNTHETIC',policy:'FIXTURE_FULL_CHARGE',orders:[{...order,events:[...order.events,event(3,'SIMULATED_REFUNDED')]}],funding:[funding],payouts:[payout],refunds:[refund]};
const cases=[
()=>assert.equal(review(batch).historicalRecordsMatched,true),
()=>assert.equal(review({...batch,funding:[]}).historicalRecordsMatched,false),
()=>assert.equal(review({...batch,payouts:[]}).historicalRecordsMatched,false),
()=>assert.equal(review({...batch,refunds:[]}).historicalRecordsMatched,false),
()=>assert.equal(review(batch).usdNetReportedMinor,'0'),
()=>assert.equal(review(batch).hnlHistoricalPayoutMinor,'250000'),
()=>assert.equal(review({...batch,refunds:[{...refund,amountMinor:'10300'}]}).usdNetReportedMinor,'-100'),
()=>assert.throws(()=>review({...batch,mode:'LIVE'})),
()=>assert.throws(()=>review({...batch,policy:'LIVE'})),
()=>assert.throws(()=>review({...batch,refunds:[refund,refund]})),
()=>assert.throws(()=>review({...batch,orders:Array(1)})),
()=>{const r=review(batch);for(const k of ['hnlRecoveryVerified','refundPolicyVerified','fxVerified','providerVerified','settlementAuthorized','refundAuthorized'])assert.equal(r[k],false);}
];
assert.equal(cases.length,12);
cases.forEach((fn,i)=>{fn();console.log('PASS C'+String(i+1).padStart(2,'0'));});
console.log('PASS 12 synthetic complete reconciliation checks only.');
