'use strict';
// MANUAL ONLY. Run explicitly after authorization. No CI registration,
// sockets, database, credentials, real money, APK or production imports.
// Exercises the actual draft trust/repository/read/presentation composition.
const assert=require('node:assert/strict');
const {createSyntheticLinkRepository}=require('./identity-link-repository.draft.cjs');
const {createLabFixtureTrust,createSyntheticLabFinancialReadRuntime}=require('./identity-lab-financial-read-runtime.draft.cjs');
const {createSyntheticFinancialPresentationHost}=require('./identity-financial-presentation-host.draft.cjs');
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const identity=(service,name)=>Object.freeze({environment:'synthetic',service,
  issuer:'fixture:'+service+'-issuer',subject:'fixture:'+name});
function run(){
  let now=1000, count=0;
  const clock=()=>now,repository=createSyntheticLinkRepository();
  const sessions=new Map(),handles=new WeakMap();
  const authority={
    resolveFixture(handle,service){const s=sessions.get(handles.get(handle));return s?.service===service?s:null;},
    currentSession(sessionId,service){const s=sessions.get(sessionId);return s?.service===service?s:null;}
  };
  const trust=createLabFixtureTrust({environment:'synthetic',authority,clock,
    policy:{maxAuthAgeMs:2000,maxContextAgeMs:100,services:{
      lab:{issuer:'fixture:lab-issuer',audience:'fixture:lab-audience'},
      demo:{issuer:'fixture:demo-issuer',audience:'fixture:demo-audience'}}}});
  function login(actor,suffix){
    const handle=Object.freeze({}),sessionId='fixture:session-'+suffix;
    sessions.set(sessionId,Object.freeze({...actor,audience:'fixture:'+actor.service+'-audience',
      sessionId,sessionVersion:1,active:true,authenticatedAtMs:now,expiresAtMs:3000}));
    handles.set(handle,sessionId);
    return {handle,sessionId};
  }
  function pair(n,name){
    const actor=identity('lab',name+'-lab'),peer=identity('demo',name+'-demo');
    const root=id(n),session=login(actor,name);
    const intent=id(n+100),proof='b'.repeat(64);
    // Seed already-verified synthetic facts through the real transaction
    // methods. This does NOT test the separate consent/link coordinator.
    repository.transact(tx=>{
      const start=tx.begin({id:intent,initiator:actor,targetService:'demo',
        sessionId:session.sessionId,sessionVersion:1,nowMs:now,expiresAtMs:2500,
        challengeDigest:'a'.repeat(64)});
      const next=tx.recordProof({id:intent,expectedVersion:start.version,
        secondary:peer,proofDigest:proof,nowMs:now});
      assert.equal(tx.confirm({id:intent,initiator:actor,secondary:peer,
        sessionId:session.sessionId,sessionVersion:1,expectedVersion:next.version,
        proofDigest:proof,consentDigest:'c'.repeat(64),operationKey:'fixture:link-'+name,
        newRootId:root,nowMs:now,eventId:id(n+200)}).code,'LINKED');
    });
    return {actor,peer,root,...session};
  }
  const a=pair(1,'a'),b=pair(2,'b');
  const grant=(p,extra)=>({actor:p.actor,peer:p.peer,root:p.root,
    actorAssociationVersion:1,peerAssociationVersion:1,resourceVersion:1,
    version:1,expiresAtMs:2800,active:true,...extra});
  const row=(p,extra)=>({ownerRoot:p.root,version:1,active:true,...extra});
  const walletId=id(10),orderId=id(11),otherOrder=id(12),shared=id(13);
  const runtime=createSyntheticLabFinancialReadRuntime({environment:'synthetic',trust,repository,clock,maxBytes:8192,
    wallet:{rows:[row(a,{walletId}),row(b,{walletId:id(14)})],grants:[grant(a,{walletId})]},
    remittance:{rows:[row(a,{orderId,status:'paid'}),row(b,{orderId:otherOrder,status:'funded'})],
      grants:[grant(a,{orderId}),grant(b,{orderId:otherOrder})]},
    coinConversion:{coinRows:[row(a,{coinId:shared}),row(b,{coinId:id(15)})],
      conversionRows:[row(a,{quoteId:shared,direction:'digital_to_coin',state:'confirmed'}),
        row(a,{quoteId:id(16),direction:'coin_to_digital',state:'cancelled'})],
      grants:[grant(a,{kind:'digital_coin',id:shared,expiresAtMs:3000}),grant(a,{kind:'conversion',id:id(16)})]}});
  function check(name,fn){fn();count++;process.stdout.write('OK '+name+'\n');}
  const read=(p,action,extra={})=>runtime.read(p.handle,{action,...extra});
  const denied=v=>assert.deepEqual(v,{ok:false,code:'DENIED'});
  check('01 digital balance exact minor units',()=>{
    const v=read(a,'READ_BALANCE');assert.equal(v.ok,true);assert.equal(v.kind,'wallet');
    assert.deepEqual(v.value,{mode:'sandbox',asset:'DIGITAL_TEST',availableMinor:'1000',reservedMinor:'200',totalMinor:'1200'});
  });
  check('02 independent coin balance',()=>{
    const v=read(a,'READ_COIN_BALANCE');assert.equal(v.ok,true);assert.equal(v.value.asset,'COIN_TEST');
    assert.equal(v.value.totalMinor,'5100');
  });
  check('03 own remittance only',()=>{
    assert.equal(read(a,'READ_OWN_ORDER',{orderId}).value.status,'paid');
    denied(read(a,'READ_OWN_ORDER',{orderId:otherOrder}));
    assert.equal(read(b,'READ_OWN_ORDER',{orderId:otherOrder}).ok,true);
  });
  check('04 terminal conversion receipt',()=>{
    const v=read(a,'READ_OWN_CONVERSION',{quoteId:id(16)});
    assert.equal(v.ok,true);assert.equal(v.value.state,'cancelled');
    assert.equal(v.value.direction,'coin_to_digital');
  });
  check('05 same resource UUID does not share grant across kinds',()=>{
    denied(read(a,'READ_OWN_CONVERSION',{quoteId:shared}));
  });
  check('06 linkage is not wallet or coin enrollment',()=>{
    denied(read(b,'READ_BALANCE'));denied(read(b,'READ_COIN_BALANCE'));
  });
  check('07 invalid request and handle rejected',()=>{
    denied(read(a,'TRANSFER'));denied(read(a,'READ_BALANCE',{walletId}));
    denied(runtime.read({}, {action:'READ_BALANCE'}));
    denied(read(a,'READ_OWN_ORDER',{orderId:'00000000-0000-0000-0000-000000000000'}));
  });
  const host=createSyntheticFinancialPresentationHost({environment:'synthetic',runtime,trust,clock,locale:'es'});
  check('08 presentation contains no money actions or internal binding',()=>{
    assert.equal(host.replaceSession(a.handle).state,'idle');
    const v=host.read({action:'READ_BALANCE'});
    assert.equal(v.state,'ready');assert.equal(v.moneyActionsEnabled,false);
    assert.equal(v.warning,'PRUEBA — SIN DINERO REAL');
    assert.deepEqual(Object.keys(v).sort(),['kind','lines','mode','moneyActionsEnabled','state','title','warning'].sort());
    assert.equal(host.clear().state,'idle');
  });
  check('09 switching sessions clears previous view and retires old handle',()=>{
    assert.equal(host.read({action:'READ_BALANCE'}).state,'ready');
    assert.equal(host.replaceSession(b.handle).state,'idle');
    assert.equal(host.read({action:'READ_BALANCE'}).state,'blocked');
    assert.equal(host.replaceSession(a.handle).state,'closed');
  });
  check('10 revoked association removes an already visible remittance',()=>{
    const h=createSyntheticFinancialPresentationHost({environment:'synthetic',runtime,trust,clock,locale:'es'});
    assert.equal(h.replaceSession(b.handle).state,'idle');
    assert.equal(h.read({action:'READ_OWN_ORDER',orderId:otherOrder}).state,'ready');
    repository.transact(tx=>tx.revokeOwn({identity:b.peer,expectedAssociationVersion:1,eventId:id(300),nowMs:now}));
    denied(read(b,'READ_OWN_ORDER',{orderId:otherOrder}));
    const visible=h.current();
    assert.equal(visible.state,'blocked');assert.equal(visible.lines,undefined);
    assert.equal(visible.moneyActionsEnabled,false);h.dispose();
  });
  check('11 expired resource grant clears view while session is active',()=>{
    const h=createSyntheticFinancialPresentationHost({environment:'synthetic',runtime,trust,clock,locale:'es'});
    assert.equal(h.replaceSession(a.handle).state,'idle');
    assert.equal(h.read({action:'READ_BALANCE'}).state,'ready');
    now=2800;
    const ctx=trust.verifyFixture(a.handle,'lab','read_resource');
    assert.ok(ctx);trust.invalidate(ctx);
    assert.equal(h.current().state,'blocked');assert.equal(h.current().lines,undefined);
    h.dispose();
  });
  check('12 expired session clears presentation and denies reads',()=>{
    const h=createSyntheticFinancialPresentationHost({environment:'synthetic',runtime,trust,clock,locale:'en'});
    assert.equal(h.replaceSession(a.handle).state,'idle');
    assert.equal(h.read({action:'READ_COIN_BALANCE'}).state,'ready');
    now=3000;assert.equal(h.current().state,'closed');denied(read(a,'READ_COIN_BALANCE'));
    h.dispose();
  });
  host.dispose();
  process.stdout.write('Completed '+count+' isolated checks; not an APK or production validation.\n');
}
if(require.main===module)run();
module.exports=Object.freeze({run});
