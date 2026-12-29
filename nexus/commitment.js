// Local DEMO commitment; identity and revocation are never server-verified here.
function canonicalMemberId(memberId) {
  return typeof memberId==='string' && memberId.length>0 && memberId.length<=128 &&
    memberId.trim()===memberId && !/[\u0000-\u001f\u007f]/.test(memberId);
}
export function buildCommitment({memberId, limitCents, currency, consent}) {
  if (consent !== true || !canonicalMemberId(memberId) ||
      !Number.isSafeInteger(limitCents) || limitCents <= 0 || !['USD','HNL'].includes(currency))
    throw new Error('Invalid DEMO commitment');
  return Object.freeze({mode:'DEMO',memberId,limitCents,currency,status:'DRAFT',revocable:true,
    realConsent:false,executable:false,requiresServerAuthorization:true});
}
export function reviewDraftCommitment(record) {
  const fields=['mode','memberId','limitCents','currency','status','revocable','realConsent','executable','requiresServerAuthorization'];
  if(!record||Object.getPrototypeOf(record)!==Object.prototype||
      Reflect.ownKeys(record).length!==fields.length||
      !fields.every(k=>Object.hasOwn(record,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(record,k),'value'))||
      record.mode!=='DEMO'||record.status!=='DRAFT'||record.revocable!==true||
      record.realConsent!==false||record.executable!==false||record.requiresServerAuthorization!==true)
    throw new Error('Invalid DEMO commitment');
  return buildCommitment({memberId:record.memberId,limitCents:record.limitCents,
    currency:record.currency,consent:true});
}
