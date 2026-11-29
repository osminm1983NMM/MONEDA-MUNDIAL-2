'use strict';
// Read-only adapter. Explicit feature gate: disabled by default.
// Do not pass the LAB client, privileged credentials or enable writes here.
const {parseWallet,parseList}=require('./reservation-response');
const {createQuoteReader}=require('./remittance-quote');
function createReservationReader({client,enabled=false,isCurrentUser,getSessionRevision=()=>0,timeoutMs=15000}){
 if(!client||typeof isCurrentUser!=='function'||typeof getSessionRevision!=='function')throw Error('Invalid reservation reader');
 const withDeadline=createQuoteReader(2);
 async function read(actorId,name,args,parse,signal){
  if(enabled!==true)throw Error('RESERVATIONS_DISABLED');
  if(!actorId||!isCurrentUser(actorId))throw Error('RESERVATION_SESSION_CHANGED');
  const revision=getSessionRevision();
  const sameSession=()=>isCurrentUser(actorId)&&getSessionRevision()===revision;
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
 return {
  wallet(actorId,signal){return read(actorId,'mwd_demo_reservation_wallet_v1',{},parseWallet,signal);},
  list(actorId,{limit=50,beforeAt=null,beforeId=null}={},signal){
   if(!Number.isInteger(limit)||limit<1||limit>100||((beforeAt===null)!==(beforeId===null)))throw Error('Invalid reservation page');
   return read(actorId,'mwd_demo_reservation_list_v1',{p_limit:limit,p_before_at:beforeAt,p_before_id:beforeId},x=>parseList(x,limit),signal);
  }
 };
}
module.exports={createReservationReader};
