import { previewRemittance } from './quotePreview';
export function reviewRemittance(input) {
 const quote=previewRemittance(input);
 return Object.freeze({mode:'DEMO',quote,disclosure:Object.freeze({sendCents:quote.principalCents,feeCents:quote.feeCents,totalCents:quote.totalCents,receiveCentavos:quote.recipientCentavos,sourceCurrency:'USD',destinationCurrency:'HNL',rateIsIllustrative:true}),requiresServerQuote:true,executable:false});
}
