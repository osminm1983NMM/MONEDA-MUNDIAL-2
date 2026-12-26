import { buildSupportRequest } from './request';
import { previewAllocation } from './allocation';
export function previewSupportRequest({request,commitments}) {
 const draft=buildSupportRequest(request);
 const allocation=previewAllocation({amountCents:draft.amountCents,currency:draft.currency,commitments});
 return Object.freeze({mode:'DEMO',draft,allocation,requiresFreshConsent:true,executable:false});
}
