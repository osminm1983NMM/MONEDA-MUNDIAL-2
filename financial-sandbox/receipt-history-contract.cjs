'use strict';
// Future receipt RPC contract. Not connected to the approved APK.
// A legacy movement cannot be promoted to a verified commercial receipt.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fields=['id','kind','source_user_id','destination_user_id','amount_cents','created_at','receipt_status'];
function requireValue(ok){if(!ok)throw Error('Historial de recibos no verificable');}
function uuid(v){requireValue(typeof v==='string'&&UUID.test(v));return v.toLowerCase();}
function timestamp(v){
 const m=typeof v==='string'&&/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/.exec(v);
 requireValue(m);
 const [y,month,d,h,min,s]=m.slice(1,7).map(Number),leap=y%4===0&&(y%100!==0||y%400===0);
 requireValue(y>=1&&month>=1&&month<=12&&d>=1&&d<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month-1]&&h<24&&min<60&&s<60&&Number.isFinite(Date.parse(v)));
 return v;
}
function parseReceiptHistory(rows,actor){
 const owner=uuid(actor);
 requireValue(Array.isArray(rows)&&rows.length<=50);
 const seen=new Set();
 return rows.map(row=>{
  requireValue(row&&typeof row==='object'&&!Array.isArray(row)&&Object.keys(row).length===fields.length&&fields.every(k=>Object.hasOwn(row,k)));
  const id=uuid(row.id),source=uuid(row.source_user_id),destination=row.destination_user_id===null?null:uuid(row.destination_user_id);
  requireValue(!seen.has(id)&&(source===owner||destination===owner));
  seen.add(id);
  requireValue(Number.isSafeInteger(row.amount_cents)&&row.amount_cents>0&&row.amount_cents<=100000000000);
  requireValue(['ordinary','merchant_verified','legacy_unverified'].includes(row.receipt_status));
  requireValue(row.kind==='contribution'?(destination===null&&source===owner&&row.receipt_status==='ordinary'):
   row.kind==='transfer'&&destination!==null&&source!==destination);
  const sent=source===owner;
  const label=row.kind==='contribution'?'Aportación ficticia':
   row.receipt_status==='merchant_verified'?(sent?'Pago comercial verificado':'Cobro comercial verificado'):
   row.receipt_status==='legacy_unverified'?'Movimiento histórico sin recibo verificado':
   sent?'Transferencia enviada':'Transferencia recibida';
  return {id,kind:row.kind,source_user_id:source,destination_user_id:destination,amount_cents:row.amount_cents,created_at:timestamp(row.created_at),receipt_status:row.receipt_status,sent,label};
 });
}
module.exports={parseReceiptHistory};
