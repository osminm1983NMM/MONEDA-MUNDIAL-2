// Acknowledgment of a fictional local review only. Never a payment authorization.
import { buildRemittanceDraft } from './transferDraft';
import { previewQuoteConfirmation } from './quoteConfirmation';

const ACK_MS=60000;
const FIELDS=['mode','quoteId','issuedAtMs','expiresAtMs','recipientCode','recipientCountry',
 'deliveryMethod','sourceCurrency','destinationCurrency','principalCents','feeCents',
 'totalCents','recipientCentavos','rateNumerator','rateDenominator',
 'requiresServerVerification','executable'];
function exactDataRecord(record){
 return !!record&&Object.getPrototypeOf(record)===Object.prototype&&
  Reflect.ownKeys(record).length===FIELDS.length&&
  FIELDS.every(k=>Object.hasOwn(record,k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(record,k),'value'));
}
function clock(nowMs){
 if(!Number.isSafeInteger(nowMs)||nowMs<0)throw Error('Invalid local clock');
}
export function previewTransferAcknowledgment({input,nowMs,accepted}){
 clock(nowMs);
 if(!Number.isSafeInteger(nowMs+ACK_MS))throw Error('Invalid local expiry');
 const draft=buildRemittanceDraft(input),quote=draft.review.quote,recipient=draft.recipient;
 const confirmation=previewQuoteConfirmation({quote,quoteId:draft.requestId,
  nowMs,expiresAtMs:nowMs+ACK_MS,accepted});
 // Capture the rational FX representation, even when two rates round to
 // the same displayed payout, as well as all recipient and currency fields.
 return Object.freeze({
  mode:confirmation.mode,quoteId:confirmation.quoteId,issuedAtMs:nowMs,
  expiresAtMs:confirmation.expiresAtMs,recipientCode:recipient.recipientCode,
  recipientCountry:recipient.country,deliveryMethod:recipient.deliveryMethod,
  sourceCurrency:quote.source,destinationCurrency:quote.destination,
  principalCents:confirmation.principalCents,feeCents:confirmation.feeCents,
  totalCents:confirmation.totalCents,recipientCentavos:confirmation.recipientCentavos,
  rateNumerator:quote.rateNumerator,rateDenominator:quote.rateDenominator,
  requiresServerVerification:true,executable:false
 });
}
export function isCurrentTransferAcknowledgment({input,acknowledgment,nowMs}){
 try{
  clock(nowMs);
  if(!exactDataRecord(acknowledgment)||
     !Number.isSafeInteger(acknowledgment.issuedAtMs)||
     !Number.isSafeInteger(acknowledgment.expiresAtMs)||
     nowMs<acknowledgment.issuedAtMs||nowMs>=acknowledgment.expiresAtMs)
   return false;
  const expected=previewTransferAcknowledgment({input,nowMs:acknowledgment.issuedAtMs,accepted:true});
  return FIELDS.every(k=>acknowledgment[k]===expected[k]);
 }catch{return false;}
}
