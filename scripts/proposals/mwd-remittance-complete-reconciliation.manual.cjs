'use strict';
// Synthetic orchestration only. Historical matches do not authorize settlement.
const {reviewDualReconciliation}=require('./mwd-remittance-dual-reconciliation.manual.cjs');
const {reviewSyntheticRefunds}=require('./mwd-remittance-refund-reconciliation.manual.cjs');
function snapshot(v,depth=0,budget={remaining:100000}){
  if(--budget.remaining<0||depth>12)throw new TypeError('fixture limit');
  if(v===null||typeof v==='boolean'||Number.isSafeInteger(v))return v;
  if(typeof v==='string'&&v.length<=1024)return v;
  if(!v||typeof v!=='object')throw new TypeError('fixture data required');
  if(Array.isArray(v)){
    if(Object.getPrototypeOf(v)!==Array.prototype)throw new TypeError('ordinary fixture array required');
    const length=Object.getOwnPropertyDescriptor(v,'length').value;
    if(!Number.isSafeInteger(length)||length<0||length>500||Reflect.ownKeys(v).length!==length+1)throw new TypeError('invalid array');
    const out=[];
    for(let i=0;i<length;i++){
      const d=Object.getOwnPropertyDescriptor(v,String(i));
      if(!d||!Object.hasOwn(d,'value'))throw new TypeError('data array required');
      out.push(snapshot(d.value,depth+1,budget));
    }
    return out;
  }
  const keys=Reflect.ownKeys(v);
  if(Object.getPrototypeOf(v)!==Object.prototype||keys.length>32)throw new TypeError('invalid record');
  return Object.fromEntries(keys.map(k=>{const d=Object.getOwnPropertyDescriptor(v,k);if(typeof k!=='string'||!Object.hasOwn(d,'value'))throw new TypeError('data fields only');return [k,snapshot(d.value,depth+1,budget)];}));
}
function reviewCompleteReconciliation(input){
  const b=snapshot(input),keys=['mode','policy','orders','funding','payouts','refunds'];
  if(!b||Object.getPrototypeOf(b)!==Object.prototype||Reflect.ownKeys(b).length!==keys.length||!keys.every(k=>Object.hasOwn(b,k))||b.mode!=='SYNTHETIC'||b.policy!=='FIXTURE_FULL_CHARGE')throw new TypeError('synthetic fixture only');
  const legs=reviewDualReconciliation({mode:b.mode,orders:b.orders,funding:b.funding,payouts:b.payouts});
  const refunds=reviewSyntheticRefunds({mode:b.mode,policy:b.policy,orders:b.orders,refunds:b.refunds});
  return Object.freeze({mode:'SYNTHETIC',legs,refunds,historicalRecordsMatched:legs.historicalLegsMatched&&refunds.fixtureRefundsMatched,usdNetReportedMinor:String(BigInt(legs.usd.reportedMinor)-BigInt(refunds.reportedMinor)),hnlHistoricalPayoutMinor:legs.hnl.reportedMinor,hnlRecoveryVerified:false,refundPolicyVerified:false,fxVerified:false,providerVerified:false,settlementAuthorized:false,refundAuthorized:false});
}
module.exports=Object.freeze({reviewCompleteReconciliation});
