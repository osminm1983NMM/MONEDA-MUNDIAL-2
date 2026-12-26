import { simulateSavings } from './scenario';
import { previewBudget } from './budget';

export function previewGoalPlan({targetCents,savedCents,months,budget}) {
  const cashFlow=previewBudget(budget);
  const savings=simulateSavings({targetCents,savedCents,months});
  const monthlyGapCents=Math.max(0,savings.monthlyCents-cashFlow.availableCents);
  return Object.freeze({mode:'DEMO',currency:cashFlow.currency,savings,cashFlow,monthlyGapCents,feasibleUnderAssumptions:monthlyGapCents===0&&cashFlow.shortfallCents===0,executable:false});
}
