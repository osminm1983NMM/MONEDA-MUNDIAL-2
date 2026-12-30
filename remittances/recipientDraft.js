// Local DEMO recipient reference; never verifies identity or payout eligibility.
import { snapshotDemoRecord } from '../demo-data-boundary';
export function buildRecipientDraft(input) {
 const {recipientCode,country,deliveryMethod}=snapshotDemoRecord(input,['recipientCode','country','deliveryMethod']);
 if(typeof recipientCode!=='string'||recipientCode.length<4||recipientCode.length>64||/[^A-Za-z0-9_-]/.test(recipientCode)||country!=='HN'||!['CASH_PICKUP','BANK_DEPOSIT'].includes(deliveryMethod)) throw new Error('Invalid recipient draft');
 return Object.freeze({mode:'DEMO',recipientCode,country,deliveryMethod,verified:false,executable:false});
}
