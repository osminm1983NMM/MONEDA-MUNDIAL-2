// DEMO MWD only. Pure response validation; not yet wired into App.js.
// Never treat missing or invalid data as a zero balance or successful operation.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX=100000000000;
function requireValue(ok){if(!ok)throw new Error('Respuesta de reserva DEMO no verificable');}
function envelope(x){requireValue(x && typeof x==='object' && !Array.isArray(x) && x.demoOnly===true && x.realPaymentsEnabled===false);}
function cents(n,min=0,max=MAX){requireValue(Number.isSafeInteger(n)&&n>=min&&n<=max);return n;}
function id(v){requireValue(typeof v==='string'&&UUID.test(v));return v;}
function status(v){requireValue(['held','cancelled','expired'].includes(v));return v;}
function timestamp(v){requireValue(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v)));return v;}
function parseWallet(x){
 envelope(x);requireValue(x.currency==='MWD');
 const total=cents(x.total_cents),reserved=cents(x.reserved_cents),available=cents(x.available_cents);
 requireValue(reserved<=total&&available===total-reserved);
 return {total,reserved,available,currency:'MWD'};
}
function parseCreate(x,expectedAmount){
 envelope(x);requireValue(x.currency==='MWD'&&x.canPayOut===false);
 const amount=cents(x.amount_cents,100,100000);requireValue(amount===expectedAmount);
 return {id:id(x.id),amount,status:status(x.status),expiresAt:timestamp(x.expires_at)};
}
function parseCancel(x,expectedId){
 envelope(x);requireValue(id(x.id)===expectedId&&['cancelled','expired'].includes(x.status));
 return {id:x.id,status:x.status};
}
function parseList(x,limit=50){
 envelope(x);requireValue(Number.isInteger(limit)&&limit>=1&&limit<=100&&Array.isArray(x.items)&&x.items.length<=limit);
 const seen=new Set();
 return x.items.map(r=>{
  requireValue(r&&r.currency_code==='MWD');const key=id(r.id);requireValue(!seen.has(key));seen.add(key);
  const s=status(r.status),createdAt=timestamp(r.created_at),expiresAt=timestamp(r.expires_at);
  requireValue(Date.parse(expiresAt)>Date.parse(createdAt));
  const releasedAt=s==='held'?null:timestamp(r.released_at);
  requireValue(s==='held'?r.released_at===null:Date.parse(releasedAt)>=Date.parse(createdAt));
  return {id:key,amount:cents(r.amount_cents,100,100000),status:s,createdAt,expiresAt,releasedAt};
 });
}
module.exports={parseWallet,parseCreate,parseCancel,parseList};
