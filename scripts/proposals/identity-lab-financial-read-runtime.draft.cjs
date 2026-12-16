'use strict';
// Internal composition for disposable synthetic LAB only. Not an HTTP route,
// APK entry point, provider adapter or production authentication mechanism.
// The trusted harness supplies opaque fixture handles and an explicit policy.
// No real credentials, customer records, financial writes, network or SQL.
const {createSyntheticTrustContext} = require('./identity-trust-context.draft.cjs');
const {createSyntheticWalletReadRuntime} = require('./identity-wallet-read-runtime.draft.cjs');
const {createSyntheticRemittanceReadRuntime} = require('./identity-remittance-read-runtime.draft.cjs');
const {createSyntheticCoinConversionRuntime} = require('./identity-coin-conversion-runtime.draft.cjs');
const exact = (v,keys) => !!v && typeof v === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(v)) &&
  Reflect.ownKeys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(Object.getOwnPropertyDescriptor(v,k) || {},'value'));
const uuid = v => typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) &&
  v !== '00000000-0000-0000-0000-000000000000';
const deny = Object.freeze({ok:false,code:'DENIED'});
const unavailable = Object.freeze({ok:false,code:'UNAVAILABLE'});

function createSyntheticLabFinancialReadRuntime(config) {
  // Preserve the original two-service configuration. The additional two
  // read scopes are opt-in at composition time, never by request payload.
  const baseKeys = ['environment','trust','repository','clock','wallet','remittance','maxBytes'];
  const withCoin = exact(config,[...baseKeys,'coinConversion']);
  if ((!withCoin && !exact(config,baseKeys)) || config.environment !== 'synthetic' ||
      (withCoin && !exact(config.coinConversion,['coinRows','conversionRows','grants'])) ||
      !exact(config.wallet,['rows','grants']) ||
      !exact(config.remittance,['rows','grants']) ||
      typeof config.trust?.verifyFixture !== 'function' ||
      typeof config.trust?.inspectCurrent !== 'function' ||
      typeof config.trust?.invalidate !== 'function' ||
      typeof config.repository?.transact !== 'function' ||
      typeof config.clock !== 'function') throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  // Use the SAME trusted context and repository as the link coordinator.
  // The coordinator must not automatically create financial enrollments.
  const {trust,repository,clock,environment,maxBytes} = config;
  const common = {environment,trust,repository,clock,maxBytes};
  const wallet = createSyntheticWalletReadRuntime({...common,...config.wallet});
  const remittance = createSyntheticRemittanceReadRuntime({...common,...config.remittance});
  const coinConversion = withCoin ? createSyntheticCoinConversionRuntime({...common,...config.coinConversion}) : null;

  // No caller-supplied root, wallet ID, service environment, role or grant.
  // Every dispatch creates and retires its own short-lived branded context.
  // Invalidation here retires only that context, not the remote session.
  function read(handle,request) {
    let context = null, result = unavailable;
    try {
      if (!handle || typeof handle !== 'object') return deny;
      const wantsWallet = exact(request,['action']) && request.action === 'READ_BALANCE';
      const wantsOrder = exact(request,['action','orderId']) &&
        request.action === 'READ_OWN_ORDER' && uuid(request.orderId);
      const wantsCoin = exact(request,['action']) && request.action === 'READ_COIN_BALANCE';
      const wantsReceipt = exact(request,['action','quoteId']) &&
        request.action === 'READ_OWN_CONVERSION' && uuid(request.quoteId);
      if (!wantsWallet && !wantsOrder && !wantsCoin && !wantsReceipt) return deny;
      if ((wantsCoin || wantsReceipt) && !coinConversion) return deny;
      const orderId = wantsOrder ? request.orderId : null;
      const quoteId = wantsReceipt ? request.quoteId : null;
      context = trust.verifyFixture(handle,'lab','read_resource');
      if (!context) return deny;
      if (wantsWallet) result = wallet.readOwnBalance({context});
      else if (wantsOrder) result = remittance.readOwnOrder({context,orderId});
      else if (wantsCoin) result = coinConversion.readOwnCoin({context});
      else result = coinConversion.readOwnConversion({context,quoteId});
    } catch { result = unavailable; }
    finally {
      // Never release financial data if the temporary context cannot be retired.
      if (context) {
        try { if (trust.invalidate(context) !== true) result = unavailable; }
        catch { result = unavailable; }
      }
    }
    return result;
  }
  return Object.freeze({read});
}

// Optional harness helper: construct the existing branded trust mechanism
// once and share it with linking and financial composition. No policy defaults.
function createLabFixtureTrust({environment,authority,policy,clock} = {}) {
  if (environment !== 'synthetic') throw Error('INVALID_SYNTHETIC_CONFIGURATION');
  return createSyntheticTrustContext({authority,policy,clock});
}
module.exports = Object.freeze({createSyntheticLabFinancialReadRuntime,createLabFixtureTrust});
