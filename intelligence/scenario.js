export function simulateSavings({targetCents,savedCents,months}) {
  if (![targetCents,savedCents,months].every(Number.isSafeInteger) || targetCents <= 0 || savedCents < 0 || months <= 0 || months > 600) throw new Error('Invalid scenario');
  const remainingCents = Math.max(0,targetCents-savedCents);
  return Object.freeze({mode:'DEMO',remainingCents,monthlyCents:Math.ceil(remainingCents/months),months,executable:false});
}
