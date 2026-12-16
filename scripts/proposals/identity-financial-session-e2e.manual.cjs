'use strict';
// Operator-issued synthetic sessions + actual authorization runtime + TLS.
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
  const registry=require('./identity-financial-session-registry.draft.cjs').createSyntheticSessionRegistry({environment:'synthetic',clock,maxTtlMs:2000});
  const authority=registry.authority;
  const trust=createLabFixtureTrust({environment:'synthetic',authority,clock,
    policy:{maxAuthAgeMs:2000,maxContextAgeMs:100,services:{
      lab:{issuer:'fixture:lab-issuer',audience:'fixture:lab-audience'},
      demo:{issuer:'fixture:demo-issuer',audience:'fixture:demo-audience'}}}});
  function login(actor){
    return registry.issue({subject:actor.subject,service:actor.service,ttlMs:3000-now});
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

  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mwd-session-e2e-'));
  let loop,host;
  const wallet={action:'READ_BALANCE'},other={action:'READ_OWN_ORDER',orderId:otherOrder};
  const ready=(v,kind)=>{assert.equal(v.state,'ready');assert.equal(v.kind,kind);assert.equal(v.moneyActionsEnabled,false);};
  const blocked=v=>{assert.equal(v.state,'blocked');assert.equal(v.lines,undefined);};
  const check=async(name,fn)=>{await fn();count++;console.log('OK '+name);};
  try{
    const cert=certificate(dir,'local','financial-lab.invalid');
    loop=createSyntheticFinancialLoopback({environment:'synthetic',runtime,resolveFixtureToken:registry.resolveFixtureToken,nextRequestId:randomUUID,...cert,ca:cert.certificate});
    await loop.start();
    host=createSyntheticFinancialAsyncHost({environment:'synthetic',client:loop,clock,maxVisibleMs:100});
    const loginView=s=>host.replaceSession({token:s.token,expiresAtMs:s.expiresAtMs});
    await check('01 operator-issued random token resolves actual financial grants over TLS',async()=>{
      assert.equal(loginView(a).state,'idle');ready(await host.read(wallet),'wallet');
      blocked(await host.read(other));
    });
    await check('02 revoked token fails at server while mobile session still appears active',async()=>{
      assert.equal(registry.revoke(a.sessionId),true);
      blocked(await host.read(wallet));
      assert.deepEqual(await loop.read(a.token,wallet),{ok:false,code:'DENIED'});
    });
    await check('03 separate account remains authorized and reissued token cannot inherit another identity',async()=>{
      assert.equal(loginView(b).state,'idle');ready(await host.read(other),'remittance');blocked(await host.read(wallet));
      const fresh=login(a.actor);
      assert.equal(loginView(fresh).state,'idle');ready(await host.read(wallet),'wallet');
      blocked(await host.read(other));
    });
    await check('04 registry shutdown invalidates outstanding credentials without altering grants',async()=>{
      registry.close();blocked(await host.read(wallet));
      assert.deepEqual(await loop.read(b.token,other),{ok:false,code:'DENIED'});
    });
    console.log('Completed '+count+' operator session integration checks; synthetic loopback only.');
  }finally{
    registry.close();
    try{host?.dispose();await loop?.close();}finally{fs.rmSync(dir,{recursive:true,force:true});}
  }
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
module.exports=Object.freeze({run});
