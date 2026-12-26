import { previewGoalPlan } from './goalPlan';
import { previewAllocation } from '../nexus/allocation';

// Same-currency illustrative coordination only; commitments are not funds.
export function previewFamilyGoal({goal,budget,commitments}) {
 const plan=previewGoalPlan({...goal,budget});
 const gap=plan.monthlyGapCents+plan.cashFlow.shortfallCents;
 if(!Number.isSafeInteger(gap))throw new Error('Family goal overflow');
 const allocation=gap===0?null:previewAllocation({amountCents:gap,currency:plan.currency,commitments});
 return Object.freeze({mode:'DEMO',plan,allocation,combinedMonthlyNeedCents:gap,budgetShortfallCents:plan.cashFlow.shortfallCents,uncoveredMonthlyCents:allocation?allocation.uncoveredCents:0,requiresFreshConsent:true,executable:false});
}
