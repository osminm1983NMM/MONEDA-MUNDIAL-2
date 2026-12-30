// Illustrative quote in integer minor units; no live FX or payment.
import { snapshotDemoRecord } from '../demo-data-boundary';
export function previewRemittance(input) {
 const {principalCents,feeCents,rateNumerator,rateDenominator}=snapshotDemoRecord(input,['principalCents','feeCents','rateNumerator','rateDenominator']);
 if(![principalCents,feeCents,rateNumerator,rateDenominator].every(Number.isSafeInteger)||principalCents<=0||feeCents<0||rateNumerator<=0||rateDenominator<=0) throw new Error('Invalid quote');
 const total=principalCents+feeCents;
 const product=BigInt(principalCents)*BigInt(rateNumerator);
 if(!Number.isSafeInteger(total)||product>BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Overflow');
 // Match the tracking FX model: half-up to the nearest HNL minor unit.
 const denominator=BigInt(rateDenominator);
 const remainder=product%denominator;
 const rounded=product/denominator+(2n*remainder>=denominator?1n:0n);
 if(rounded<=0n||rounded>BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Amount below minimum or overflow');
 const recipientCentavos=Number(rounded);
 return Object.freeze({mode:'DEMO',source:'USD',destination:'HNL',principalCents,feeCents,totalCents:total,recipientCentavos,rateNumerator,rateDenominator,executable:false});
}
