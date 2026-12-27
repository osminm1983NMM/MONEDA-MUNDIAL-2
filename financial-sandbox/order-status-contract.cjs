'use strict';
// Shared portable sandbox status response contract. Read-only synthetic data.
const states=new Set(['funding_pending','funding_failed','funded','payout_pending','payout_failed','paid','refund_pending','refunded']);
const exact=(x,keys)=>!!x&&typeof x==='object'&&
 [Object.prototype,null].includes(Object.getPrototypeOf(x))&&
 Reflect.ownKeys(x).length===keys.length&&
 keys.every(k=>{const d=Object.getOwnPropertyDescriptor(x,k);return !!d&&d.enumerable===true&&Object.hasOwn(d,'value');});
const idOk=x=>typeof x==='string'&&x.length===36&&
 /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x)&&x!=='00000000-0000-0000-0000-000000000000';
const amount=x=>typeof x==='string'&&x.length>=1&&x.length<=19&&
 /^(0|[1-9][0-9]{0,18})$/.test(x)&&BigInt(x)<=9223372036854775807n;
function validOrderStatus(x,id){
 try{
  if(!idOk(id)||!exact(x,['mode','orderId','status','source','destination','acceptedAt'])||x.mode!=='sandbox'||x.orderId!==id||!states.has(x.status)||
   !exact(x.source,['currency','principalMinor','feeMinor','totalMinor'])||x.source.currency!=='USD'||
   !exact(x.destination,['currency','amountMinor'])||x.destination.currency!=='HNL')return false;
  const {principalMinor:p,feeMinor:f,totalMinor:t}=x.source,d=x.destination.amountMinor;
  if(![p,f,t,d].every(amount)||p==='0'||d==='0'||BigInt(p)+BigInt(f)!==BigInt(t))return false;
  if(typeof x.acceptedAt!=='string'||x.acceptedAt.length!==24||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x.acceptedAt))return false;
  const date=new Date(x.acceptedAt);
  return Number.isFinite(date.getTime())&&date.toISOString()===x.acceptedAt;
 }catch{return false;}
}
module.exports={validOrderStatus};
