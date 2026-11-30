'use strict';
// Candidate for the future receipt-history screen. Do not enable before v2 RPC installation.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statuses=new Set(['merchant_verified','ordinary','legacy_unverified']);
const validId=x=>typeof x==='string'&&UUID.test(x);
function validateReceiptHistory(rows,userId){
  if(!validId(userId)||!Array.isArray(rows)||rows.length>50)throw Error('Historial no verificable');
  const user=userId.toLowerCase(),seen=new Set();
  return rows.map(r=>{
    if(!r||typeof r!=='object'||!validId(r.id)||seen.has(r.id.toLowerCase())||
       !validId(r.source_user_id)||
       (r.source_user_id.toLowerCase()!==user&&(!validId(r.destination_user_id)||r.destination_user_id.toLowerCase()!==user))||
       !['transfer','contribution'].includes(r.kind)||!statuses.has(r.receipt_status)||
       Object.prototype.hasOwnProperty.call(r,'is_merchant_payment')||
       !Number.isSafeInteger(r.amount_cents)||r.amount_cents<=0||
       typeof r.created_at!=='string'||!Number.isFinite(Date.parse(r.created_at))||
       (r.kind==='transfer'&&(!validId(r.destination_user_id)||r.source_user_id.toLowerCase()===r.destination_user_id.toLowerCase()))||
       (r.kind==='contribution'&&(r.receipt_status!=='ordinary'||r.source_user_id.toLowerCase()!==user||r.destination_user_id!==null))){
      throw Error('Historial no verificable');
    }
    seen.add(r.id.toLowerCase());
    const sent=r.source_user_id.toLowerCase()===user;
    const label=r.kind==='contribution'?'Aportación ficticia':
      r.receipt_status==='legacy_unverified'?'Movimiento histórico sin comprobante verificado':
      r.receipt_status==='merchant_verified'?(sent?'Pago comercial ficticio enviado':'Pago comercial ficticio recibido'):
      sent?'Transferencia enviada':'Transferencia recibida';
    return Object.freeze({id:r.id,kind:r.kind,source_user_id:r.source_user_id,destination_user_id:r.destination_user_id,
      amount_cents:r.amount_cents,created_at:r.created_at,receipt_status:r.receipt_status,sent,label});
  });
}
module.exports={validateReceiptHistory};
