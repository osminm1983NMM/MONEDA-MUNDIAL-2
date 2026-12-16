'use strict';
// Internal synchronous synthetic LAB presentation host. No network, native
// lifecycle listener, credentials, persistence, or monetary operations.
// The future screen must clear rendered state on background/logout/unmount,
// and call current() before rendering. Local closure is not remote revocation.
const {presentFinancialRead} = require('./identity-financial-presentation.draft.cjs');
const fixture = v => typeof v === 'string' && /^fixture:[A-Za-z0-9_-]{1,80}$/.test(v);
const time = v => Number.isSafeInteger(v) && v >= 0;
const exact = (v,keys) => !!v && typeof v === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(v)) &&
  Reflect.ownKeys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(Object.getOwnPropertyDescriptor(v,k) || {},'value'));
const uuid = v => typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) &&
  v !== '00000000-0000-0000-0000-000000000000';
const sessionKey = f => JSON.stringify([f.service,f.issuer,f.subject,f.sessionId]);
const fingerprint = f => JSON.stringify([sessionKey(f),f.sessionVersion,
  f.authenticatedAtMs,f.expiresAtMs]);
function copyRequest(q) {
  if (exact(q,['action']) && ['READ_BALANCE','READ_COIN_BALANCE'].includes(q.action))
    return Object.freeze({action:q.action});
  if (exact(q,['action','orderId']) && q.action==='READ_OWN_ORDER' && uuid(q.orderId))
    return Object.freeze({action:q.action,orderId:q.orderId});
  if (exact(q,['action','quoteId']) && q.action==='READ_OWN_CONVERSION' && uuid(q.quoteId))
    return Object.freeze({action:q.action,quoteId:q.quoteId});
  return null;
}
function createSyntheticFinancialPresentationHost({environment,runtime,trust,clock,locale='es'} = {}) {
  if (environment!=='synthetic' || !['es','en'].includes(locale) ||
      typeof runtime?.read!=='function' || typeof trust?.verifyFixture!=='function' ||
      typeof trust?.inspectCurrent!=='function' || typeof trust?.invalidate!=='function' ||
      typeof clock!=='function') throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  const warning = locale==='en'?'TEST ONLY — NO REAL MONEY':'PRUEBA — SIN DINERO REAL';
  const empty = state => Object.freeze({mode:'synthetic',state,warning,moneyActionsEnabled:false});
  let active=null, view=empty('closed'), lastRequest=null, disposed=false, revision=0, lastTime=0;
  const retired=new Set();
  function retire() {
    if (active) retired.add(active.key);
    active=null;
    lastRequest=null;
    view=empty('closed');
    // Bound retired state; never evict a retired session to make room.
    if (revision===Number.MAX_SAFE_INTEGER || retired.size>=1024) disposed=true;
    else revision++;
  }
  function now() {
    const n=clock();
    if (!time(n) || n<lastTime) throw Error('INVALID_SYNTHETIC_CLOCK');
    lastTime=n;
    return n;
  }
  function inspect(handle) {
    let ctx=null, result=null;
    try {
      if (!handle || typeof handle!=='object') return null;
      ctx=trust.verifyFixture(handle,'lab','read_resource');
      if (!ctx) return null;
      const f=trust.inspectCurrent(ctx,'lab','read_resource');
      const n=now();
      if (!f || f.environment!=='synthetic' || f.service!=='lab' ||
          f.purpose!=='read_resource' || ![f.issuer,f.subject,f.sessionId].every(fixture) ||
          !time(f.sessionVersion) || !time(f.authenticatedAtMs) || !time(f.expiresAtMs) ||
          f.authenticatedAtMs>n || n>=f.expiresAtMs) return null;
      result=Object.freeze({key:sessionKey(f),fingerprint:fingerprint(f)});
    } catch {result=null;}
    finally {
      if(ctx) {
        try {if(trust.invalidate(ctx)!==true)result=null;}
        catch {result=null;}
      }
    }
    return result;
  }
  function live(captured,epoch) {
    if (disposed || !captured || active!==captured || revision!==epoch) return false;
    let f=null;
    try {f=inspect(captured.handle);} catch {}
    if (active!==captured || revision!==epoch || disposed) return false;
    if (!f || f.fingerprint!==captured.fingerprint) {retire();return false;}
    return true;
  }
  function replaceSession(handle) {
    retire();
    if (disposed || handle===null) return view;
    const epoch=revision;
    let f=null;
    try {f=inspect(handle);} catch {}
    if (disposed || revision!==epoch || !f || retired.has(f.key)) return view;
    active=Object.freeze({...f,handle});
    view=empty('idle');
    return view;
  }
  function current() {
    const captured=active,epoch=revision;
    if (!live(captured,epoch)) return empty('closed');
    // A valid session alone does not establish current financial access.
    // Reauthorize the last successful synthetic read before republishing.
    // The fixed fixture runtime is synchronous and has no network effects.
    if (view.state==='ready') {
      if (!lastRequest) {view=empty('idle');return view;}
      return read(lastRequest);
    }
    return view;
  }
  function read(request) {
    const captured=active,epoch=revision;
    if (!live(captured,epoch)) return empty('closed');
    // Clear old data before validating any new request.
    lastRequest=null;
    view=empty('idle');
    if (revision===Number.MAX_SAFE_INTEGER) {retire();return view;}
    const ticket=++revision;
    let q,result;
    try {
      q=copyRequest(request);
      if (!q) result={ok:false,code:'DENIED'};
      else result=runtime.read(captured.handle,q);
      // This host intentionally does not support asynchronous transports.
      // A promise is not an authorized response and cannot publish later.
      if (result && typeof result.then==='function') {
        Promise.resolve(result).catch(()=>{});
        result={ok:false,code:'UNAVAILABLE'};
      }
    } catch {result={ok:false,code:'UNAVAILABLE'};}
    if (!live(captured,ticket)) return empty('closed');
    const next=presentFinancialRead(q,result,locale);
    if (!live(captured,ticket)) return empty('closed');
    view=next;
    lastRequest=next.state==='ready'?q:null;
    return view;
  }
  function clear() {
    if (!live(active,revision)) return empty('closed');
    if (revision===Number.MAX_SAFE_INTEGER) {retire();return view;}
    revision++;
    lastRequest=null;
    view=empty('idle');
    return view;
  }
  function closeLocal() {retire();return view;}
  function dispose() {retire();disposed=true;return view;}
  return Object.freeze({replaceSession,current,read,clear,closeLocal,dispose});
}
module.exports=Object.freeze({createSyntheticFinancialPresentationHost});
