import { snapshotDemoRecord } from '../demo-data-boundary';
export function simulateSavings(input) {
  const {targetCents,savedCents,months}=snapshotDemoRecord(input,['targetCents','savedCents','months']);
  if (![targetCents,savedCents,months].every(Number.isSafeInteger) || targetCents <= 0 || savedCents < 0 || months <= 0 || months > 600) throw new Error('Invalid scenario');
  const remainingCents = Math.max(0,targetCents-savedCents);
  // Compute the ceiling in exact integer units, including near MAX_SAFE_INTEGER.
  const remaining=BigInt(remainingCents),periods=BigInt(months);
  const monthlyCents=Number((remaining+periods-1n)/periods);
  return Object.freeze({mode:'DEMO',remainingCents,monthlyCents,months,executable:false});
}
