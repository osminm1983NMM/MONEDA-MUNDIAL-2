// Pure DEMO allocation; no debit or authorization.
import { reviewDraftCommitment } from './commitment';
export function previewAllocation({amountCents,currency,commitments}) {
  if (!Number.isSafeInteger(amountCents)||amountCents<=0||!['USD','HNL'].includes(currency)||!Array.isArray(commitments)) throw new Error('Invalid request');
  let remaining=amountCents;
  const seen=new Set(), proposals=[];
  for(const candidate of commitments){
    const c=reviewDraftCommitment(candidate);
    if(c.currency!==currency||seen.has(c.memberId)) throw new Error('Invalid commitment');
    seen.add(c.memberId);
    const cents=Math.min(remaining,c.limitCents);
    if(cents>0) proposals.push(Object.freeze({mode:'DEMO',memberId:c.memberId,cents,currency,executable:false,
      fundsReserved:false,requiresServerAuthorization:true}));
    remaining-=cents;
  }
  return Object.freeze({mode:'DEMO',currency,proposals:Object.freeze(proposals),uncoveredCents:remaining,executable:false,
    fundsReserved:false,requiresServerAuthorization:true});
}
