// Local review only; no settlement or RPC.
export function previewQuoteConfirmation({quote,quoteId,expiresAtMs,nowMs,accepted}) {
 if(!quote||quote.mode!=='DEMO'||quote.executable!==false||quote.source!=='USD'||quote.destination!=='HNL'||typeof quoteId!=='string'||!quoteId.trim()||accepted!==true||![expiresAtMs,nowMs].every(v=>Number.isSafeInteger(v)&&v>=0)||nowMs>=expiresAtMs) throw new Error('Invalid confirmation');
 const {principalCents,feeCents,totalCents,recipientCentavos}=quote;
 if(![principalCents,feeCents,totalCents,recipientCentavos].every(Number.isSafeInteger)||principalCents<=0||feeCents<0||recipientCentavos<=0||principalCents+feeCents!==totalCents) throw new Error('Invalid amounts');
 return Object.freeze({mode:'DEMO',quoteId,expiresAtMs,principalCents,feeCents,totalCents,recipientCentavos,requiresServerVerification:true,executable:false});
}
