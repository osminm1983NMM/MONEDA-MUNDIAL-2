import {buildRecipientDraft} from './recipientDraft';
import {reviewRemittance} from './quoteReview';
import { snapshotDemoRecord } from '../demo-data-boundary';
export function buildRemittanceDraft(input) {
 const {recipient,quoteInput,requestId}=snapshotDemoRecord(input,['recipient','quoteInput','requestId']);
 if(typeof requestId!=='string'||requestId.length!==36||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) throw new Error('Invalid request ID');
 return Object.freeze({mode:'DEMO',requestId,recipient:buildRecipientDraft(recipient),review:reviewRemittance(quoteInput),requiresServerVerification:true,executable:false});
}
