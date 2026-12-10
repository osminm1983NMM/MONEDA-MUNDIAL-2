'use strict';
// Read-only adapter. Explicit feature gate: disabled by default.
// Do not pass the LAB client, privileged credentials or enable writes here.
const {parseWallet,parseList}=require('./reservation-response');
const {createQuoteReader}=require('./remittance-quote');
function createReservationReader({client,enabled=false,isCurrentUser,getSessionRevision=()=>0,getPrivacySnapshot=()=>null,timeoutMs=15000}){
 if(!client||typeof isCurrentUser!=='function'||typeof getSessionRevision!=='function'||typeof getPrivacySnapshot!=='function')throw Error('Invalid reservation reader');
 const withDeadline=createQuoteReader(2);
 async function read(actorId,name,args,parse,signal){
  if(enabled!==true)throw Error('RESERVATIONS_DISABLED');
  if(!actorId||!isCurrentUser(actorId))throw Error('RESERVATION_SESSION_CHANGED');
  const revision=getSessionRevision();
  const privacy=getPrivacySnapshot();
  const sameSession=()=>isCurrentUser(actorId)&&getSessionRevision()===revision&&getPrivacySnapshot()===privacy;
  return withDeadline(async transportSignal=>{
   const before=await client.auth.getSession();
   const session=before?.data?.session;
   if(before?.error||session?.user?.id!==actorId||!session.access_token||!sameSession()||transportSignal.aborted)
    throw Error('RESERVATION_SESSION_CHANGED');
   const response=await client.rpc(name,args).abortSignal(transportSignal);
   const after=await client.auth.getSession();
   const latest=after?.data?.session;
   if(after?.error||latest?.user?.id!==actorId||latest.access_token!==session.access_token||!sameSession()||transportSignal.aborted)
    throw Error('RESERVATION_SESSION_CHANGED');
   if(response?.error)throw Error('RESERVATION_READ_FAILED');
   return parse(response?.data);
  },timeoutMs,signal);
 }
 const api={
  wallet(actorId,signal){return read(actorId,'mwd_demo_reservation_wallet_v1',{},parseWallet,signal);},
  list(actorId,{limit=50,beforeAt=null,beforeId=null}={},signal){
   if(!Number.isInteger(limit)||limit<1||limit>100||((beforeAt===null)!==(beforeId===null)))throw Error('Invalid reservation page');
   return read(actorId,'mwd_demo_reservation_list_v1',{p_limit:limit,p_before_at:beforeAt,p_before_id:beforeId},x=>parseList(x,limit),signal);
  },
  async snapshot(actorId,signal){
   const revision=getSessionRevision();
   const privacy=getPrivacySnapshot();
   const limit=50;
   const [wallet,items]=await Promise.all([api.wallet(actorId,signal),api.list(actorId,{limit},signal)]);
   if(signal?.aborted||!isCurrentUser(actorId)||getSessionRevision()!==revision||getPrivacySnapshot()!==privacy)throw Error('RESERVATION_SESSION_CHANGED');
   const held=items.reduce((sum,item)=>sum+(item.status==='held'?item.amount:0),0);
   // A full page may omit older holds. A short first page must reconcile exactly.
   // Separate RPCs are not an atomic database snapshot; fail closed on visible conflicts.
   if(held>wallet.reserved||(items.length<limit&&held!==wallet.reserved))throw Error('RESERVATION_READ_CONFLICT');
   return {wallet,items};
  }
 };
 return api;
}
module.exports={createReservationReader};
