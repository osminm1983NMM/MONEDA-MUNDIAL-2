'use strict';
// Portable exact response schema shared by server and client.
// Accept JSON data only: no accessors, hidden fields, symbols or custom prototypes.
function dataRecord(v,keys){
 if(v===null||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v)))return null;
 const fields=Object.getOwnPropertyDescriptors(v);
 if(Reflect.ownKeys(fields).length!==keys.length)return null;
 const out=Object.create(null);
 for(const key of keys){
  const d=Object.hasOwn(fields,key)?fields[key]:null;
  if(!d?.enumerable||!Object.hasOwn(d,'value'))return null;
  out[key]=d.value;
 }
 return out;
}
function dataArray(v,max){
 if(!Array.isArray(v)||Object.getPrototypeOf(v)!==Array.prototype)return null;
 const length=Object.getOwnPropertyDescriptor(v,'length')?.value;
 if(!Number.isSafeInteger(length)||length<0||length>max||Reflect.ownKeys(v).length!==length+1)return null;
 const out=[];
 for(let i=0;i<length;i++){
  const d=Object.getOwnPropertyDescriptor(v,String(i));
  if(!d?.enumerable||!Object.hasOwn(d,'value'))return null;
  out.push(d.value);
 }
 return out;
}
function validPortfolio(input){
 try{
  const x=dataRecord(input,['mode','assets','pendingRedemptionUsdMinor','conversions']);
  const units=v=>typeof v==='string'&&/^(0|[1-9][0-9]{0,24})$/.test(v);
  if(!x||x.mode!=='sandbox'||!units(x.pendingRedemptionUsdMinor))return false;
  const assets=dataArray(x.assets,2),conversions=dataArray(x.conversions,2000);
  if(!assets||assets.length!==2||!conversions)return false;
  for(const [i,asset] of ['DIGITAL_TEST','COIN_TEST'].entries()){
   const b=dataRecord(assets[i],['asset','availableMinor','reservedMinor','totalMinor']);
   if(!b||b.asset!==asset||![b.availableMinor,b.reservedMinor,b.totalMinor].every(units)||BigInt(b.availableMinor)+BigInt(b.reservedMinor)!==BigInt(b.totalMinor))return false;
  }
  const seen=new Set();
  for(const row of conversions){
   const q=dataRecord(row,['quoteId','direction','digitalMinor','coinMinor','state','expiresAt']);
   if(!q||typeof q.quoteId!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(q.quoteId)||seen.has(q.quoteId)||!['digital_to_coin','coin_to_digital'].includes(q.direction)||!['quoted','reserved','confirmed','cancelled'].includes(q.state)||![q.digitalMinor,q.coinMinor].every(units)||q.digitalMinor==='0'||q.coinMinor==='0'||!Number.isSafeInteger(q.expiresAt)||q.expiresAt<0)return false;
   seen.add(q.quoteId);
  }
  return true;
 }catch{return false;}
}
module.exports={validPortfolio};
