// Local preview only: never constitutes server authorization.
import { buildSupportRequest } from './request';
import { reviewDraftCommitment } from './commitment';

import { snapshotDemoRecord } from '../demo-data-boundary';
export function previewConsent(input) {
 const {request:rawRequest,memberId,amountCents,commitment,nowMs,accepted}=snapshotDemoRecord(input,['request','memberId','amountCents','commitment','nowMs','accepted']);
 const fields=['mode','requestId','amountCents','currency','expiresAtMs','status','executable','requiresServerAuthorization'];
 const request=snapshotDemoRecord(rawRequest,fields);
 if(accepted!==true||request.mode!=='DEMO'||request.status!=='DRAFT'||request.executable!==false||request.requiresServerAuthorization!==true)
   throw new Error('Invalid consent preview');
 const draft=buildSupportRequest({requestId:request.requestId,amountCents:request.amountCents,
   currency:request.currency,expiresAtMs:request.expiresAtMs,nowMs});
 const reviewed=reviewDraftCommitment(commitment);
 if(reviewed.memberId!==memberId||reviewed.currency!==draft.currency||
    !Number.isSafeInteger(amountCents)||amountCents<=0||
    amountCents>reviewed.limitCents||amountCents>draft.amountCents)
   throw new Error('Invalid consent preview');
 return Object.freeze({mode:'DEMO',requestId:draft.requestId,memberId,amountCents,
   currency:draft.currency,expiresAtMs:draft.expiresAtMs,status:'PREVIEW_ONLY',realConsent:false,
   fundsReserved:false,requiresServerAuthorization:true,executable:false});
}
