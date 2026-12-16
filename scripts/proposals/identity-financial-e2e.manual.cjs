'use strict';
// Real synthetic authorization runtime + TLS loopback + mobile controller.
// No remote endpoint, real account, native device, database or money writes.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const {createSyntheticFinancialLoopback}=require('./identity-financial-https-loopback.draft.cjs');
const {createSyntheticFinancialAsyncHost}=require('../../financial-sandbox/mobile/identity-financial-async-host.draft.cjs');
function certificate(dir,name,host){
  const key=path.join(dir,name+'.key'),cert=path.join(dir,name+'.crt');
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes',
    '-keyout',key,'-out',cert,'-days','1','-subj','/CN='+host,
    '-addext','subjectAltName=DNS:'+host,'-addext','extendedKeyUsage=serverAuth'],
    {stdio:'ignore',timeout:30000});
  return {privateKey:fs.readFileSync(key,'utf8'),certificate:fs.readFileSync(cert,'utf8')};
}

const assert=require('node:assert/strict');
const {createSyntheticLinkRepository}=require('./identity-link-repository.draft.cjs');
const {createLabFixtureTrust,createSyntheticLabFinancialReadRuntime}=require('./identity-lab-financial-read-runtime.draft.cjs');
const {createSyntheticFinancialPresentationHost}=require('./identity-financial-presentation-host.draft.cjs');
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const identity=(service,name)=>Object.freeze({environment:'synthetic',service,
  issuer:'fixture:'+service+'-issuer',subject:'fixture:'+name});
async function run(){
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

  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mwd-e2e-'));
  let loop=null,host=null;
  const tokenMap=new Map([['fixture-A',a.handle],['fixture-B',b.handle],['fixture-A2',a.handle]]);
  const check=async(name,fn)=>{await fn();count++;console.log('OK '+name);};
  const wallet={action:'READ_BALANCE'},coin={action:'READ_COIN_BALANCE'};
  const own={action:'READ_OWN_ORDER',orderId},other={action:'READ_OWN_ORDER',orderId:otherOrder};
  const receipt={action:'READ_OWN_CONVERSION',quoteId:id(16)};
  const ready=(v,kind)=>{assert.equal(v.state,'ready');assert.equal(v.kind,kind);assert.equal(v.moneyActionsEnabled,false);assert.equal(v.warning,'PRUEBA — SIN DINERO REAL');};
  const blocked=v=>{assert.equal(v.state,'blocked');assert.equal(v.lines,undefined);};
  try{
    const cert=certificate(dir,'local','financial-lab.invalid');
    loop=createSyntheticFinancialLoopback({environment:'synthetic',runtime,resolveFixtureToken:t=>tokenMap.get(t)||null,nextRequestId:randomUUID,...cert,ca:cert.certificate});
    await loop.start();
    host=createSyntheticFinancialAsyncHost({environment:'synthetic',client:loop,clock,maxVisibleMs:100});
    await check('01 four authorized reads traverse verified TLS and mobile presentation',async()=>{
      assert.equal(host.replaceSession({token:'fixture-A',expiresAtMs:3000}).state,'idle');
      for(const [q,k] of [[wallet,'wallet'],[coin,'digital_coin'],[own,'remittance'],[receipt,'conversion']])ready(await host.read(q),k);
    });
    await check('02 cross-account and cross-kind permission denied over TLS',async()=>{
      blocked(await host.read(other));
      blocked(await host.read({action:'READ_OWN_CONVERSION',quoteId:shared}));
    });
    await check('03 malformed and unknown credentials cannot access financial data',async()=>{
      assert.deepEqual(await loop.read('fixture-unknown',wallet),{ok:false,code:'DENIED'});
      blocked(await host.read({action:'TRANSFER'}));
    });
    await check('04 account replacement and scoped access',async()=>{
      ready(await host.read(wallet),'wallet');
      assert.equal(host.replaceSession({token:'fixture-B',expiresAtMs:3000}).state,'idle');
      assert.equal(host.current().lines,undefined);
      blocked(await host.read(wallet));blocked(await host.read(own));
      ready(await host.read(other),'remittance');
    });
    await check('05 revocation denies next read and clears previously visible data',async()=>{
      repository.transact(tx=>tx.revokeOwn({identity:b.peer,expectedAssociationVersion:1,eventId:id(301),nowMs:now}));
      now=1100;assert.equal(host.current().state,'idle');
      blocked(await host.read(other));
    });
    await check('06 expired resource grant rejected despite active session',async()=>{
      assert.equal(host.replaceSession({token:'fixture-A2',expiresAtMs:3000}).state,'idle');
      ready(await host.read(wallet),'wallet');now=2800;blocked(await host.read(wallet));
      ready(await host.read(coin),'digital_coin');
    });
    await check('07 session expiry prevents further reads and clears display',async()=>{
      now=3000;assert.equal(host.current().state,'closed');
      assert.equal(await host.read(coin),null);
      assert.deepEqual(await loop.read('fixture-A2',coin),{ok:false,code:'DENIED'});
    });
    console.log('Completed '+count+' synthetic end-to-end TLS authorization checks; not native Android evidence.');
  }finally{
    try{host?.dispose();await loop?.close();}finally{fs.rmSync(dir,{recursive:true,force:true});}
  }
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
module.exports=Object.freeze({run});
