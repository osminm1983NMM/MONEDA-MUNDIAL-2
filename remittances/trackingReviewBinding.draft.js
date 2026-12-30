// Offline integration boundary: bind the displayed tracking quote to the local
// review session. No provider, identity verification, payment or persistence.
import { snapshotDemoRecord } from '../demo-data-boundary';
import { buildRemittanceDraft } from './transferDraft';

const TERM_FIELDS=['mode','sourceCurrency','destinationCurrency','principalMinor','feeMinor','totalMinor',
  'destinationMinor','rateNumerator','rateDenominator','roundingPolicy','fxRateVerified','executable'];
const VIEW_FIELDS=['mode','banner','orderId','status','statusLabel','sourceCurrency','destinationCurrency',
  'principalMinor','feeMinor','totalMinor','destinationMinor','lastEventAtMs','uniqueEvents','terminal',
  'settlementAuthorized','refundAuthorized','providerVerified'];
const ORDER_PREFIX='demo-order000000000000';
const MAX_REVISION=0xffffffffffff;

function numeric(value,allowZero=false){
  if(typeof value!=='string'||value.length<1||value.length>9||/[^0-9]/.test(value)||
     (value.length>1&&value[0]==='0')||(!allowZero&&value==='0'))
    throw new TypeError('Invalid fictional quote amount');
  const n=Number(value);
  if(!Number.isSafeInteger(n))throw new TypeError('Invalid fictional quote amount');
  return n;
}
export function bindTrackingReview(input){
  const {terms:rawTerms,tracking:rawTracking,revision}=snapshotDemoRecord(input,['terms','tracking','revision']);
  const terms=snapshotDemoRecord(rawTerms,TERM_FIELDS),tracking=snapshotDemoRecord(rawTracking,VIEW_FIELDS);
  if(!Number.isSafeInteger(revision)||revision<0||revision>MAX_REVISION||
     tracking.orderId!==ORDER_PREFIX+String(revision)||tracking.status!=='QUOTED'||tracking.terminal!==false||
     tracking.uniqueEvents!==0||tracking.mode!=='SYNTHETIC'||terms.mode!=='SYNTHETIC'||
     tracking.settlementAuthorized!==false||tracking.refundAuthorized!==false||tracking.providerVerified!==false||
     terms.fxRateVerified!==false||terms.executable!==false||terms.roundingPolicy!=='HALF_UP_TO_HNL_MINOR'||
     terms.sourceCurrency!=='USD'||terms.destinationCurrency!=='HNL'||
     tracking.sourceCurrency!==terms.sourceCurrency||tracking.destinationCurrency!==terms.destinationCurrency||
     ['principalMinor','feeMinor','totalMinor','destinationMinor'].some(k=>tracking[k]!==terms[k]))
    throw new Error('Tracking quote is not eligible for local review');
  const principalCents=numeric(terms.principalMinor),feeCents=numeric(terms.feeMinor,true);
  const totalCents=numeric(terms.totalMinor),recipientCentavos=numeric(terms.destinationMinor);
  const rateNumerator=numeric(terms.rateNumerator),rateDenominator=numeric(terms.rateDenominator);
  if(principalCents<100||principalCents>100000)throw new Error('Fictional quote outside local amount range');
  // Stable per local order revision; not a server-generated idempotency key.
  const requestId='10000000-0000-4000-8000-'+revision.toString(16).padStart(12,'0');
  const draftInput=Object.freeze({requestId,
    recipient:Object.freeze({recipientCode:'demo_hn_local',country:'HN',deliveryMethod:'CASH_PICKUP'}),
    quoteInput:Object.freeze({principalCents,feeCents,rateNumerator,rateDenominator})});
  const draft=buildRemittanceDraft(draftInput),q=draft.review.quote;
  if(draft.mode!=='DEMO'||draft.executable!==false||draft.requiresServerVerification!==true||
     q.totalCents!==totalCents||q.recipientCentavos!==recipientCentavos||
     q.source!==terms.sourceCurrency||q.destination!==terms.destinationCurrency)
    throw new Error('Tracking and review quote mismatch');
  const contextKey=[tracking.orderId,requestId,principalCents,feeCents,totalCents,recipientCentavos,rateNumerator,rateDenominator].join(':');
  return Object.freeze({mode:'DEMO',contextKey,orderId:tracking.orderId,input:draftInput,quote:q,recipient:draft.recipient,executable:false});
}
