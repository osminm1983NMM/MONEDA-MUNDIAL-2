'use strict';
// Separate private-network LAB service, using only the existing synthetic fixtures.
// No public listener, real identities, money writes, database or stored secrets.
const {createSyntheticLinkRepository}=require('./identity-link-repository.draft.cjs');
const {createLabFixtureTrust,createSyntheticLabFinancialReadRuntime}=require('./identity-lab-financial-read-runtime.draft.cjs');
const {createSyntheticSessionRegistry}=require('./identity-financial-session-registry.draft.cjs');
const {createRestrictedLabListener}=require('./identity-financial-restricted-listener.draft.cjs');
const {createSyntheticFinancialWireServer}=require('./identity-financial-wire-server.draft.cjs');
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
function createPrivateFinancialLab({environment,enabled=false,approvedOrigin,localAddress,allowedPeers,certificate,privateKey}={}){
  if(environment!=='synthetic'||enabled!==true)throw Error('LAB_DISABLED');
  const clock=Date.now;
  const startTime=clock(),lifetime=300000,end=startTime+lifetime;
  if(!Number.isSafeInteger(startTime)||startTime<0||!Number.isSafeInteger(end))throw Error('INVALID_CLOCK');
  const registry=createSyntheticSessionRegistry({environment,clock,maxSessions:16,maxTtlMs:lifetime});
  const repository=createSyntheticLinkRepository();
  const trust=createLabFixtureTrust({environment,authority:registry.authority,clock,
    policy:{maxAuthAgeMs:lifetime,maxContextAgeMs:1000,services:{
      lab:{issuer:'fixture:lab-issuer',audience:'fixture:lab-audience'},
      demo:{issuer:'fixture:demo-issuer',audience:'fixture:demo-audience'}}}});
  const identity=(service,name)=>Object.freeze({environment,service,issuer:'fixture:'+service+'-issuer',subject:'fixture:'+name});
  let state='idle',listener;
  const issueFor=actor=>{
    const remaining=end-clock();
    if(!Number.isSafeInteger(remaining)||remaining<1||remaining>lifetime)throw Error('LAB_EXPIRED');
    return registry.issue({subject:actor.subject,service:actor.service,ttlMs:Math.min(60000,remaining)});
  };
  function pair(n,name){
    const actor=identity('lab',name+'-lab'),peer=identity('demo',name+'-demo');
    const root=id(n),session=issueFor(actor),now=clock(),intent=id(n+100),proof='b'.repeat(64);
    try{
      repository.transact(tx=>{
        const begin=tx.begin({id:intent,initiator:actor,targetService:'demo',
          sessionId:session.sessionId,sessionVersion:1,nowMs:now,expiresAtMs:session.expiresAtMs,
          challengeDigest:'a'.repeat(64)});
        const next=tx.recordProof({id:intent,expectedVersion:begin.version,secondary:peer,proofDigest:proof,nowMs:now});
        const result=tx.confirm({id:intent,initiator:actor,secondary:peer,sessionId:session.sessionId,
          sessionVersion:1,expectedVersion:next.version,proofDigest:proof,consentDigest:'c'.repeat(64),
          operationKey:'fixture:link-'+name,newRootId:root,nowMs:now,eventId:id(n+200)});
        if(result.code!=='LINKED')throw Error('FIXTURE_SETUP_FAILED');
      });
      return {actor,peer,root};
    }finally{registry.revoke(session.sessionId);}
  }
  try{
    const a=pair(1,'a'),b=pair(2,'b');
    const actors=Object.freeze({a:a.actor,b:b.actor});
    const grant=(p,extra)=>({actor:p.actor,peer:p.peer,root:p.root,
      actorAssociationVersion:1,peerAssociationVersion:1,resourceVersion:1,
      version:1,expiresAtMs:end,active:true,...extra});
    const row=(p,extra)=>({ownerRoot:p.root,version:1,active:true,...extra});
    const ids=Object.freeze({aOrder:id(11),bOrder:id(12),aConversion:id(16)});
    const runtime=createSyntheticLabFinancialReadRuntime({environment,trust,repository,clock,maxBytes:8192,
      wallet:{rows:[row(a,{walletId:id(10)}),row(b,{walletId:id(14)})],grants:[grant(a,{walletId:id(10)}),grant(b,{walletId:id(14)})]},
      remittance:{rows:[row(a,{orderId:ids.aOrder,status:'paid'}),row(b,{orderId:ids.bOrder,status:'funded'})],
        grants:[grant(a,{orderId:ids.aOrder}),grant(b,{orderId:ids.bOrder})]},
      coinConversion:{coinRows:[row(a,{coinId:id(13)})],conversionRows:[row(a,{quoteId:ids.aConversion,direction:'coin_to_digital',state:'cancelled'})],
        grants:[grant(a,{kind:'digital_coin',id:id(13)}),grant(a,{kind:'conversion',id:ids.aConversion})]}});
    const wireServer=createSyntheticFinancialWireServer({environment,runtime});
    const remaining=end-clock();
    if(!Number.isSafeInteger(remaining)||remaining<1000||remaining>lifetime)throw Error('LAB_EXPIRED');
    listener=createRestrictedLabListener({environment,enabled,approvedOrigin,localAddress,
      allowedPeers,certificate,privateKey,wireServer,resolveFixtureToken:registry.resolveFixtureToken,
      lifetimeMs:remaining,onClose:()=>{state='closed';registry.close();}});
    async function start(){
      if(state!=='idle')throw Error('LAB_ALREADY_USED');
      state='starting';
      try{if(clock()>=end)throw Error('LAB_EXPIRED');const info=await listener.start();if(state!=='starting'||clock()>=end)throw Error('LAB_CLOSED');state='running';return info;}
      catch(e){await close();throw e;}
    }
    function issue(account){
      if(state!=='running'||!Object.hasOwn(actors,account))throw Error('LAB_SESSION_DENIED');
      return issueFor(actors[account]);
    }
    async function close(){state='closed';registry.close();await listener.close();}
    // issue and revoke are operator-side functions, not HTTP endpoints.
    return Object.freeze({start,issue,revoke:registry.revoke,close,ids});
  }catch(e){registry.close();throw e;}
}
module.exports=Object.freeze({createPrivateFinancialLab});
