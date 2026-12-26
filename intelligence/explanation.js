// Deterministic explanation, not a payment instruction.
export function explainGoalPlan(plan) {
 if(!plan||plan.mode!=='DEMO'||plan.executable!==false||!Number.isSafeInteger(plan.monthlyGapCents)||plan.monthlyGapCents<0||!Number.isSafeInteger(plan.cashFlow?.shortfallCents)||plan.cashFlow.shortfallCents<0) throw new Error('Invalid plan');
 const reasons=[];
 if(plan.cashFlow.shortfallCents>0) reasons.push('BUDGET_SHORTFALL');
 if(plan.monthlyGapCents>0) reasons.push('SAVINGS_GAP');
 if(reasons.length===0) reasons.push('FEASIBLE_UNDER_ASSUMPTIONS');
 return Object.freeze({mode:'DEMO',reasons:Object.freeze(reasons),requiresHumanReview:true,executable:false});
}
