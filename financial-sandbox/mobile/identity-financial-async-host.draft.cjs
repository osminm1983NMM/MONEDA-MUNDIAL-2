'use strict';
// Portable synthetic mobile host for the asynchronous HTTPS candidate.
// Local session metadata is NOT proof of authentication or financial access.
// Each read is authorized independently by the server. No server imports,
// persistence, real tokens, background polling or monetary actions.
const {validResult}=require('../identity-financial-wire-contract.draft.cjs');
const {presentFinancialRead}=require('./identity-financial-presentation.draft.cjs');
const deny=Object.freeze({ok:false,code:'DENIED'});
const fail=Object.freeze({ok:false,code:'UNAVAILABLE'});
const tokenOk=v=>typeof v==='string'&&/^fixture-[A-Za-z0-9_-]{1,120}$/.test(v);
const time=v=>Number.isSafeInteger(v)&&v>=0;
const exact=(v,keys)=>!!v&&typeof v==='object'&&
  [Object.prototype,null].includes(Object.getPrototypeOf(v))&&
  Reflect.ownKeys(v).length===keys.length&&
  keys.every(k=>Object.hasOwn(Object.getOwnPropertyDescriptor(v,k)||{},'value'));
function createSyntheticFinancialAsyncHost({environment,client,clock,locale='es',maxVisibleMs=5000}={}){
  if(environment!=='synthetic'||typeof client?.read!=='function'||typeof clock!=='function'||
    !['es','en'].includes(locale)||!Number.isSafeInteger(maxVisibleMs)||
    maxVisibleMs<1||maxVisibleMs>5000)throw Error('INVALID_SYNTHETIC_HOST');
  const warning=locale==='en'?'TEST ONLY — NO REAL MONEY':'PRUEBA — SIN DINERO REAL';
  const empty=state=>Object.freeze({mode:'synthetic',warning,moneyActionsEnabled:false,state});
  let active=null,pending=null,disposed=false,view=empty('closed'),validUntil=null,lastTime=0;
  const retired=new Set();
  function now(){
    const n=clock();
    if(!time(n)||n<lastTime)throw Error('INVALID_SYNTHETIC_CLOCK');
    lastTime=n;return n;
  }
  function reset(state){
    const old=pending;pending=null;validUntil=null;view=empty(state);
    // Drop visible data before cancellation can invoke another callback.
    try{old?.controller.abort();}catch{}
  }
  function closeLocal(){
    if(active)retired.add(active.token);
    active=null;
    if(retired.size>=1024)disposed=true;
    reset('closed');return view;
  }
  function current(){
    if(disposed||!active)return empty('closed');
    try{
      const n=now();
      if(n>=active.expiresAtMs){closeLocal();return empty('closed');}
      if(validUntil!==null&&n>=validUntil)reset('idle');
      return view;
    }catch{closeLocal();return empty('closed');}
  }
  function replaceSession(next){
    closeLocal();
    if(disposed||next===null)return view;
    try{
      if(!exact(next,['token','expiresAtMs'])||!tokenOk(next.token)||
        !time(next.expiresAtMs)||next.expiresAtMs<=now()||retired.has(next.token))return view;
      active=Object.freeze({token:next.token,expiresAtMs:next.expiresAtMs});
      view=empty('idle');return view;
    }catch{return view;}
  }
  function clear(){
    current();if(active&&!disposed)reset('idle');return view;
  }
  async function read(query){
    current();
    const session=active;
    if(disposed||!session)return null;
    reset('idle');
    // Never permit an abort callback to restart obsolete work.
    if(active!==session||disposed||pending)return null;
    let q;
    try{
      if(!validResult(query,deny)){view=empty('blocked');return view;}
      q=Object.freeze(JSON.parse(JSON.stringify(query)));
      if(!validResult(q,deny)){view=empty('blocked');return view;}
    }catch{view=empty('blocked');return view;}
    const ticket=Object.freeze({controller:new AbortController(),session});
    pending=ticket;view=empty('loading');
    let result;
    try{result=await client.read(session.token,q,ticket.controller.signal);}
    catch{result=fail;}
    current();
    if(disposed||active!==session||pending!==ticket||ticket.controller.signal.aborted)return null;
    let next,until=null;
    try{
      next=presentFinancialRead(q,validResult(q,result)?result:fail,locale);
      const n=now();
      if(n>=session.expiresAtMs){closeLocal();return null;}
      if(next.state==='ready')until=Math.min(session.expiresAtMs,n+maxVisibleMs);
    }catch{next=empty('unavailable');}
    if(disposed||active!==session||pending!==ticket||ticket.controller.signal.aborted)return null;
    pending=null;view=next;validUntil=until;
    return view;
  }
  function dispose(){disposed=true;closeLocal();}
  // UI must render only current snapshots, call current() on a local timer
  // and on foreground transitions, and clear on logout/background/unmount.
  // A five-second display lease is not instant remote revocation: every
  // subsequent read must be reauthorized. No automatic network polling.
  function isCurrent(snapshot){return snapshot===current()&&active!==null&&!disposed;}
  return Object.freeze({replaceSession,current,read,clear,closeLocal,dispose,isCurrent});
}
module.exports=Object.freeze({createSyntheticFinancialAsyncHost});
