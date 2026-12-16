'use strict';
// Server-side synthetic sessions only. No public issuance endpoint, no
// production identities, no persistence. Operator-side caller chooses the
// synthetic subject; bearer tokens are random and only digests are stored.
const {randomBytes,createHash}=require('node:crypto');
const syntheticId=v=>typeof v==='string'&&/^fixture:[a-zA-Z0-9_-]{1,80}$/.test(v);
const tokenFormat=v=>typeof v==='string'&&/^fixture-[a-f0-9]{64}$/.test(v);
const digest=v=>createHash('sha256').update(v,'ascii').digest('hex');
function createSyntheticSessionRegistry({environment,clock,maxSessions=32,maxTtlMs=300000}={}){
  if(environment!=='synthetic'||typeof clock!=='function'||!Number.isSafeInteger(maxSessions)||
      maxSessions<1||maxSessions>128||!Number.isSafeInteger(maxTtlMs)||maxTtlMs<1||maxTtlMs>300000)
    throw Error('INVALID_SYNTHETIC_REGISTRY');
  const records=new Map(),tokens=new Map(),handles=new WeakMap();
  let closed=false,last=0;
  function time(){
    const n=clock();
    if(!Number.isSafeInteger(n)||n<last)throw Error('INVALID_CLOCK');
    last=n;return n;
  }
  function remove(id){
    const r=records.get(id);if(!r)return false;
    tokens.delete(r.digest);records.delete(id);handles.delete(r.handle);return true;
  }
  function sweep(n){for(const [id,r] of records)if(n>=r.facts.expiresAtMs)remove(id);}
  function lookup(id,service){
    if(closed)return null;
    try{const n=time();sweep(n);const r=records.get(id);
      return r?.facts.service===service?r.facts:null;
    }catch{return null;}
  }
  const authority=Object.freeze({
    resolveFixture(handle,service){return lookup(handles.get(handle),service);},
    currentSession(id,service){return lookup(id,service);}
  });
  function issue({subject,service,ttlMs}={}){
    if(closed||!syntheticId(subject)||!['lab','demo'].includes(service)||
      !Number.isSafeInteger(ttlMs)||ttlMs<1||ttlMs>maxTtlMs)throw Error('INVALID_SESSION');
    const n=time();sweep(n);if(records.size>=maxSessions||!Number.isSafeInteger(n+ttlMs))throw Error('SESSION_LIMIT');
    const token='fixture-'+randomBytes(32).toString('hex'),key=digest(token);
    const sessionId='fixture:session-'+randomBytes(24).toString('hex');
    if(tokens.has(key)||records.has(sessionId))throw Error('SESSION_COLLISION');
    const handle=Object.freeze(Object.create(null));
    const facts=Object.freeze({environment:'synthetic',service,issuer:'fixture:'+service+'-issuer',
      audience:'fixture:'+service+'-audience',subject,sessionId,sessionVersion:1,active:true,
      authenticatedAtMs:n,expiresAtMs:n+ttlMs});
    records.set(sessionId,{facts,handle,digest:key});tokens.set(key,sessionId);handles.set(handle,sessionId);
    return Object.freeze({token,sessionId,expiresAtMs:facts.expiresAtMs});
  }
  function resolveFixtureToken(token){
    if(closed||!tokenFormat(token))return null;
    try{const n=time();sweep(n);const r=records.get(tokens.get(digest(token)));return r?.handle||null;}
    catch{return null;}
  }
  function revoke(sessionId){return !closed&&remove(sessionId);}
  function close(){closed=true;for(const id of records.keys())remove(id);}
  return Object.freeze({issue,resolveFixtureToken,authority,revoke,close});
}
module.exports=Object.freeze({createSyntheticSessionRegistry});
