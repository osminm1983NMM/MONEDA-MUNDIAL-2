'use strict';
// Offline synthetic reconciliation of both currency legs; never net USD against HNL.
const {reviewSyntheticFunding}=require('./mwd-remittance-funding-reconciliation.manual.cjs');
const {reviewSyntheticPayoutBatch}=require('./mwd-remittance-payout-reconciliation.manual.cjs');
function reviewDualReconciliation(batch){
  const keys=['mode','orders','funding','payouts'];
  if(!batch||Object.getPrototypeOf(batch)!==Object.prototype||Reflect.ownKeys(batch).length!==keys.length||!keys.every(k=>Object.hasOwn(batch,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(batch,k),'value'))||batch.mode!=='SYNTHETIC')throw new TypeError('synthetic record required');
  // Snapshot JSON-compatible fixture data once, reject non-data properties and sparse arrays.
  let remaining=100000;
  function copy(v,depth=0){
    if(--remaining<0||depth>12)throw new TypeError('fixture limit');
    if(v===null||typeof v==='boolean'||Number.isSafeInteger(v))return v;
    if(typeof v==='string'&&v.length<=1024)return v;
    if(!v||typeof v!=='object')throw new TypeError('invalid fixture value');
    if(Array.isArray(v)){
      if(Object.getPrototypeOf(v)!==Array.prototype)throw new TypeError('ordinary fixture array required');
      const length=Object.getOwnPropertyDescriptor(v,'length').value;
      if(!Number.isSafeInteger(length)||length<0||length>500||Reflect.ownKeys(v).length!==length+1)throw new TypeError('invalid fixture array');
      const out=[];
      for(let i=0;i<length;i++){
        const d=Object.getOwnPropertyDescriptor(v,String(i));
        if(!d||!Object.hasOwn(d,'value'))throw new TypeError('data array required');
        out.push(copy(d.value,depth+1));
      }
      return out;
    }
    if(Object.getPrototypeOf(v)!==Object.prototype||Reflect.ownKeys(v).length>32)throw new TypeError('invalid fixture record');
    return Object.fromEntries(Reflect.ownKeys(v).map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);if(typeof k!=='string'||!Object.hasOwn(d,'value'))throw new TypeError('data fields only');return [k,copy(d.value,depth+1)];}));
  }
  const b=copy(batch);
  const usd=reviewSyntheticFunding({mode:b.mode,orders:b.orders,funding:b.funding});
  const hnl=reviewSyntheticPayoutBatch({mode:b.mode,orders:b.orders,payouts:b.payouts});
  return Object.freeze({mode:'SYNTHETIC',usd,hnl,historicalLegsMatched:usd.historicalFundingMatched&&hnl.payoutsMatched,refundReconciled:false,fxVerified:false,providerVerified:false,settlementAuthorized:false});
}
module.exports=Object.freeze({reviewDualReconciliation});
