// Draft Jest-style local cases. No automatic workflow or financial execution.
import { previewTransferAcknowledgment,isCurrentTransferAcknowledgment } from '../transferAcknowledgment';
import { buildRemittanceDraft } from '../transferDraft';

const requestId='12345678-1234-4234-8234-123456789abc';
const otherRequestId='12345678-1234-4234-8234-123456789abd';
const input={requestId,recipient:{recipientCode:'DEMO-HN-01',country:'HN',deliveryMethod:'CASH_PICKUP'},
 quoteInput:{principalCents:1,feeCents:2,rateNumerator:25,rateDenominator:1}};
const issue=(data=input)=>previewTransferAcknowledgment({input:data,nowMs:1000,accepted:true});
const current=(data=input,acknowledgment=issue(),nowMs=1001)=>
 isCurrentTransferAcknowledgment({input:data,acknowledgment,nowMs});

describe('Exact local DEMO acknowledgment boundaries',()=>{
 test('valid acknowledgment is immutable and never authorizes payment',()=>{
  const a=issue();
  expect(current(input,a)).toBe(true);expect(Object.isFrozen(a)).toBe(true);
  expect(a.sourceCurrency).toBe('USD');expect(a.destinationCurrency).toBe('HNL');
  expect(a.requiresServerVerification).toBe(true);expect(a.executable).toBe(false);
 });
 test('rejects changed FX representation even if rounded payout is identical',()=>{
  const changed={...input,quoteInput:{...input.quoteInput,rateNumerator:251,rateDenominator:10}};
  const oldQuote=buildRemittanceDraft(input).review.quote;
  const newQuote=buildRemittanceDraft(changed).review.quote;
  expect(oldQuote.recipientCentavos).toBe(newQuote.recipientCentavos);
  expect(current(changed)).toBe(false);
 });
 test('rejects changed beneficiary, destination or delivery method',()=>{
  for(const recipient of [{...input.recipient,recipientCode:'DEMO-HN-02'},
    {...input.recipient,deliveryMethod:'BANK_DEPOSIT'},{...input.recipient,country:'US'}]){
   expect(current({...input,recipient})).toBe(false);
  }
 });
 test('rejects changed request identity',()=>{
  expect(current({...input,requestId:otherRequestId})).toBe(false);
 });
 test('rejects changed principal or fee',()=>{
  for(const quoteInput of [{...input.quoteInput,principalCents:2},{...input.quoteInput,feeCents:3}]){
   expect(current({...input,quoteInput})).toBe(false);
  }
 });
 test('expires at the exact boundary and rejects local clock rollback',()=>{
  const a=issue();
  expect(current(input,a,60999)).toBe(true);
  expect(current(input,a,61000)).toBe(false);
  expect(current(input,a,999)).toBe(false);
 });
 test('rejects modified expiry or amount and executable flags',()=>{
  const a=issue();
  for(const bad of [{...a,expiresAtMs:a.expiresAtMs+1},
    {...a,totalCents:a.totalCents+1},{...a,executable:true},{...a,unexpected:true}]){
   expect(current(input,bad)).toBe(false);
  }
 });
 test('explicit acceptance and safe local expiry are required',()=>{
  expect(()=>previewTransferAcknowledgment({input,nowMs:1000,accepted:false})).toThrow();
  expect(()=>previewTransferAcknowledgment({input,nowMs:Number.MAX_SAFE_INTEGER,accepted:true})).toThrow();
 });
});
