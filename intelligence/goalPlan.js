import { simulateSavings } from './scenario';
import { previewBudget } from './budget';
import { snapshotDemoRecord } from '../demo-data-boundary';

export function previewGoalPlan(input) {
  const {currency,targetCents,savedCents,months,budget}=snapshotDemoRecord(input,
    ['currency','targetCents','savedCents','months','budget']);
  const cashFlow=previewBudget(budget);
  // Goal and budget must be expressed in the same explicit currency. No implicit FX.
  if(!['USD','HNL'].includes(currency)||currency!==cashFlow.currency) throw new Error('Goal currency mismatch');
  const savings=simulateSavings({targetCents,savedCents,months});
  const monthlyGapCents=Math.max(0,savings.monthlyCents-cashFlow.availableCents);
  return Object.freeze({mode:'DEMO',currency:cashFlow.currency,savings,cashFlow,monthlyGapCents,feasibleUnderAssumptions:monthlyGapCents===0&&cashFlow.shortfallCents===0,executable:false});
}
