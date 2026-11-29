'use strict';
// DEMO only; not connected to the app yet. Never send funds or dispatch a payout.
// A single pending operation per account survives transport failures and app restart.
// The caller supplies a cryptographically random UUID for a new create request.
const {parseCreate,parseCancel}=require('./reservation-response');
const {createQuoteReader}=require('./remittance-quote');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const validId=x=>typeof x==='string'&&UUID.test(x);
// Share the write lock and transport capacity across mounts using the same storage adapter.
const storageGates=new WeakMap();
const validAmount=x=>Number.isSafeInteger(x)&&x>=100&&x<=100000;
function validate(p){
 if(!p||typeof p!=='object'||!validId(p.id)||
    !(p.type==='create'&&validAmount(p.amount)||p.type==='cancel'&&p.amount===null))
  throw Error('RESERVATION_PENDING_INVALID');
 return {type:p.type,id:p.id,amount:p.amount};
}
function createReservationWriter({client,storage,enabled=false,isCurrentUser,getSessionRevision,timeoutMs=15000}){
 if(!client||!storage||['getItem','setItem','removeItem'].some(k=>typeof storage[k]!=='function')||typeof isCurrentUser!=='function'||typeof getSessionRevision!=='function')throw Error('Invalid reservation writer');
 let gate=storageGates.get(storage);
 if(!gate){gate={busy:false,withDeadline:createQuoteReader(1)};storageGates.set(storage,gate);}
 const withDeadline=gate.withDeadline;
 const key=actor=>'mwd.demo.reservation.pending.v1.'+actor;
 function requireActor(actor){
  if(enabled!==true)throw Error('RESERVATION_WRITES_DISABLED');
  if(!validId(actor)||!isCurrentUser(actor))throw Error('RESERVATION_SESSION_CHANGED');
 }
 async function load(actor){
  const raw=await storage.getItem(key(actor));
  if(raw===null)return null;
  try{return validate(JSON.parse(raw));}catch{throw Error('RESERVATION_PENDING_INVALID');}
 }
 async function getPending(actor){
  requireActor(actor);const revision=getSessionRevision();const value=await load(actor);
  if(!isCurrentUser(actor)||getSessionRevision()!==revision)throw Error('RESERVATION_SESSION_CHANGED');
  return value;
 }
 async function submit(actor,p,signal){
  requireActor(actor);p=validate(p);
  if(gate.busy)throw Error('RESERVATION_WRITE_BUSY');
  const revision=getSessionRevision();
  gate.busy=true;
  const same=()=>isCurrentUser(actor)&&getSessionRevision()===revision;
  try{
   if(signal?.aborted||!same())throw Error('RESERVATION_SESSION_CHANGED');
   const previous=await load(actor);
   if(previous&&(previous.type!==p.type||previous.id!==p.id||previous.amount!==p.amount))
    throw Error('RESERVATION_PENDING_OTHER');
   if(!same())throw Error('RESERVATION_SESSION_CHANGED');
   if(!previous){
    await storage.setItem(key(actor),JSON.stringify(p));
    const stored=await load(actor);
    if(!stored||stored.id!==p.id||stored.type!==p.type||stored.amount!==p.amount)throw Error('RESERVATION_PENDING_NOT_SAVED');
   }
   const result=await withDeadline(async transportSignal=>{
    const before=await client.auth.getSession(),session=before?.data?.session;
    if(before?.error||session?.user?.id!==actor||!session.access_token||!same()||transportSignal.aborted)throw Error('RESERVATION_SESSION_CHANGED');
    const name=p.type==='create'?'mwd_demo_reservation_create_v1':'mwd_demo_reservation_cancel_v1';
    const args=p.type==='create'?{p_request:p.id,p_amount_cents:p.amount}:{p_id:p.id};
    const response=await client.rpc(name,args).abortSignal(transportSignal);
    const after=await client.auth.getSession(),latest=after?.data?.session;
    if(after?.error||latest?.user?.id!==actor||latest.access_token!==session.access_token||!same()||transportSignal.aborted)throw Error('RESERVATION_SESSION_CHANGED');
    if(response?.error)throw Error('RESERVATION_WRITE_UNCONFIRMED');
    return p.type==='create'?parseCreate(response?.data,p.amount):parseCancel(response?.data,p.id);
   },timeoutMs,signal);
   if(!same()||signal?.aborted)throw Error('RESERVATION_SESSION_CHANGED');
   // Only a validated response permits retiring the reference.
   // Storage cleanup failure does not turn a confirmed operation into an unknown one.
   let cleanupPending=false;
   try{await storage.removeItem(key(actor));}catch{cleanupPending=true;}
   if(!same())throw Error('RESERVATION_SESSION_CHANGED');
   return {...result,cleanupPending};
  }finally{gate.busy=false;}
 }
 return {getPending,create:(actor,amount,requestId,signal)=>submit(actor,{type:'create',id:requestId,amount},signal),cancel:(actor,id,signal)=>submit(actor,{type:'cancel',id,amount:null},signal)};
}
module.exports={createReservationWriter};
