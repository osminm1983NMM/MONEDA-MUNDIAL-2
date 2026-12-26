// Local preview only: never constitutes server authorization.
import { buildSupportRequest } from './request';
import { reviewDraftCommitment } from './commitment';

export function previewConsent({request,memberId,amountCents,commitment,nowMs,accepted}) {
 const fields=['mode','requestId','amountCents','currency','expiresAtMs','status','executable'];
 if(accepted!==true||!request||Object.getPrototypeOf(request)!==Object.prototype||
    Reflect.ownKeys(request).length!==fields.length||
    !fields.every(k=>Object.hasOwn(request,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(request,k),'value'))||
    request.mode!=='DEMO'||request.status!=='DRAFT'||request.executable!==false)
   throw new Error('Invalid consent preview');
 const draft=buildSupportRequest({requestId:request.requestId,amountCents:request.amountCents,
   currency:request.currency,expiresAtMs:request.expiresAtMs,nowMs});
 const reviewed=reviewDraftCommitment(commitment);
 if(reviewed.memberId!==memberId||reviewed.currency!==draft.currency||
    !Number.isSafeInteger(amountCents)||amountCents<=0||
    amountCents>reviewed.limitCents||amountCents>draft.amountCents)
   throw new Error('Invalid consent preview');
 return Object.freeze({mode:'DEMO',requestId:draft.requestId,memberId,amountCents,
   currency:draft.currency,status:'PREVIEW_ONLY',requiresServerAuthorization:true,executable:false});
}
