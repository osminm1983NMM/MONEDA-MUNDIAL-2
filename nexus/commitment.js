// Local DEMO commitment; identity and revocation are never server-verified here.
import { snapshotDemoRecord } from '../demo-data-boundary';
// Opaque synthetic member keys, not user display names or verified accounts.
// Preserve case; reject invisible/control/Unicode lookalikes and punctuation
// outside this conservative DEMO-only alphabet rather than transliterate.
function canonicalMemberId(memberId) {
  return typeof memberId==='string' && memberId.length>0 && memberId.length<=128 &&
    /[A-Za-z0-9]/.test(memberId[0]) && !/[^A-Za-z0-9_-]/.test(memberId);
}
export function buildCommitment(input) {
  const {memberId,limitCents,currency,consent}=snapshotDemoRecord(input,['memberId','limitCents','currency','consent']);
  if (consent !== true || !canonicalMemberId(memberId) ||
      !Number.isSafeInteger(limitCents) || limitCents <= 0 || !['USD','HNL'].includes(currency))
    throw new Error('Invalid DEMO commitment');
  return Object.freeze({mode:'DEMO',memberId,limitCents,currency,status:'DRAFT',revocable:true,
    realConsent:false,executable:false,requiresServerAuthorization:true});
}
export function reviewDraftCommitment(record) {
  const fields=['mode','memberId','limitCents','currency','status','revocable','realConsent','executable','requiresServerAuthorization'];
  record=snapshotDemoRecord(record,fields);
  if(record.mode!=='DEMO'||record.status!=='DRAFT'||record.revocable!==true||
      record.realConsent!==false||record.executable!==false||record.requiresServerAuthorization!==true)
    throw new Error('Invalid DEMO commitment');
  return buildCommitment({memberId:record.memberId,limitCents:record.limitCents,
    currency:record.currency,consent:true});
}
