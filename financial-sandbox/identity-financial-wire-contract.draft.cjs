'use strict';
// Portable LAB protocol, not a route, session authority, or production API.
// No server repository, fixture store, secrets, storage or network imports.
// Requests contain only a correlation ID and a narrowly scoped read.
const {validOrderStatus}=require('./order-status-contract.cjs');
const exact=(v,keys)=>!!v&&typeof v==='object'&&
  [Object.prototype,null].includes(Object.getPrototypeOf(v))&&
  Reflect.ownKeys(v).length===keys.length&&
  keys.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return !!d&&d.enumerable===true&&Object.hasOwn(d,'value');});
const uuid=v=>typeof v==='string'&&v.length===36&&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v)&&
  v!=='00000000-0000-0000-0000-000000000000';
const units=v=>typeof v==='string'&&/^(0|[1-9][0-9]{0,24})$/.test(v);
const protocol='financial-lab-read-v1';
const maxRequestBytes=1024,maxResponseBytes=8192;
function scope(q){
  if(exact(q,['action'])&&q.action==='READ_BALANCE')return 'wallet';
  if(exact(q,['action'])&&q.action==='READ_COIN_BALANCE')return 'digital_coin';
  if(exact(q,['action','orderId'])&&q.action==='READ_OWN_ORDER'&&uuid(q.orderId))return 'remittance';
  if(exact(q,['action','quoteId'])&&q.action==='READ_OWN_CONVERSION'&&uuid(q.quoteId))return 'conversion';
  return null;
}
function validRequest(v){
  try{return exact(v,['protocol','requestId','query'])&&v.protocol===protocol&&uuid(v.requestId)&&!!scope(v.query);}
  catch{return false;}
}
function validBalance(v,asset){
  return exact(v,['mode','asset','availableMinor','reservedMinor','totalMinor'])&&
    v.mode==='sandbox'&&v.asset===asset&&[v.availableMinor,v.reservedMinor,v.totalMinor].every(units)&&
    BigInt(v.availableMinor)+BigInt(v.reservedMinor)===BigInt(v.totalMinor);
}
function validReceipt(v,id){
  return exact(v,['mode','quoteId','direction','digitalMinor','coinMinor','state'])&&
    v.mode==='sandbox'&&v.quoteId===id&&['digital_to_coin','coin_to_digital'].includes(v.direction)&&
    [v.digitalMinor,v.coinMinor].every(x=>units(x)&&x!=='0')&&['confirmed','cancelled'].includes(v.state);
}
function validResult(q,v){
  try{
    const kind=scope(q);
    if(!kind)return false;
    if(exact(v,['ok','code'])&&v.ok===false)return ['DENIED','UNAVAILABLE'].includes(v.code);
    if(!exact(v,['ok','mode','kind','value'])||v.ok!==true||v.mode!=='synthetic'||v.kind!==kind)return false;
    if(kind==='wallet')return validBalance(v.value,'DIGITAL_TEST');
    if(kind==='digital_coin')return validBalance(v.value,'COIN_TEST');
    if(kind==='conversion')return validReceipt(v.value,q.quoteId);
    return validOrderStatus(v.value,q.orderId);
  }catch{return false;}
}
function validResponse(request,response){
  try{return validRequest(request)&&exact(response,['protocol','requestId','result'])&&
    response.protocol===protocol&&response.requestId===request.requestId&&validResult(request.query,response.result);}
  catch{return false;}
}
// All v1 wire data are ASCII by construction; reject non-ASCII rather than
// depending on platform-specific UTF-8 or Buffer implementations.
function parseAsciiJson(raw,max){
  if(typeof raw!=='string'||raw.length===0||raw.length>max||/[^\x20-\x7e]/.test(raw))return null;
  try{
    const v=JSON.parse(raw);
    // Only accept canonical compact JSON. Prevent duplicate key ambiguity
    // and escaped alternate spellings. Producers use JSON.stringify.
    return JSON.stringify(v)===raw?v:null;
  }catch{return null;}
}
function decodeRequest(raw){
  const v=parseAsciiJson(raw,maxRequestBytes);return validRequest(v)?v:null;
}
function decodeResponse(request,raw){
  const v=parseAsciiJson(raw,maxResponseBytes);return validResponse(request,v)?v:null;
}
module.exports=Object.freeze({protocol,maxRequestBytes,maxResponseBytes,validRequest,validResponse,
  validResult,decodeRequest,decodeResponse});
