'use strict';
// DRAFT ONLY. Not imported by App.js, not in the validated APK.
// Grounded in read-only catalog inspection 2026-12-07 of the DEMO quote,
// reconcile and confirm RPC definitions. No RPC invocation here.
// Before integration: review live-session enforcement for reconcile; it
// currently checks auth.uid() and ownership but lacks the explicit live
// session helper used by quote and confirm. Preserve the original APK.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid=x=>typeof x==='string'&&UUID.test(x);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const nonnegative=x=>Number.isSafeInteger(x)&&x>=0;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const keys=['fromAsset','toAsset','amountInMicro','amountOutMicro','feeOutMicro'];
function validAmounts(q){
 return object(q)&&['COIN','STABLE'].includes(q.fromAsset)&&
 ['COIN','STABLE'].includes(q.toAsset)&&q.fromAsset!==q.toAsset&&
 positive(q.amountInMicro)&&q.amountInMicro>=1000000&&q.amountInMicro<=10000000000&&
 positive(q.amountOutMicro)&&nonnegative(q.feeOutMicro);
}
function validQuote(q){
 return validAmounts(q)&&uuid(q.quoteId)&&q.realPaymentsEnabled===false&&q.priceIsReal===false&&
 q.provider==='synthetic_sandbox'&&['quoted','executed'].includes(q.status)&&
 positive(q.grossOutMicro)&&Number.isSafeInteger(q.amountOutMicro+q.feeOutMicro)&&
 q.amountOutMicro+q.feeOutMicro===q.grossOutMicro&&
 typeof q.expiresAt==='string'&&Number.isFinite(Date.parse(q.expiresAt));
}
function validPending(p,actorId){
 return object(p)&&uuid(actorId)&&p.userId===actorId&&validQuote(p.quote);
}
function classifyRecovery(p,actorId,response){
 // Never delete a reference based on the local clock, transport failure,
 // wrong actor, malformed response, mismatched quote, or unknown status.
 const retain={action:'retain_and_review',mayConfirm:false,mayClear:false};
 if(!validPending(p,actorId)||!validAmounts(response)||
 response.mode!=='sandbox_only'||response.realPaymentsEnabled!==false||
 response.quoteId!==p.quote.quoteId||
 !keys.every(k=>response[k]===p.quote[k]))return retain;
 if(response.status==='executed'&&uuid(response.conversionId))
  return {action:'already_executed_refresh',mayConfirm:false,mayClear:true};
 if(response.status==='expired'&&response.conversionId===null&&p.quote.status==='quoted')
  return {action:'expired_no_execution',mayConfirm:false,mayClear:true};
 if(response.status==='quoted'&&response.conversionId===null&&p.quote.status==='quoted')
  return {action:'show_original_and_request_consent',mayConfirm:true,mayClear:false};
 return retain;
}
function validConfirmation(q,response){
 if(!validQuote(q)||!object(response)||response.realPaymentsEnabled!==false||
 response.quoteId!==q.quoteId||!uuid(response.conversionId))return false;
 // The replay RPC currently returns only IDs and the sandbox flag.
 // If amounts are present, reject contradictions rather than ignore them.
 if(response.status==='already_processed')return keys.every(k=>!Object.hasOwn(response,k)||response[k]===q[k]);
 return response.status==='ok'&&keys.every(k=>response[k]===q[k]);
}
// Integration requirements:
// 1. Check current actor, session generation and privacy token before and
//    after every await. Require effective live session enforcement server-side.
// 2. Load the stored reference, reconcile on server, then classify.
// 3. For quoted, show original amount, asset, net and fee. Require consent.
// 4. For executed/expired, clear only the matching local reference under the
//    same active session; refresh balances. Never issue a new confirmation.
// 5. For mismatch/error, preserve reference and block new conversions.
// 6. After confirm, check validConfirmation; retain reference on any failure.
// 7. Existing Android mocks contain partial quote objects. Update fixtures
//    to full reviewed contract and run regression only with authorization.
// 8. Test both directions, malformed amount/flags/IDs, actor/session change,
//    expiry and lost response; no real balances or production operations.
module.exports={validQuote,validPending,classifyRecovery,validConfirmation};
