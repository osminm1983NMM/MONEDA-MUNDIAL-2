'use strict';
// Synthetic checks only; requires explicit authorization before execution.
if(process.argv.length!==3||process.argv[2]!=='MWD_INTEGRATED_DISPLAY_12_AUTHORIZED')throw Error('Explicit owner authorization required');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {buildIntegratedDisplay,reviewIntegratedDisplay:review}=require('./mwd-integrated-display-gate.manual.cjs');
const {buildFxPreview}=require('./mwd-fx-preview-projection.manual.cjs');
const {buildDigitalPreview}=require('./mwd-digital-preview-projection.manual.cjs');
const fx=()=>({mode:'SYNTHETIC',status:'FIXTURE_MATCH',realMoneyEnabled:false,amounts:{usd:'USD 0.00',hnl:'HNL 2500.00'},notice:'fixture',recoveryNotice:'fixture'});
const digital=()=>({mode:'SYNTHETIC',status:'SCENARIO_ONLY',realMoneyEnabled:false,values:{arithmeticCovered:true,pendingUsdMinor:'1000',reservedUnits:'100'},notice:'fixture'});
function blocked(f,d){const r=review(f,d);assert.equal(r.status,'REVIEW_REQUIRED');assert.equal(r.fx,null);assert.equal(r.digital,null);assert.equal(r.realMoneyEnabled,false);}
test('01 FX fixture reconciles net and gross separately',()=>{const r=buildFxPreview();assert.equal(r.status,'FIXTURE_MATCH');assert.deepEqual(r.amounts,fx().amounts);});
test('02 digital fixture produces only scenario values',()=>{const r=buildDigitalPreview();assert.equal(r.status,'SCENARIO_ONLY');assert.deepEqual(r.values,digital().values);});
test('03 integrated actual fixture ready only as DEMO',()=>{const r=buildIntegratedDisplay();assert.equal(r.status,'READY_FOR_DEMO');assert.equal(r.realMoneyEnabled,false);assert.deepEqual(r.fx.amounts,fx().amounts);assert.deepEqual(r.digital.values,digital().values);});
test('04 FX unavailable hides both financial panels',()=>{blocked({...fx(),status:'REVIEW_REQUIRED',amounts:null},digital());});
test('05 digital unavailable hides both financial panels',()=>{blocked(fx(),{...digital(),status:'REVIEW_REQUIRED',values:null});});
test('06 live mode and enabled real money rejected',()=>{blocked({...fx(),mode:'LIVE'},digital());blocked(fx(),{...digital(),realMoneyEnabled:true});});
test('07 incorrect currency, negative and noncanonical amounts rejected',()=>{for(const usd of ['HNL 0.00','USD -1.00','USD 00.00','USD 1.0'])blocked({...fx(),amounts:{...fx().amounts,usd}},digital());});
test('08 malformed digital values rejected',()=>{for(const reservedUnits of ['-1','01',1,'1e2'])blocked(fx(),{...digital(),values:{...digital().values,reservedUnits}});blocked(fx(),{...digital(),values:{...digital().values,arithmeticCovered:'true'}});});
test('09 extra operational fields and missing data rejected',()=>{blocked({...fx(),payoutAuthorized:true},digital());blocked(null,digital());blocked(fx(),null);});
test('10 input notices cannot replace DEMO disclosure',()=>{const r=review({...fx(),notice:'Real payment confirmed',recoveryNotice:'Recovered'}, {...digital(),notice:'Verified reserves'});assert.equal(r.status,'READY_FOR_DEMO');assert.match(r.fx.notice,/DEMO/);assert.match(r.fx.recoveryNotice,/no verificada/);assert.match(r.digital.notice,/no verificados/);assert.doesNotMatch(JSON.stringify(r),/Real payment confirmed|Recovered|Verified reserves/);});
test('11 immutable output and input untouched',()=>{const f=fx(),d=digital(),before=JSON.stringify([f,d]),r=review(f,d);assert.equal(JSON.stringify([f,d]),before);for(const x of [r,r.fx,r.fx.amounts,r.digital,r.digital.values])assert.ok(Object.isFrozen(x));});
test('12 accessor input blocked without invocation',()=>{const f=fx();let called=false;Object.defineProperty(f,'notice',{enumerable:true,get(){called=true;return 'bad';}});blocked(f,digital());assert.equal(called,false);});
