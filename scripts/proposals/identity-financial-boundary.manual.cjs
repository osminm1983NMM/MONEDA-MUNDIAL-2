'use strict';

// Manual synthetic bridge only; no imports into App.js or the financial
// gateway, no real bearer, network, balance, payment or SQL.
// The existing gateway uses wallet/digital_coin/remittances/navigation.
// Only two narrowly scoped reads have a corresponding identity policy.
// Do not translate a broad portfolio response into an authorized balance.
const fixture = v => typeof v === 'string' && /^fixture-[a-z0-9-]{1,64}$/.test(v);
const deny = () => Object.freeze({ok:false,code:'REQUEST_REJECTED'});
const unavailable = () => Object.freeze({ok:false,code:'UNAVAILABLE'});
const exact = (v,keys) => !!v && typeof v === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(v)) &&
  Reflect.ownKeys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(Object.getOwnPropertyDescriptor(v,k) || {},'value'));

// A verified LAB context and wallet resource ID must come from a trusted
// server fixture adapter; the mobile caller cannot choose a wallet account.
function createSyntheticFinancialBoundary({integration,resolveLabContext}) {
  if (!integration || typeof integration.authorizeReadFixture !== 'function' ||
      typeof resolveLabContext !== 'function') throw new TypeError('Missing fixture ports');

  function authorizeGatewayFixture(trustedSessionId,action) {
    if (!fixture(trustedSessionId)) return deny();
    try {
      let service,operation,resourceId;
      if (exact(action,['service']) && action.service === 'wallet') {
        service='wallet'; operation='READ_BALANCE';
      } else if (exact(action,['service','orderId']) &&
                 action.service === 'remittances' && fixture(action.orderId)) {
        service='transfers'; operation='READ_OWN_ORDER'; resourceId=action.orderId;
      } else return deny(); // navigation, digital_coin, writes and global history
      const ctx=resolveLabContext(trustedSessionId);
      if (!ctx || ctx.available !== true) return unavailable();
      if (ctx.sessionId !== trustedSessionId || ctx.environment !== 'lab-synthetic') return deny();
      if (service==='wallet') resourceId=ctx.walletResourceId;
      if (!fixture(resourceId)) return deny();
      const decision=integration.authorizeReadFixture({sessionId:trustedSessionId},{
        environment:'lab-synthetic',service,resourceId,action:operation
      });
      if (decision?.ok === true) {
        // Only a marker for a synthetic scenario. Never dispatch an actual
        // financial read on this result; that requires atomic enforcement.
        return Object.freeze({ok:true,code:'OK',mode:'SYNTHETIC_READ_ONLY'});
      }
      return decision?.code === 'UNAVAILABLE' ? unavailable() : deny();
    } catch {return unavailable();}
  }
  return Object.freeze({authorizeGatewayFixture});
}

// Transport-independent mobile presentation boundary. No tokens, financial
// payloads, credentials, fetch, timers or native dependencies. This only
// describes whether a synthetic read passed; never enables money controls.
function createSyntheticMobileProjection() {
  let epoch=0, active=false, current=null;
  function reset() {
    active=false; current=null;
    if (epoch < Number.MAX_SAFE_INTEGER) epoch++;
    return Object.freeze({state:'CLOSED',moneyActionsEnabled:false});
  }
  function openVerifiedFixture() {
    reset();
    if (epoch===Number.MAX_SAFE_INTEGER) return null;
    active=true;
    current=Object.freeze({epoch});
    return current;
  }
  function present(receipt,result) {
    if (!active || !current || receipt!==current) return resetView();
    if (result?.ok !== true || result.code !== 'OK' ||
        result.mode !== 'SYNTHETIC_READ_ONLY') return resetView();
    return Object.freeze({state:'FIXTURE_READ_ALLOWED',moneyActionsEnabled:false});
  }
  function resetView() {
    return Object.freeze({state:'READ_BLOCKED',moneyActionsEnabled:false});
  }
  return Object.freeze({openVerifiedFixture,present,reset});
}
module.exports=Object.freeze({createSyntheticFinancialBoundary,createSyntheticMobileProjection});
