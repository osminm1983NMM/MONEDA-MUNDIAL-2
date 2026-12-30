// Pure illustrative monthly cash-flow calculation.
import { snapshotDemoRecord } from '../demo-data-boundary';
export function previewBudget(input) {
  const {incomeCents,essentialCents,debtCents,reserveCents,currency}=snapshotDemoRecord(input,
    ['incomeCents','essentialCents','debtCents','reserveCents','currency']);
  const values=[incomeCents,essentialCents,debtCents,reserveCents];
  if(!values.every(v=>Number.isSafeInteger(v)&&v>=0)||!['USD','HNL'].includes(currency)) throw new Error('Invalid budget');
  const obligations=essentialCents+debtCents+reserveCents;
  if(!Number.isSafeInteger(obligations)) throw new Error('Budget overflow');
  const net=incomeCents-obligations;
  return Object.freeze({mode:'DEMO',currency,availableCents:Math.max(0,net),shortfallCents:Math.max(0,-net),executable:false});
}
