import { snapshotDemoRecord } from '../demo-data-boundary';
export function buildSupportRequest(input) {
 const {requestId,amountCents,currency,expiresAtMs,nowMs}=snapshotDemoRecord(input,['requestId','amountCents','currency','expiresAtMs','nowMs']);
 if(typeof requestId!=='string'||requestId.length!==36||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)||!Number.isSafeInteger(amountCents)||amountCents<=0||!['USD','HNL'].includes(currency)||![expiresAtMs,nowMs].every(v=>Number.isSafeInteger(v)&&v>=0)||expiresAtMs<=nowMs||expiresAtMs-nowMs>86400000*7) throw new Error('Invalid support request');
 return Object.freeze({mode:'DEMO',requestId,amountCents,currency,expiresAtMs,status:'DRAFT',executable:false,requiresServerAuthorization:true});
}
