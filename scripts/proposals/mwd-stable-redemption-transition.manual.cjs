'use strict';
// Synthetic reserve redemption lifecycle; no custody, payment, token burn or database writes.
const {reviewStableReserve}=require('./mwd-parallel-financial-boundaries.manual.cjs');
function reviewRedemptionTransition(input){
  const fields=['mode','before','action','amountUsdMinor'];
  if(!input||Object.getPrototypeOf(input)!==Object.prototype||Reflect.ownKeys(input).length!==fields.length||
    !fields.every(k=>Object.hasOwn(input,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(input,k),'value')))
    throw new TypeError('invalid transition record');
  if(input.mode!=='SYNTHETIC'||typeof input.amountUsdMinor!=='string'||!/^[1-9][0-9]{0,8}$/.test(input.amountUsdMinor))
    throw new Error('synthetic positive integer amount required');
  const before=input.before;
  if(!before||Object.getPrototypeOf(before)!==Object.prototype||
    Reflect.ownKeys(before).length!==4||
    !['mode','outstandingUsdMinor','eligibleReserveUsdMinor','pendingRedemptionUsdMinor'].every(k=>Object.hasOwn(before,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(before,k),'value')))
    throw new TypeError('invalid reserve record');
  const prior=reviewStableReserve(before);
  let liability=BigInt(before.outstandingUsdMinor),reserve=BigInt(before.eligibleReserveUsdMinor),pending=BigInt(before.pendingRedemptionUsdMinor);
  const amount=BigInt(input.amountUsdMinor);
  if(input.action==='REQUEST'){
    if(amount>liability-pending)throw new Error('request exceeds available liability');
    pending+=amount;
  }else if(input.action==='CANCEL'){
    if(amount>pending)throw new Error('cancel exceeds pending');
    pending-=amount;
  }else if(input.action==='SIMULATE_SETTLEMENT'){
    if(!prior.arithmeticCovered||amount>pending||amount>reserve)throw new Error('settlement blocked');
    pending-=amount;liability-=amount;reserve-=amount;
  }else throw new Error('unknown action');
  const after=Object.freeze({mode:'SYNTHETIC',outstandingUsdMinor:String(liability),
    eligibleReserveUsdMinor:String(reserve),pendingRedemptionUsdMinor:String(pending)});
  const review=reviewStableReserve(after);
  return Object.freeze({mode:'SYNTHETIC',after,arithmeticCovered:review.arithmeticCovered,
    shortfallUsdMinor:review.shortfallUsdMinor,reserveVerified:false,redemptionAuthorized:false,
    paymentAuthorized:false,tokenBurnAuthorized:false});
}
module.exports=Object.freeze({reviewRedemptionTransition});
