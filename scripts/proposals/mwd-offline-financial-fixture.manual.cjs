'use strict';
// Fresh synthetic fixture per invocation; never connected to a financial account.
function createDemoFixture(){
const id='demo-aaaaaaaaaaaaaaaa', beneficiary='demo-bbbbbbbbbbbbbbbb', now=1800000000000;
const quote={mode:'SYNTHETIC',sourceCountry:'US',destinationCountry:'HN',sourceCurrency:'USD',destinationCurrency:'HNL',principalMinor:'10000',feeMinor:'200',totalMinor:'10200',destinationMinor:'250000',expiresAtMs:now+60000};
const event=(n,to)=>({mode:'SYNTHETIC',eventId:'demo-'+String(n).padStart(16,'0'),orderId:id,to,atMs:now+n*1000});
const order={mode:'SYNTHETIC',orderId:id,beneficiaryRef:beneficiary,quote,createdAtMs:now,events:[event(1,'CONFIRMED'),event(2,'SIMULATED_PAID')]};
const payout={mode:'SYNTHETIC',payoutRef:'demo-cccccccccccccccc',orderId:id,beneficiaryRef:beneficiary,currency:'HNL',amountMinor:'250000'};

const funding={mode:'SYNTHETIC',fundingRef:'demo-eeeeeeeeeeeeeeee',orderId:id,currency:'USD',amountMinor:'10200'};
const refund={mode:'SYNTHETIC',refundRef:'demo-ffffffffffffffff',orderId:id,currency:'USD',amountMinor:'10200'};
const batch={mode:'SYNTHETIC',policy:'FIXTURE_FULL_CHARGE',orders:[{...order,events:[...order.events,event(3,'SIMULATED_REFUNDED')]}],funding:[funding],payouts:[payout],refunds:[refund]};

return {mode:'SYNTHETIC',remittance:batch,stable:{mode:'SYNTHETIC',action:'REQUEST',amountUsdMinor:'1000',before:{mode:'SYNTHETIC',outstandingUsdMinor:'100000',eligibleReserveUsdMinor:'110000',pendingRedemptionUsdMinor:'0'}},variable:{mode:'SYNTHETIC',action:'RESERVE',units:'100',before:{mode:'SYNTHETIC',maxUnits:'10000',issuedUnits:'0',reservedUnits:'0'}}};
}
module.exports=Object.freeze({createDemoFixture});
