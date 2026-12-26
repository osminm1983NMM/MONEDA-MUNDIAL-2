// Local preview only: never constitutes server authorization.
export function previewConsent({request,memberId,amountCents,commitment,nowMs,accepted}) {
 if (!request || request.mode!=='DEMO'||request.status!=='DRAFT'||!Number.isSafeInteger(nowMs)||nowMs<0||!Number.isSafeInteger(request.expiresAtMs)||nowMs>=request.expiresAtMs||!commitment||commitment.mode!=='DEMO'||commitment.status!=='DRAFT'||typeof memberId!=='string'||!memberId.trim()||commitment.memberId!==memberId||commitment.currency!==request.currency||!Number.isSafeInteger(amountCents)||amountCents<=0||!Number.isSafeInteger(commitment.limitCents)||!Number.isSafeInteger(request.amountCents)||amountCents>commitment.limitCents||amountCents>request.amountCents||accepted!==true) throw new Error('Invalid consent preview');
 return Object.freeze({mode:'DEMO',requestId:request.requestId,memberId,amountCents,currency:request.currency,status:'PREVIEW_ONLY',requiresServerAuthorization:true,executable:false});
}
