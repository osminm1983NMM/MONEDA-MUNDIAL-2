// DRAFT, owner-approved isolated runner only; not executed on import by the app.
import {buildThreePillarLocalPreview} from './mwd-three-pillar-local-preview.draft.js';

const exact=(object,fields)=>Object.keys(object).sort().join('|')===fields.slice().sort().join('|');
function check(name,fn) {
  try { return Object.freeze({name,passed:fn()===true}); }
  catch { return Object.freeze({name,passed:false}); }
}

export function runApprovedCases() {
  const get=()=>buildThreePillarLocalPreview();
  const cases=[
    check('root and pillars are DEMO, non-executable and no real money',()=>{
      const p=get();return p.mode==='DEMO'&&p.realMoney===false&&p.executable===false&&
        [p.pay,p.nexus,p.intelligence].every(x=>x.mode==='DEMO'&&x.executable===false);
    }),
    check('exact projection contains no contact aliases, request IDs or transport',()=>{
      const p=get();return exact(p,['mode','pay','nexus','intelligence','executable','realMoney'])&&
        exact(p.pay,['mode','kind','amountCents','asset','recipientVerified','submitted','executable'])&&
        exact(p.nexus,['mode','currency','requestedCents','proposedCents','uncoveredCents','participantCount','realConsent','fundsReserved','executable']);
    }),
    check('Pay displays exact fictional MWD 25.00 cents',()=>{
      const p=get().pay;return p.asset==='MWD'&&p.kind==='email'&&p.amountCents===2500;
    }),
    check('Pay makes no verified-recipient or submitted-payment claim',()=>{
      const p=get().pay;return p.recipientVerified===false&&p.submitted===false&&p.executable===false;
    }),
    check('Nexus retains explicit synthetic USD request and two proposed contributors',()=>{
      const p=get().nexus;return p.currency==='USD'&&p.requestedCents===7500&&p.participantCount===2;
    }),
    check('Nexus proposed and uncovered amounts conserve the requested amount',()=>{
      const p=get().nexus;return p.proposedCents===6500&&p.uncoveredCents===1000&&
        p.proposedCents+p.uncoveredCents===p.requestedCents;
    }),
    check('Nexus does not assert real consent or reserved funds',()=>{
      const p=get().nexus;return p.realConsent===false&&p.fundsReserved===false&&p.executable===false;
    }),
    check('Intelligence goal uses exact fictional USD cents and five months',()=>{
      const p=get().intelligence;return p.currency==='USD'&&p.remainingCents===100000&&p.monthlyCents===20000&&p.months===5;
    }),
    check('Intelligence arithmetic feasibility is only under the fixture assumptions',()=>{
      const p=get().intelligence;return p.monthlyGapCents===0&&p.feasibleUnderAssumptions===true;
    }),
    check('Intelligence exposes no source budget or personal advice and executes nothing',()=>{
      const p=get().intelligence;return exact(p,['mode','currency','remainingCents','monthlyCents','months',
        'monthlyGapCents','feasibleUnderAssumptions','individualizedAdvice','automaticAction','executable'])&&
        p.individualizedAdvice===false&&p.automaticAction===false&&p.executable===false;
    }),
    check('root and each independent projection are frozen',()=>{
      const p=get();return [p,p.pay,p.nexus,p.intelligence].every(Object.isFrozen);
    }),
    check('repeat evaluation is deterministic and returns fresh independent projections',()=>{
      const a=get(),b=get();return JSON.stringify(a)===JSON.stringify(b)&&a!==b&&a.pay!==b.pay&&
       a.nexus!==b.nexus&&a.intelligence!==b.intelligence;
    })
  ];
  return Object.freeze(cases);
}
