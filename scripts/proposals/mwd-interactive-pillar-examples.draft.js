// FUTURE DEMO candidate only. Selectors accept fixed example identifiers,
// never personal details. No payment gateway, funds, identity, persistence or network.
import {buildTransferIntent} from '../../pay/transferIntent';
import {buildCommitment} from '../../nexus/commitment';
import {buildSupportRequest} from '../../nexus/request';
import {previewAllocation} from '../../nexus/allocation';
import {previewConsent} from '../../nexus/consentPreview';
import {previewGoalPlan} from '../../intelligence/goalPlan';

export const PAY_EXAMPLES=Object.freeze(['email','phone','invalid']);
export const NEXUS_EXAMPLES=Object.freeze(['partial','covered','uncovered']);
export const INTELLIGENCE_EXAMPLES=Object.freeze(['standard','gap','shortfall']);
const payId='10000000-0000-4000-8000-000000000011';
const supportId='10000000-0000-4000-8000-000000000012';
function requireDemo(ok){if(!ok)throw Error('Unsafe fictional example');}
function money(value){return Number.isSafeInteger(value)&&value>=0;}

export function buildPayExample(example='email'){
  requireDemo(PAY_EXAMPLES.includes(example));
  // example.invalid and NANP 555-0100–0199 are reserved fictional identifiers.
  const fixtures={
    email:{kind:'email',recipient:'demo@example.invalid',amount:'25.00',expected:2500},
    phone:{kind:'phone',recipient:'+12025550147',amount:'40.00',expected:4000},
    invalid:{kind:'phone',recipient:'555',amount:'40.00',expected:null}
  };
  const f=fixtures[example];
  const intent=buildTransferIntent({kind:f.kind,recipient:f.recipient,amount:f.amount,requestId:payId});
  if(example==='invalid'){
    requireDemo(intent===null);
    return Object.freeze({mode:'DEMO',example,kind:f.kind,asset:'MWD',inputAccepted:false,
      amountCents:null,recipientVerified:false,submitted:false,executable:false,realMoney:false});
  }
  requireDemo(intent&&intent.mode==='DEMO'&&intent.asset==='MWD'&&intent.kind===f.kind&&
    intent.requestId===payId&&intent.amountCents===f.expected&&money(intent.amountCents)&&
    intent.recipientVerified===false&&intent.submitted===false&&intent.executable===false&&
    intent.realMoney===false&&intent.requiresServerAuthorization===true);
  // Do not project the alias or any other recipient identifier into the view.
  return Object.freeze({mode:'DEMO',example,kind:f.kind,asset:'MWD',inputAccepted:true,
    amountCents:intent.amountCents,recipientVerified:intent.recipientVerified,submitted:intent.submitted,
    executable:intent.executable,realMoney:intent.realMoney});
}

export function buildNexusExample(example='partial'){
  requireDemo(NEXUS_EXAMPLES.includes(example));
  const limits={partial:[4000,2500],covered:[5000,2500],uncovered:[]}[example];
  const nowMs=0;
  const request=buildSupportRequest({requestId:supportId,amountCents:7500,currency:'USD',nowMs,expiresAtMs:86400000});
  const commitments=limits.map((limitCents,index)=>buildCommitment({
    memberId:'synthetic-example-member-'+index,limitCents,currency:'USD',consent:true
  }));
  requireDemo(commitments.every(c=>c.mode==='DEMO'&&c.status==='DRAFT'&&c.revocable===true&&
    c.executable===false&&c.realConsent===false&&c.requiresServerAuthorization===true));
  const allocation=previewAllocation({amountCents:request.amountCents,currency:request.currency,commitments});
  requireDemo(request.executable===false&&request.requiresServerAuthorization===true&&
    allocation.mode==='DEMO'&&allocation.currency==='USD'&&allocation.executable===false&&
    allocation.fundsReserved===false&&allocation.requiresServerAuthorization===true&&money(allocation.uncoveredCents));
  let proposedCents=0;
  const seen=new Set();
  for(const proposal of allocation.proposals){
    const commitment=commitments.find(c=>c.memberId===proposal.memberId);
    requireDemo(commitment&&!seen.has(proposal.memberId)&&proposal.mode==='DEMO'&&proposal.currency===request.currency&&
      proposal.executable===false&&proposal.fundsReserved===false&&proposal.requiresServerAuthorization===true&&
      money(proposal.cents)&&proposal.cents>0&&proposal.cents<=commitment.limitCents);
    seen.add(proposal.memberId);proposedCents+=proposal.cents;
    // Fixture acknowledgement only. No person consents, and no funds are reserved.
    const preview=previewConsent({request,memberId:proposal.memberId,amountCents:proposal.cents,commitment,nowMs,accepted:true});
    requireDemo(preview.mode==='DEMO'&&preview.status==='PREVIEW_ONLY'&&preview.executable===false&&
      preview.requiresServerAuthorization===true&&preview.realConsent===false&&preview.fundsReserved===false&&
      preview.expiresAtMs===request.expiresAtMs&&preview.amountCents===proposal.cents);
  }
  requireDemo(money(proposedCents)&&proposedCents+allocation.uncoveredCents===request.amountCents);
  const expected={partial:[6500,1000],covered:[7500,0],uncovered:[0,7500]}[example];
  requireDemo(proposedCents===expected[0]&&allocation.uncoveredCents===expected[1]);
  return Object.freeze({mode:'DEMO',example,currency:'USD',requestedCents:request.amountCents,
    proposedCents,uncoveredCents:allocation.uncoveredCents,participantCount:allocation.proposals.length,
    realConsent:false,fundsReserved:allocation.fundsReserved,executable:allocation.executable,realMoney:false});
}

export function buildIntelligenceExample(example='standard'){
  requireDemo(INTELLIGENCE_EXAMPLES.includes(example));
  const income={standard:100000,gap:80000,shortfall:60000}[example];
  const plan=previewGoalPlan({currency:'USD',targetCents:120000,savedCents:20000,months:5,
    budget:{incomeCents:income,essentialCents:50000,debtCents:10000,reserveCents:15000,currency:'USD'}});
  requireDemo(plan.mode==='DEMO'&&plan.executable===false&&plan.currency==='USD'&&
    plan.savings.mode==='DEMO'&&plan.savings.executable===false&&plan.cashFlow.mode==='DEMO'&&
    plan.cashFlow.currency==='USD'&&plan.cashFlow.executable===false);
  const values=[plan.savings.remainingCents,plan.savings.monthlyCents,plan.cashFlow.availableCents,
    plan.cashFlow.shortfallCents,plan.monthlyGapCents];
  requireDemo(values.every(money)&&plan.savings.remainingCents===100000&&plan.savings.monthlyCents===20000&&plan.savings.months===5);
  const expected={standard:[25000,0,0,true],gap:[5000,0,15000,false],shortfall:[0,15000,20000,false]}[example];
  requireDemo(plan.cashFlow.availableCents===expected[0]&&plan.cashFlow.shortfallCents===expected[1]&&
    plan.monthlyGapCents===expected[2]&&plan.feasibleUnderAssumptions===expected[3]&&
    plan.monthlyGapCents===Math.max(0,plan.savings.monthlyCents-plan.cashFlow.availableCents));
  return Object.freeze({mode:'DEMO',example,currency:'USD',remainingCents:plan.savings.remainingCents,
    monthlyCents:plan.savings.monthlyCents,months:plan.savings.months,availableCents:plan.cashFlow.availableCents,
    budgetShortfallCents:plan.cashFlow.shortfallCents,monthlyGapCents:plan.monthlyGapCents,
    feasibleUnderAssumptions:plan.feasibleUnderAssumptions,individualizedAdvice:false,automaticAction:false,
    executable:false,realMoney:false});
}
