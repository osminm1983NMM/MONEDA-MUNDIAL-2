// Pure DEMO allocation; no debit or authorization.
export function previewAllocation({amountCents,currency,commitments}) {
  if (!Number.isSafeInteger(amountCents)||amountCents<=0||!['USD','HNL'].includes(currency)||!Array.isArray(commitments)) throw new Error('Invalid request');
  let remaining=amountCents;
  const seen=new Set(), proposals=[];
  for(const c of commitments){
    if(!c||c.mode!=='DEMO'||c.status!=='DRAFT'||c.currency!==currency||typeof c.memberId!=='string'||!c.memberId.trim()||seen.has(c.memberId)||!Number.isSafeInteger(c.limitCents)||c.limitCents<=0) throw new Error('Invalid commitment');
    seen.add(c.memberId);
    const cents=Math.min(remaining,c.limitCents);
    if(cents>0) proposals.push(Object.freeze({memberId:c.memberId,cents}));
    remaining-=cents;
  }
  return Object.freeze({mode:'DEMO',currency,proposals:Object.freeze(proposals),uncoveredCents:remaining,executable:false});
}
