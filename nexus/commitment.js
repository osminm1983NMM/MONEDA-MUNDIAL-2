export function buildCommitment({memberId, limitCents, currency, consent}) {
  if (consent !== true || typeof memberId !== 'string' || !memberId.trim() || !Number.isSafeInteger(limitCents) || limitCents <= 0 || !['USD','HNL'].includes(currency)) throw new Error('Invalid DEMO commitment');
  return Object.freeze({mode:'DEMO',memberId,limitCents,currency,status:'DRAFT',revocable:true});
}
