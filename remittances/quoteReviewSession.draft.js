// DRAFT local remittance review session. No server, wallet, network, persistence or payment.
// It consumes only a synthetic UI acknowledgment; it NEVER authorizes a transfer.
import {buildRemittanceDraft} from './transferDraft';
import {previewTransferAcknowledgment,isCurrentTransferAcknowledgment} from './transferAcknowledgment';

const REVIEW_WINDOW_MS=60000;
function requireValid(ok) { if(!ok)throw new Error('Invalid local remittance review'); }
function clock(nowMs) {
  requireValid(Number.isSafeInteger(nowMs)&&nowMs>=0);
  return nowMs;
}
function canonicalInput(draft) {
  const q=draft.review.quote,r=draft.recipient;
  return Object.freeze({
    requestId:draft.requestId,
    recipient:Object.freeze({recipientCode:r.recipientCode,country:r.country,deliveryMethod:r.deliveryMethod}),
    quoteInput:Object.freeze({principalCents:q.principalCents,feeCents:q.feeCents,
      rateNumerator:q.rateNumerator,rateDenominator:q.rateDenominator})
  });
}

export function createLocalRemittanceReviewSession() {
  let state='EMPTY', input=null, quote=null, ack=null;
  let reviewAt=null, reviewExpiresAt=null, lastAt=null;
  function invalidate(next='INVALIDATED') {
    state=next;input=null;quote=null;ack=null;reviewAt=null;reviewExpiresAt=null;
  }
  function tick(nowMs) {
    try {
      const time=clock(nowMs);
      requireValid(lastAt===null||time>=lastAt);
      lastAt=time;
      if(reviewExpiresAt!==null&&time>=reviewExpiresAt)invalidate('EXPIRED');
      return time;
    } catch(error) { invalidate();throw error; }
  }
  function open(nextInput,nowMs) {
    // Changing recipient, quote or request invalidates any prior acknowledgment,
    // even if the attempted new input fails validation.
    invalidate();
    const time=tick(nowMs);
    requireValid(Number.isSafeInteger(time+REVIEW_WINDOW_MS));
    const draft=buildRemittanceDraft(nextInput);
    requireValid(draft.mode==='DEMO'&&draft.executable===false&&draft.requiresServerVerification===true);
    input=canonicalInput(draft);
    quote=draft.review.quote;
    reviewAt=time;reviewExpiresAt=time+REVIEW_WINDOW_MS;
    state='REVIEW';
    return snapshot(time);
  }
  function acknowledge(nowMs,accepted) {
    const time=tick(nowMs);
    if(state!=='REVIEW'||accepted!==true){invalidate();throw new Error('Explicit current DEMO review required');}
    try {
      ack=previewTransferAcknowledgment({input,nowMs:time,accepted:true});
      requireValid(ack.executable===false&&ack.requiresServerVerification===true);
      state='ACKNOWLEDGED';
      return snapshot(time);
    } catch(error){invalidate();throw error;}
  }
  function consumeLocalReview(nowMs) {
    const time=tick(nowMs);
    if(state!=='ACKNOWLEDGED'||!isCurrentTransferAcknowledgment({input,acknowledgment:ack,nowMs:time})){
      invalidate();throw new Error('DEMO review missing, stale or already consumed');
    }
    const result=Object.freeze({
      mode:'DEMO',status:'LOCAL_REVIEW_CONSUMED',requestId:input.requestId,
      sourceCurrency:quote.source,destinationCurrency:quote.destination,
      principalCents:quote.principalCents,feeCents:quote.feeCents,totalCents:quote.totalCents,
      recipientCentavos:quote.recipientCentavos,rateNumerator:quote.rateNumerator,rateDenominator:quote.rateDenominator,
      requiresServerQuote:true,requiresServerAuthorization:true,realConsent:false,executable:false
    });
    invalidate('CONSUMED');
    return result;
  }
  function snapshot(nowMs) {
    const time=tick(nowMs);
    return Object.freeze({
      mode:'DEMO',state,reviewAt,reviewExpiresAt,remainingMs:reviewExpiresAt===null?0:reviewExpiresAt-time,
      requestId:input===null?null:input.requestId,quote,recipient:input===null?null:input.recipient,requiresServerVerification:true,executable:false
    });
  }
  return Object.freeze({open,acknowledge,consumeLocalReview,snapshot,reset:()=>invalidate('EMPTY')});
}
