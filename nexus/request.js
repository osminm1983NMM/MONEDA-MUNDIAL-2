import { snapshotDemoRecord, canonicalDemoRequestId } from '../demo-data-boundary';
export function buildSupportRequest(input) {
 const {requestId:rawRequestId,amountCents,currency,expiresAtMs,nowMs}=snapshotDemoRecord(input,['requestId','amountCents','currency','expiresAtMs','nowMs']);
 const requestId=canonicalDemoRequestId(rawRequestId);
 if(requestId===null||!Number.isSafeInteger(amountCents)||amountCents<=0||!['USD','HNL'].includes(currency)||![expiresAtMs,nowMs].every(v=>Number.isSafeInteger(v)&&v>=0)||expiresAtMs<=nowMs||expiresAtMs-nowMs>86400000*7) throw new Error('Invalid support request');
 return Object.freeze({mode:'DEMO',requestId,amountCents,currency,expiresAtMs,status:'DRAFT',executable:false,requiresServerAuthorization:true});
}
