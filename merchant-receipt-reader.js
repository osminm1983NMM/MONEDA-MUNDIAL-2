'use strict';
// Candidate read-only adapter. Not wired into the frozen Android application.
// Enable only after approved hosted RPC and differential physical acceptance.
const {createQuoteReader}=require('./remittance-quote');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId=v=>typeof v==='string'&&UUID.test(v);
const sameId=(a,b)=>isId(a)&&isId(b)&&a.toLowerCase()===b.toLowerCase();
const RECEIPTS=new Set(['ordinary','legacy_unverified','merchant_verified']);
function parseReceiptHistory(data,actor){
 if(!isId(actor)||!Array.isArray(data)||data.length>50)throw Error('RECEIPT_HISTORY_INVALID');
 const seen=new Set();
 return data.map(row=>{
  if(!row||!isId(row.id)||seen.has(row.id.toLowerCase())||
    !['transfer','contribution'].includes(row.kind)||
    !isId(row.source_user_id)||
    !(row.destination_user_id===null||isId(row.destination_user_id))||
    (!sameId(row.source_user_id,actor)&&!sameId(row.destination_user_id,actor))||
    !Number.isSafeInteger(row.amount_cents)||row.amount_cents<=0||row.amount_cents>100000000||
    typeof row.created_at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(row.created_at)||
    !Number.isFinite(Date.parse(row.created_at))||
    !RECEIPTS.has(row.receipt_status))throw Error('RECEIPT_HISTORY_INVALID');
  if(row.kind==='transfer'&&(!isId(row.source_user_id)||!isId(row.destination_user_id)||sameId(row.source_user_id,row.destination_user_id)))throw Error('RECEIPT_HISTORY_INVALID');
  if(row.kind==='contribution'&&(!sameId(row.source_user_id,actor)||row.destination_user_id!==null||row.receipt_status!=='ordinary'))throw Error('RECEIPT_HISTORY_INVALID');
  seen.add(row.id.toLowerCase());
  // Whitelist fields; never retain extra server fields or legacy boolean classification.
  const {id,kind,source_user_id,destination_user_id,amount_cents,created_at,receipt_status}=row;
  return {id,kind,source_user_id,destination_user_id,amount_cents,created_at,receipt_status};
 });
}
function receiptLabel(row,actor){
 const [validated]=parseReceiptHistory([row],actor);
 if(validated.kind==='contribution')return 'Aportación ficticia';
 const sent=sameId(validated.source_user_id,actor);
 if(row.receipt_status==='merchant_verified')return sent?'Pago comercial ficticio enviado':'Pago comercial ficticio recibido';
 if(row.receipt_status==='legacy_unverified')return 'Movimiento histórico — recibo no verificado';
 if(row.receipt_status==='ordinary')return sent?'Transferencia enviada':'Transferencia recibida';
 throw Error('RECEIPT_HISTORY_INVALID');
}
function createReceiptHistoryReader({client,enabled=false,isCurrentUser,getSessionRevision,timeoutMs=15000}){
 if(!client||typeof isCurrentUser!=='function'||typeof getSessionRevision!=='function')throw Error('Invalid receipt reader');
 const readWithDeadline=createQuoteReader(2);
 return async function read(actor,signal){
  if(enabled!==true)throw Error('RECEIPT_HISTORY_DISABLED');
  if(!isId(actor)||!isCurrentUser(actor)||signal?.aborted)throw Error('RECEIPT_SESSION_CHANGED');
  const revision=getSessionRevision();
  const current=()=>isCurrentUser(actor)&&getSessionRevision()===revision;
  return readWithDeadline(async transport=>{
   const before=await client.auth.getSession();
   const session=before?.data?.session;
   if(before?.error||session?.user?.id!==actor||!session.access_token||!current()||transport.aborted)throw Error('RECEIPT_SESSION_CHANGED');
   const response=await client.rpc('mwd_history_receipts_v2_demo',{}).abortSignal(transport);
   const after=await client.auth.getSession();
   const latest=after?.data?.session;
   if(after?.error||latest?.user?.id!==actor||latest.access_token!==session.access_token||!current()||transport.aborted)throw Error('RECEIPT_SESSION_CHANGED');
   if(response?.error)throw Error('RECEIPT_HISTORY_UNAVAILABLE');
   return parseReceiptHistory(response?.data,actor);
  },timeoutMs,signal);
 };
}
module.exports={parseReceiptHistory,receiptLabel,createReceiptHistoryReader};
