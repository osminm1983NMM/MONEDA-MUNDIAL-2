// Illustrative quote in integer minor units; no live FX or payment.
import { snapshotDemoRecord } from '../demo-data-boundary';
export function previewRemittance(input) {
 const {principalCents,feeCents,rateNumerator,rateDenominator}=snapshotDemoRecord(input,['principalCents','feeCents','rateNumerator','rateDenominator']);
 if(![principalCents,feeCents,rateNumerator,rateDenominator].every(Number.isSafeInteger)||principalCents<=0||feeCents<0||rateNumerator<=0||rateDenominator<=0) throw new Error('Invalid quote');
 const total=principalCents+feeCents, product=principalCents*rateNumerator;
 if(!Number.isSafeInteger(total)||!Number.isSafeInteger(product)) throw new Error('Overflow');
 const recipientCentavos=Math.floor(product/rateDenominator);
 if(recipientCentavos<=0) throw new Error('Amount below minimum');
 return Object.freeze({mode:'DEMO',source:'USD',destination:'HNL',principalCents,feeCents,totalCents:total,recipientCentavos,rateNumerator,rateDenominator,executable:false});
}
