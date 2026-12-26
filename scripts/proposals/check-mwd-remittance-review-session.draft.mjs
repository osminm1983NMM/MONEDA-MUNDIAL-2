// DRAFT: 12 synthetic state-machine cases, owner-approved isolated runner only.
import {createLocalRemittanceReviewSession} from '../../remittances/quoteReviewSession.draft.js';
const id='10000000-0000-4000-8000-000000000010';
function fixture(){return {requestId:id,recipient:{recipientCode:'demo_hn_a',country:'HN',deliveryMethod:'CASH_PICKUP'},
  quoteInput:{principalCents:10000,feeCents:200,rateNumerator:25,rateDenominator:1}};}
function fails(fn){try{fn();return false;}catch{return true;}}
function check(name,fn){try{return Object.freeze({name,passed:fn()===true});}catch{return Object.freeze({name,passed:false});}}
export function runApprovedCases(){
 const cases=[
  check('Open exact fictional USD/HNL quote with a bounded review window',()=>{
    const s=createLocalRemittanceReviewSession(),v=s.open(fixture(),1000);
    return v.state==='REVIEW'&&v.quote.principalCents===10000&&v.quote.totalCents===10200&&
      v.quote.recipientCentavos===250000&&v.reviewExpiresAt===61000&&v.remainingMs===60000&&v.executable===false;
  }),
  check('No local consume before explicit acknowledgment',()=>{
    const s=createLocalRemittanceReviewSession();s.open(fixture(),1000);
    return fails(()=>s.consumeLocalReview(1001))&&s.snapshot(1002).state==='INVALIDATED';
  }),
  check('Acknowledgment can be consumed once but is non-executable',()=>{
    const s=createLocalRemittanceReviewSession();s.open(fixture(),1000);s.acknowledge(1001,true);
    const v=s.consumeLocalReview(1002);
    return v.status==='LOCAL_REVIEW_CONSUMED'&&v.requiresServerQuote===true&&v.requiresServerAuthorization===true&&
      v.realConsent===false&&v.executable===false&&s.snapshot(1002).state==='CONSUMED'&&fails(()=>s.consumeLocalReview(1003));
  }),
  check('Original review expiry wins even for a last-moment acknowledgment',()=>{
    const s=createLocalRemittanceReviewSession();s.open(fixture(),1000);s.acknowledge(60999,true);
    return s.snapshot(61000).state==='EXPIRED'&&fails(()=>s.consumeLocalReview(61000));
  }),
  check('Invalid replacement input destroys prior acknowledgment',()=>{
    const s=createLocalRemittanceReviewSession();s.open(fixture(),1000);s.acknowledge(1001,true);
    const bad=fixture();bad.recipient.country='US';
    return fails(()=>s.open(bad,1002))&&fails(()=>s.consumeLocalReview(1003));
  }),
  check('Recipient and amount change requires a fresh review',()=>{
    const s=createLocalRemittanceReviewSession();s.open(fixture(),1000);s.acknowledge(1001,true);
    const next=fixture();next.recipient.recipientCode='demo_hn_b';next.quoteInput.principalCents=11000;
    s.open(next,1002);
    return s.snapshot(1002).state==='REVIEW'&&fails(()=>s.consumeLocalReview(1003));
  }),
  check('Declining local acknowledgment invalidates the review',()=>{
    const s=createLocalRemittanceReviewSession();s.open(fixture(),1000);
    return fails(()=>s.acknowledge(1001,false))&&s.snapshot(1001).state==='INVALIDATED';
  }),
  check('Backward clock invalidates an acknowledged review',()=>{
    const s=createLocalRemittanceReviewSession();s.open(fixture(),1000);s.acknowledge(1005,true);
    return fails(()=>s.consumeLocalReview(1004))&&s.snapshot(1005).state==='INVALIDATED';
  }),
  check('Caller mutations cannot alter previously captured quote',()=>{
    const s=createLocalRemittanceReviewSession(),original=fixture();s.open(original,1000);
    original.quoteInput.principalCents=99999;original.recipient.recipientCode='changed';
    s.acknowledge(1001,true);const v=s.consumeLocalReview(1002);
    return v.principalCents===10000&&v.totalCents===10200&&v.recipientCentavos===250000;
  }),
  check('Independent review sessions cannot consume each other',()=>{
    const a=createLocalRemittanceReviewSession(),b=createLocalRemittanceReviewSession();
    a.open(fixture(),1000);a.acknowledge(1001,true);b.open(fixture(),1000);
    return fails(()=>b.consumeLocalReview(1001))&&a.consumeLocalReview(1002).executable===false;
  }),
  check('Reset removes the local acknowledgment and quote',()=>{
    const s=createLocalRemittanceReviewSession();s.open(fixture(),1000);s.acknowledge(1001,true);s.reset();
    const v=s.snapshot(1002);return v.state==='EMPTY'&&v.quote===null&&v.remainingMs===0&&fails(()=>s.consumeLocalReview(1002));
  }),
  check('Changed rational rate requires new confirmation even for identical payout',()=>{
    const s=createLocalRemittanceReviewSession();s.open(fixture(),1000);s.acknowledge(1001,true);
    const next=fixture();next.quoteInput.rateNumerator=50;next.quoteInput.rateDenominator=2;
    const v=s.open(next,1002);
    return v.quote.recipientCentavos===250000&&v.quote.rateNumerator===50&&v.state==='REVIEW'&&fails(()=>s.consumeLocalReview(1003));
  })
 ];return Object.freeze(cases);
}
