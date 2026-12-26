// DRAFT: fixed, synthetic, display-only previews for the three connected-pillar concepts.
// Deliberately not imported by the frozen offline APK or connected candidate.
// No user input, transport, balance mutation, persistence, consent collection, or network.
import {buildTransferIntent} from '../../pay/transferIntent';
import {buildCommitment} from '../../nexus/commitment';
import {buildSupportRequest} from '../../nexus/request';
import {previewAllocation} from '../../nexus/allocation';
import {previewConsent} from '../../nexus/consentPreview';
import {previewGoalPlan} from '../../intelligence/goalPlan';

function requirePreview(ok) { if (!ok) throw new Error('Unsafe DEMO preview'); }

export function buildThreePillarLocalPreview() {
  // Reserved example.invalid address and synthetic ID; never resolve or call a gateway.
  const intent=buildTransferIntent({
    kind:'email',recipient:'demo@example.invalid',amount:'25.00',
    requestId:'10000000-0000-4000-8000-000000000001'
  });
  requirePreview(intent?.mode==='DEMO'&&intent.asset==='MWD'&&intent.amountCents===2500);
  const pay=Object.freeze({
    mode:'DEMO', kind:intent.kind, amountCents:intent.amountCents,
    asset:'MWD', recipientVerified:false, submitted:false, executable:false
  });

  const nowMs=0;
  const request=buildSupportRequest({
    requestId:'10000000-0000-4000-8000-000000000002',
    amountCents:7500,currency:'USD',nowMs,expiresAtMs:86400000
  });
  const commitments=[
    buildCommitment({memberId:'synthetic-member-a',limitCents:4000,currency:'USD',consent:true}),
    buildCommitment({memberId:'synthetic-member-b',limitCents:2500,currency:'USD',consent:true})
  ];
  // accepted=true is an illustrative fixture, not consent from a person.
  const consent=previewConsent({request,memberId:'synthetic-member-a',amountCents:4000,
    commitment:commitments[0],nowMs,accepted:true});
  const allocation=previewAllocation({amountCents:request.amountCents,currency:request.currency,commitments});
  const proposedCents=allocation.proposals.reduce((sum,item)=>sum+item.cents,0);
  requirePreview(request.executable===false&&allocation.executable===false&&
    consent.executable===false&&consent.requiresServerAuthorization===true&&
    allocation.currency==='USD'&&proposedCents+allocation.uncoveredCents===request.amountCents);
  const nexus=Object.freeze({
    mode:'DEMO',currency:'USD',requestedCents:request.amountCents,proposedCents,
    uncoveredCents:allocation.uncoveredCents,participantCount:allocation.proposals.length,
    realConsent:false,fundsReserved:false,executable:false
  });

  const plan=previewGoalPlan({
    currency:'USD',targetCents:120000,savedCents:20000,months:5,
    budget:{incomeCents:100000,essentialCents:50000,debtCents:10000,reserveCents:15000,currency:'USD'}
  });
  requirePreview(plan.mode==='DEMO'&&plan.executable===false&&plan.currency==='USD'&&
    plan.savings.executable===false&&plan.cashFlow.executable===false);
  const intelligence=Object.freeze({
    mode:'DEMO',currency:plan.currency,remainingCents:plan.savings.remainingCents,
    monthlyCents:plan.savings.monthlyCents,months:plan.savings.months,
    monthlyGapCents:plan.monthlyGapCents,feasibleUnderAssumptions:plan.feasibleUnderAssumptions,
    individualizedAdvice:false,automaticAction:false,executable:false
  });
  return Object.freeze({mode:'DEMO',pay,nexus,intelligence,executable:false,realMoney:false});
}
