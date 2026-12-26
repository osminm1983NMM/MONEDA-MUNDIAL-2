import {buildRemittanceDraft} from './transferDraft';
export function previewTransferReview(input){
 const draft=buildRemittanceDraft(input);
 return Object.freeze({mode:'DEMO',draft,checks:Object.freeze({recipientVerified:false,quoteVerified:false,settlementAvailable:false}),canSubmit:false,executable:false});
}
