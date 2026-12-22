'use strict';
// Extracted from the actual 20 December candidate. Pure validators and bounded synthetic-compatible reads.
// No storage, Supabase, device or network dependencies.
function createBoundedReader(maxActive) {
  let inFlight = 0;
  return async function read(task, timeoutMs = 15000) {
    if (inFlight >= maxActive) throw new Error('READ_BUSY');
    const controller = new AbortController();
    let timer;
    inFlight += 1;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('READ_TIMEOUT'));
        controller.abort();
      }, timeoutMs);
    });
    const operation = Promise.resolve()
      .then(() => task(controller.signal))
      .finally(() => { inFlight -= 1; });
    try { return await Promise.race([operation, deadline]); }
    finally { clearTimeout(timer); }
  };
}

const LIMIT_CENTS = 100000000; // 1 millón de MWD por operación ficticia
// Use integer minor units. Unknown values are not represented as zero.
function formatMWD(cents) {
  if (!Number.isSafeInteger(cents) || cents < 0) return 'No verificado';
  return String(Math.floor(cents / 100)) + '.' + String(cents % 100).padStart(2, '0');
}
function availableWalletCents(wallet) {
  if (!wallet || !Number.isSafeInteger(wallet.balance_cents) ||
      !Number.isSafeInteger(wallet.reserved_cents) || wallet.balance_cents < 0 ||
      wallet.reserved_cents < 0 || wallet.reserved_cents > wallet.balance_cents) return null;
  return wallet.balance_cents - wallet.reserved_cents;
}
function validAccountHistory(rows, actor) {
  // An absent identity must never match an absent participant in a ledger row.
  if (typeof actor !== 'string' || !actor.trim() || !Array.isArray(rows) || rows.length > 50) return false;
  const seen = new Set();
  for (const op of rows) {
    if (!op || typeof op.id !== 'string' || !op.id || seen.has(op.id) ||
        (op.source_user_id !== actor && op.destination_user_id !== actor) ||
        !Number.isSafeInteger(op.amount_cents) || op.amount_cents <= 0 ||
        typeof op.kind !== 'string' || !op.kind ||
        typeof op.created_at !== 'string' || !Number.isFinite(Date.parse(op.created_at))) return false;
    seen.add(op.id);
  }
  return true;
}

function amountToCents(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > LIMIT_CENTS) return null;
  return cents;
}


// Only a bounded, account-bound journal may authorize recovery.
// Older journals without createdAt remain compatible; no new request ID is created.
function validPendingOperation(p, actor) {
  if (typeof actor !== 'string' || !actor || !p || typeof p !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(p))) return false;
  const required = ['userId','id','type','cents','code'];
  const allowed = new Set([...required,'createdAt']);
  const keys = Reflect.ownKeys(p);
  if (keys.some(k => !allowed.has(k)) || !required.every(k => Object.hasOwn(p,k))) return false;
  for (const k of keys) {
    const d = Object.getOwnPropertyDescriptor(p,k);
    if (!d || !d.enumerable || !Object.hasOwn(d,'value')) return false;
  }
  return p.userId === actor && validPickupId(p.id) &&
    ['transfer','contribution'].includes(p.type) &&
    Number.isSafeInteger(p.cents) && p.cents >= 1 && p.cents <= LIMIT_CENTS &&
    (p.type === 'transfer' ? typeof p.code === 'string' && /^MWD-[A-F0-9]{16}$/.test(p.code) : p.code === '') &&
    (!Object.hasOwn(p,'createdAt') ||
      (typeof p.createdAt === 'string' && Number.isFinite(Date.parse(p.createdAt))));
}

function readPending(raw, actor) {
  if (raw === null) return null;
  if (typeof raw !== 'string' || raw.length > 4096) throw new Error('Referencia local no válida.');
  const p = JSON.parse(raw);
  if (!validPendingOperation(p, actor)) throw new Error('Referencia local no válida.');
  return p;
}


function validSwapWallet(data) {
  return !!data && [data.coinMicro, data.stableMicro].every(v => Number.isSafeInteger(v) && v >= 0);
}

function validSwapQuote(q) {
  return !!q && validPickupId(q.quoteId) &&
    ['COIN', 'STABLE'].includes(q.toAsset) &&
    Number.isSafeInteger(q.amountOutMicro) && q.amountOutMicro > 0 &&
    Number.isSafeInteger(q.feeOutMicro) && q.feeOutMicro >= 0 &&
    typeof q.expiresAt === 'string' && Number.isFinite(Date.parse(q.expiresAt));
}


function readPendingSwap(raw, actor) {
  if (raw === null) return null;
  if (typeof raw !== 'string' || raw.length > 4096 ||
      typeof actor !== 'string' || !actor) throw new Error('Referencia inválida.');
  const p = JSON.parse(raw);
  const exactKeys = (value, keys) => !!value && typeof value === 'object' &&
    !Array.isArray(value) && Object.keys(value).length === keys.length &&
    keys.every(k => Object.prototype.hasOwnProperty.call(value,k));
  const quoteKeys = ['quoteId','fromAsset','toAsset','amountInMicro','amountOutMicro','feeOutMicro','expiresAt'];
  if (!exactKeys(p,['userId','quote']) || p.userId !== actor ||
      !exactKeys(p.quote,quoteKeys) || !validSwapQuote(p.quote) ||
      !['COIN','STABLE'].includes(p.quote.fromAsset) || p.quote.fromAsset === p.quote.toAsset ||
      !Number.isSafeInteger(p.quote.amountInMicro) || p.quote.amountInMicro < 1000000 ||
      p.quote.amountInMicro > 10000000000) throw new Error('Referencia inválida.');
  // Even an expired quote must be reconciled with the server; never discard it here.
  return p.quote;
}


function validPickupId(v) {
  return typeof v === 'string' && v !== '00000000-0000-0000-0000-000000000000' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

function readPendingPickup(raw, actor) {
  if (raw === null) return null;
  if (typeof raw !== 'string' || raw.length > 4096 ||
      typeof actor !== 'string' || !actor) throw new Error('Referencia inválida.');
  const p = JSON.parse(raw);
  const required = ['userId','id','cents','destinationCountry'];
  const allowed = new Set([...required,'createdAt']);
  if (!p || typeof p !== 'object' || Array.isArray(p) ||
      Object.keys(p).some(k => !allowed.has(k)) ||
      !required.every(k => Object.prototype.hasOwnProperty.call(p,k)) ||
      p.userId !== actor || p.destinationCountry !== 'HN' ||
      !validPickupId(p.id) || !Number.isSafeInteger(p.cents) ||
      p.cents < 100 || p.cents > 100000 ||
      (Object.prototype.hasOwnProperty.call(p,'createdAt') &&
        (typeof p.createdAt !== 'string' || !Number.isFinite(Date.parse(p.createdAt)))))
    throw new Error('Referencia inválida.');
  return p;
}


function validatePickupOrders(data) {
  if (!Array.isArray(data) || data.length > 1000) return null;
  const seen = new Set();
  const orders = [];
  for (const order of data) {
    if (!order || !validPickupId(order.orderId) || seen.has(order.orderId) ||
        order.destinationCountry !== 'HN' || order.currency !== 'MWD' || !Number.isSafeInteger(order.amountCents) ||
        order.amountCents < 100 || order.amountCents > 100000 ||
        !['pending','cancelled','expired','simulated_collected'].includes(order.status) ||
        typeof order.createdAt !== 'string' || !Number.isFinite(Date.parse(order.createdAt)) ||
        typeof order.expiresAt !== 'string' || !Number.isFinite(Date.parse(order.expiresAt))) return null;
    seen.add(order.orderId);
    orders.push(Object.freeze({orderId:order.orderId,destinationCountry:order.destinationCountry,
      amountCents:order.amountCents,currency:order.currency,status:order.status,createdAt:order.createdAt,expiresAt:order.expiresAt}));
  }
  return orders;
}



/* A status response is not proof of a different operation with similar data. */
function classifyOperationRecovery(pending, result, intent) {
  if (!pending || !validPendingOperation(pending, pending.userId) || !result || result.mode !== 'sandbox_only' || result.realPaymentsEnabled !== false || result.requestId !== pending.id) return 'invalid';
  if (result.status === 'processed') {
    const cents = result.amountCents;
    const matchingAmount = Number.isSafeInteger(cents) ? cents === pending.cents :
      typeof cents === 'string' && cents === String(pending.cents);
    return result.kind === pending.type && matchingAmount &&
      validPickupId(result.operationId) &&
      (pending.type !== 'transfer' || result.recipientCode === pending.code)
      ? 'processed' : 'invalid';
  }
  if (result.status !== 'unconfirmed') return 'invalid';
  return intent && intent.requestId === pending.id && intent.type === pending.type &&
    intent.cents === pending.cents && intent.code === pending.code ? 'retry' : 'review';
}
// Contract observed in PR #153, not a claim about a deployed server.
function classifyConversionRecovery(quote, result) {
  if (!validSwapQuote(quote) || !result || result.mode !== 'sandbox_only' ||
      result.realPaymentsEnabled !== false || result.quoteId !== quote.quoteId ||
      result.fromAsset !== quote.fromAsset || result.toAsset !== quote.toAsset ||
      !Number.isSafeInteger(quote.amountInMicro) || quote.amountInMicro < 1000000 ||
      quote.amountInMicro > 10000000000 || result.amountInMicro !== quote.amountInMicro ||
      result.amountOutMicro !== quote.amountOutMicro || result.feeOutMicro !== quote.feeOutMicro ||
      !['COIN','STABLE'].includes(quote.fromAsset) || quote.fromAsset === quote.toAsset) return 'invalid';
  if (result.status === 'executed') return validPickupId(result.conversionId) ? 'executed' : 'invalid';
  if (result.conversionId !== null) return 'invalid';
  return ['quoted','expired'].includes(result.status) ? result.status : 'invalid';
}
function createConfirmationGuard() {
  let generation = 0;
  return {
    invalidate() { generation += 1; },
    issue() {
      const ticket = ++generation;
      let used = false;
      return () => {
        if (used || ticket !== generation) return false;
        used = true;
        return true;
      };
    },
  };
}

module.exports = { LIMIT_CENTS, createBoundedReader, formatMWD, availableWalletCents, validAccountHistory, amountToCents, readPending, validSwapWallet, validSwapQuote, readPendingSwap, validPickupId, readPendingPickup, validatePickupOrders, classifyOperationRecovery, classifyConversionRecovery, createConfirmationGuard };
