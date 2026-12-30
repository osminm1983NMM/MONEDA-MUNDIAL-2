// Local review only; no settlement or RPC.
import {previewRemittance} from './quotePreview';
import { snapshotDemoRecord } from '../demo-data-boundary';
export function previewQuoteConfirmation(input) {
 const {quote:rawQuote,quoteId,expiresAtMs,nowMs,accepted}=snapshotDemoRecord(input,['quote','quoteId','expiresAtMs','nowMs','accepted']);
 const quote=snapshotDemoRecord(rawQuote,['mode','source','destination','principalCents','feeCents','totalCents','recipientCentavos','rateNumerator','rateDenominator','executable']);
 if(!quote||quote.mode!=='DEMO'||quote.executable!==false||quote.source!=='USD'||quote.destination!=='HNL'||typeof quoteId!=='string'||!quoteId.trim()||accepted!==true||![expiresAtMs,nowMs].every(v=>Number.isSafeInteger(v)&&v>=0)||nowMs>=expiresAtMs) throw new Error('Invalid confirmation');
 const {principalCents,feeCents,totalCents,recipientCentavos}=quote;
 if(![principalCents,feeCents,totalCents,recipientCentavos].every(Number.isSafeInteger)||principalCents<=0||feeCents<0||recipientCentavos<=0||principalCents+feeCents!==totalCents) throw new Error('Invalid amounts');
 const expected=previewRemittance({principalCents,feeCents,rateNumerator:quote.rateNumerator,rateDenominator:quote.rateDenominator});
 if(expected.recipientCentavos!==recipientCentavos||expected.totalCents!==totalCents)throw new Error('Inconsistent quote');
 return Object.freeze({mode:'DEMO',quoteId,expiresAtMs,principalCents,feeCents,totalCents,recipientCentavos,requiresServerVerification:true,executable:false});
}
