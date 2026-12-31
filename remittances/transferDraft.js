import {buildRecipientDraft} from './recipientDraft';
import {reviewRemittance} from './quoteReview';
import { snapshotDemoRecord, canonicalDemoRequestId } from '../demo-data-boundary';
export function buildRemittanceDraft(input) {
 const {recipient,quoteInput,requestId:rawRequestId}=snapshotDemoRecord(input,['recipient','quoteInput','requestId']);
 const requestId=canonicalDemoRequestId(rawRequestId);
 if(requestId===null) throw new Error('Invalid request ID');
 return Object.freeze({mode:'DEMO',requestId,recipient:buildRecipientDraft(recipient),review:reviewRemittance(quoteInput),requiresServerVerification:true,executable:false});
}
