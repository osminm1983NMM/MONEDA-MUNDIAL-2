// Manual isolated checks; imported only by the separately approved pinned runner.
import {createDemoPayGateway} from '../../pay/payGateway';
import {buildCommitment} from '../../nexus/commitment';
import {previewAllocation} from '../../nexus/allocation';
import {buildSupportRequest} from '../../nexus/request';
import {previewConsent} from '../../nexus/consentPreview';
import {previewGoalPlan} from '../../intelligence/goalPlan';
import {previewTransferAcknowledgment,isCurrentTransferAcknowledgment} from '../../remittances/transferAcknowledgment';
import {buildRemittanceDraft} from '../../remittances/transferDraft';

if(typeof process!=='undefined'||typeof require!=='undefined'||typeof fetch!=='undefined')
 throw Error('Expected restricted test context');

const tests=[];
function test(name,fn){tests.push({name,fn});}
function equal(actual,expected){if(!Object.is(actual,expected))throw Error('Unexpected value');}
function check(value){if(value!==true)throw Error('Assertion failed');}
function throws(fn){let failed=false;try{fn();}catch{failed=true;}check(failed);}
async function rejects(fn){let failed=false;try{await fn();}catch{failed=true;}check(failed);}

const id='12345678-1234-4234-8234-123456789abc';
const id2='12345678-1234-4234-8234-123456789abd';
const token='A'.repeat(43);
const intent={mode:'DEMO',asset:'MWD',amountCents:100,requestId:id,kind:'phone',alias:'+13015550123'};
function payFixture(){
 const calls=[];
 const transport={mode:'DEMO',async resolveRecipient(x){calls.push(['resolve',x]);return {token};},
  async confirmTransfer(x,t){calls.push(['confirm',x,t]);return {status:'demo'};}};
 return {gateway:createDemoPayGateway(transport),transport,calls};
}
const member=()=>buildCommitment({memberId:'example-member-1',limitCents:500,currency:'USD',consent:true});
const request=()=>buildSupportRequest({requestId:id,amountCents:800,currency:'USD',nowMs:1000,expiresAtMs:2000});
const consent=()=>({request:request(),memberId:'example-member-1',amountCents:400,commitment:member(),nowMs:1100,accepted:true});
const budget={currency:'USD',incomeCents:1100,essentialCents:400,debtCents:200,reserveCents:100};
const goal={currency:'USD',targetCents:900,savedCents:100,months:2,budget};
const remittance={requestId:id,recipient:{recipientCode:'DEMO-HN-01',country:'HN',deliveryMethod:'CASH_PICKUP'},
 quoteInput:{principalCents:1,feeCents:2,rateNumerator:25,rateDenominator:1}};
const acknowledge=(input=remittance)=>previewTransferAcknowledgment({input,nowMs:1000,accepted:true});
const current=(input=remittance,acknowledgment=acknowledge(),nowMs=1001)=>
 isCurrentTransferAcknowledgment({input,acknowledgment,nowMs});

test('Pay: canonical immutable intent',async()=>{
 const f=payFixture();await f.gateway.confirm(intent,token,true);
 equal(f.calls.length,1);equal(f.calls[0][0],'confirm');equal(f.calls[0][2],token);
 const x=f.calls[0][1];check(x!==intent);check(Object.isFrozen(x));
 for(const key of Object.keys(intent))equal(x[key],intent[key]);
});
test('Pay: invalid integer amounts blocked',async()=>{
 const f=payFixture();
 for(const amountCents of [-1,0,1.5,100000001,Number.MAX_SAFE_INTEGER+1]){
  const bad={...intent,amountCents};
  await rejects(()=>f.gateway.resolve(bad));await rejects(()=>f.gateway.confirm(bad,token,true));
 }
 equal(f.calls.length,0);
});
test('Pay: invalid alias, identifier and extra flag blocked',async()=>{
 const f=payFixture();
 for(const bad of [{...intent,alias:'invalid'},{...intent,requestId:'bad'},{...intent,realMoneyEnabled:true}])
  await rejects(()=>f.gateway.resolve(bad));
 equal(f.calls.length,0);
});
test('Pay: transport no longer DEMO blocked',async()=>{
 const f=payFixture();f.transport.mode='LIVE';
 await rejects(()=>f.gateway.confirm(intent,token,true));equal(f.calls.length,0);
});
test('Nexus: ambiguous ID and duplicate commitments blocked',()=>{
 throws(()=>buildCommitment({memberId:' example-member-1',limitCents:500,currency:'USD',consent:true}));
 throws(()=>previewAllocation({amountCents:800,currency:'USD',commitments:[member(),member()]}));
});
test('Nexus: revoked and nonrevocable drafts blocked',()=>{
 for(const bad of [{...member(),status:'REVOKED'},{...member(),revocable:false}])
  throws(()=>previewAllocation({amountCents:800,currency:'USD',commitments:[bad]}));
});
test('Nexus: consent is preview only and expiry is enforced',()=>{
 const valid=previewConsent(consent());equal(valid.executable,false);equal(valid.requiresServerAuthorization,true);
 throws(()=>previewConsent({...consent(),request:{...request(),executable:true}}));
 throws(()=>previewConsent({...consent(),nowMs:2000}));
});
test('Nexus: currency and identity mismatch blocked',()=>{
 throws(()=>previewConsent({...consent(),commitment:{...member(),currency:'HNL'}}));
 throws(()=>previewConsent({...consent(),memberId:'example-member-2'}));
});
test('Intelligence: exact same-currency illustrative plan',()=>{
 const x=previewGoalPlan(goal);
 equal(x.currency,'USD');equal(x.savings.monthlyCents,400);equal(x.monthlyGapCents,0);equal(x.executable,false);
});
test('Intelligence: missing and mixed goal currencies blocked',()=>{
 throws(()=>previewGoalPlan({...goal,currency:undefined}));throws(()=>previewGoalPlan({...goal,currency:'HNL'}));
});
test('Remittance: immutable local acknowledgment, no payment',()=>{
 const a=acknowledge();equal(current(remittance,a),true);check(Object.isFrozen(a));
 equal(a.sourceCurrency,'USD');equal(a.destinationCurrency,'HNL');
 equal(a.requiresServerVerification,true);equal(a.executable,false);
});
test('Remittance: FX change blocked even with equal rounded payout',()=>{
 const changed={...remittance,quoteInput:{...remittance.quoteInput,rateNumerator:251,rateDenominator:10}};
 equal(buildRemittanceDraft(remittance).review.quote.recipientCentavos,
  buildRemittanceDraft(changed).review.quote.recipientCentavos);
 equal(current(changed),false);
});
test('Remittance: changed beneficiary, country or delivery blocked',()=>{
 for(const recipient of [{...remittance.recipient,recipientCode:'DEMO-HN-02'},
   {...remittance.recipient,deliveryMethod:'BANK_DEPOSIT'},{...remittance.recipient,country:'US'}])
  equal(current({...remittance,recipient}),false);
});
test('Remittance: changed request identity blocked',()=>equal(current({...remittance,requestId:id2}),false));
test('Remittance: changed principal or fee blocked',()=>{
 for(const quoteInput of [{...remittance.quoteInput,principalCents:2},{...remittance.quoteInput,feeCents:3}])
  equal(current({...remittance,quoteInput}),false);
});
test('Remittance: expiry boundary and clock rollback',()=>{
 const a=acknowledge();equal(current(remittance,a,60999),true);
 equal(current(remittance,a,61000),false);equal(current(remittance,a,999),false);
});
test('Remittance: modified amount, expiry, extra or executable field blocked',()=>{
 const a=acknowledge();
 for(const bad of [{...a,expiresAtMs:a.expiresAtMs+1},{...a,totalCents:a.totalCents+1},
   {...a,executable:true},{...a,unexpected:true}])equal(current(remittance,bad),false);
});
test('Remittance: explicit acceptance and safe clock required',()=>{
 throws(()=>previewTransferAcknowledgment({input:remittance,nowMs:1000,accepted:false}));
 throws(()=>previewTransferAcknowledgment({input:remittance,nowMs:Number.MAX_SAFE_INTEGER,accepted:true}));
});

export async function runApprovedCases(){
 const results=[];
 for(const {name,fn} of tests){
  try{await fn();results.push({name,passed:true});}
  catch{results.push({name,passed:false});}
 }
 return results;
}
