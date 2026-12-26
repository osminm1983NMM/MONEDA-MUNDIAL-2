// Draft Jest-style cases; not auto-discovered or wired to CI.
// Separate owner authorization and isolated test tooling are required.
import { createDemoPayGateway } from '../payGateway';
import { buildCommitment } from '../../nexus/commitment';
import { previewAllocation } from '../../nexus/allocation';
import { buildSupportRequest } from '../../nexus/request';
import { previewConsent } from '../../nexus/consentPreview';
import { previewGoalPlan } from '../../intelligence/goalPlan';

const requestId='12345678-1234-4234-8234-123456789abc';
const intent={mode:'DEMO',asset:'MWD',amountCents:100,requestId,kind:'phone',alias:'+13015550123'};
const token='A'.repeat(43);
function payFixture(){
 const transport={mode:'DEMO',resolveRecipient:jest.fn(async()=>({token})),
  confirmTransfer:jest.fn(async()=>({status:'demo'}))};
 return {transport,gateway:createDemoPayGateway(transport)};
}
const member=()=>buildCommitment({memberId:'example-member-1',limitCents:500,currency:'USD',consent:true});
const request=()=>buildSupportRequest({requestId,amountCents:800,currency:'USD',nowMs:1000,expiresAtMs:2000});
const consent=()=>({request:request(),memberId:'example-member-1',amountCents:400,commitment:member(),nowMs:1100,accepted:true});
const budget={currency:'USD',incomeCents:1100,essentialCents:400,debtCents:200,reserveCents:100};
const goal={currency:'USD',targetCents:900,savedCents:100,months:2,budget};

describe('Pay local draft boundaries',()=>{
 test('valid intent is copied into a frozen canonical snapshot',async()=>{
  const {gateway,transport}=payFixture();
  await gateway.confirm(intent,token,true);
  const [reviewed]=transport.confirmTransfer.mock.calls[0];
  expect(reviewed).toEqual(intent);
  expect(reviewed).not.toBe(intent);
  expect(Object.isFrozen(reviewed)).toBe(true);
 });
 test('invalid cents never reach either transport method',async()=>{
  const {gateway,transport}=payFixture();
  for(const amountCents of [-1,0,1.5,100000001,Number.MAX_SAFE_INTEGER+1]){
   const bad={...intent,amountCents};
   await expect(gateway.resolve(bad)).rejects.toThrow();
   await expect(gateway.confirm(bad,token,true)).rejects.toThrow();
  }
  expect(transport.resolveRecipient).not.toHaveBeenCalled();
  expect(transport.confirmTransfer).not.toHaveBeenCalled();
 });
 test('malformed alias, request ID or extra flags never reach transport',async()=>{
  const {gateway,transport}=payFixture();
  for(const bad of [{...intent,alias:'invalid'},{...intent,requestId:'bad'},{...intent,realMoneyEnabled:true}]){
   await expect(gateway.resolve(bad)).rejects.toThrow();
  }
  expect(transport.resolveRecipient).not.toHaveBeenCalled();
 });
 test('transport that no longer declares DEMO is blocked',async()=>{
  const {gateway,transport}=payFixture();
  transport.mode='LIVE';
  await expect(gateway.confirm(intent,token,true)).rejects.toThrow();
  expect(transport.confirmTransfer).not.toHaveBeenCalled();
 });
});

describe('Nexus local consent boundaries',()=>{
 test('member identifier must be canonical and duplicates are rejected',()=>{
  expect(()=>buildCommitment({memberId:' example-member-1',limitCents:500,currency:'USD',consent:true})).toThrow();
  expect(()=>previewAllocation({amountCents:800,currency:'USD',commitments:[member(),member()]})).toThrow();
 });
 test('revoked or nonrevocable drafts cannot allocate',()=>{
  for(const bad of [{...member(),status:'REVOKED'},{...member(),revocable:false}]){
   expect(()=>previewAllocation({amountCents:800,currency:'USD',commitments:[bad]})).toThrow();
  }
 });
 test('consent stays preview only and rejects executable or expired requests',()=>{
  const valid=previewConsent(consent());
  expect(valid.executable).toBe(false);
  expect(valid.requiresServerAuthorization).toBe(true);
  expect(()=>previewConsent({...consent(),request:{...request(),executable:true}})).toThrow();
  expect(()=>previewConsent({...consent(),nowMs:2000})).toThrow();
 });
 test('currency mismatch and wrong member cannot be presented as consent',()=>{
  expect(()=>previewConsent({...consent(),commitment:{...member(),currency:'HNL'}})).toThrow();
  expect(()=>previewConsent({...consent(),memberId:'example-member-2'})).toThrow();
 });
});

describe('Intelligence local currency boundaries',()=>{
 test('matching explicit goal currency retains illustrative results',()=>{
  const result=previewGoalPlan(goal);
  expect(result.currency).toBe('USD');
  expect(result.savings.monthlyCents).toBe(400);
  expect(result.monthlyGapCents).toBe(0);
  expect(result.executable).toBe(false);
 });
 test('missing or mixed currencies cannot be combined without FX',()=>{
  expect(()=>previewGoalPlan({...goal,currency:undefined})).toThrow();
  expect(()=>previewGoalPlan({...goal,currency:'HNL'})).toThrow();
 });
});
