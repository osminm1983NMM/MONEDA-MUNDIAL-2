// Draft DEMO journal. Inject Expo SecureStore, never fall back to plaintext.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIMIT = 100000000;
function keyFor(actor) {
  if (typeof actor !== 'string' || !UUID.test(actor)) throw Error('JOURNAL_ACTOR_INVALID');
  return 'mwd.demo.operation.v1.' + actor.toLowerCase();
}
function parseRecord(raw, actor) {
  const row = JSON.parse(raw);
  if (!row || Object.keys(row).sort().join(',') !== 'actor,cents,code,id,type,v' ||
      row.v !== 1 || row.actor !== actor || typeof row.id !== 'string' || !UUID.test(row.id) ||
      !['transfer','contribution'].includes(row.type) ||
      !Number.isSafeInteger(row.cents) || row.cents < 1 || row.cents > LIMIT ||
      typeof row.code !== 'string' ||
      (row.type === 'transfer' ? !/^MWD-[A-F0-9]{16}$/.test(row.code) : row.code !== ''))
    throw Error('JOURNAL_RECORD_INVALID');
  return Object.freeze(row);
}
function same(a,b) {
  return !!a && !!b && ['actor','id','type','cents','code','v'].every(k => a[k] === b[k]);
}
export function createOperationJournal(secureStore, legacyStorage) {
  const queues = new Map();
  function queue(actor, work) {
    const key = keyFor(actor);
    const result = (queues.get(key) || Promise.resolve()).then(async () => {
      if (!await secureStore.isAvailableAsync()) throw Error('JOURNAL_SECURE_STORAGE_UNAVAILABLE');
      // A previous release may have left a plaintext record; never silently
      // ignore or delete it. A separate authorized migration must reconcile it.
      if (await legacyStorage.getItem('mwd_pending_operation:' + actor) !== null)
        throw Error('JOURNAL_LEGACY_RECORD_REQUIRES_REVIEW');
      const options = {keychainAccessible: secureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
      const raw = await secureStore.getItemAsync(key, options);
      const current = raw === null ? null : parseRecord(raw, actor);
      return work(key, options, current);
    });
    const tail = result.then(() => undefined, () => undefined);
    queues.set(key, tail);
    tail.then(() => { if (queues.get(key) === tail) queues.delete(key); });
    return result;
  }
  return Object.freeze({
    read: actor => queue(actor, (_key, _opts, current) => current),
    save: (actor, operation) => queue(actor, async (key, opts, current) => {
      const record = parseRecord(JSON.stringify({v:1, actor, id:operation.id,
        type:operation.type, cents:operation.cents, code:operation.code}), actor);
      if (current && !same(current, record)) throw Error('JOURNAL_CONFLICT');
      if (!current) await secureStore.setItemAsync(key, JSON.stringify(record), opts);
      const verified = parseRecord(await secureStore.getItemAsync(key, opts), actor);
      if (!same(verified, record)) throw Error('JOURNAL_WRITE_NOT_VERIFIED');
      return verified;
    }),
    clearConfirmed: (actor, expected, status) => queue(actor, async (key, opts, current) => {
      if (!same(current, expected) || !matchesProcessedStatus(expected, status))
        throw Error('JOURNAL_CONFIRMATION_MISMATCH');
      await secureStore.deleteItemAsync(key, opts);
      if (await secureStore.getItemAsync(key, opts) !== null)
        throw Error('JOURNAL_CLEAR_NOT_VERIFIED');
    }),
  });
}
// Contract grounded in the historical mwd_operation_status_demo(uuid) proposal.
// Never accept a response for another request, even if the amounts match.
export function matchesUnconfirmedStatus(operation, status) {
  return !!operation && status?.mode === 'sandbox_only' && status.realPaymentsEnabled === false &&
    status.status === 'unconfirmed' && status.requestId === operation.id;
}
export function matchesProcessedStatus(operation, status) {
  const amount = status?.amountCents;
  return !!operation && status?.mode === 'sandbox_only' && status.realPaymentsEnabled === false &&
    status.status === 'processed' &&
    status.requestId === operation.id && typeof status.operationId === 'string' && UUID.test(status.operationId) &&
    status.kind === operation.type &&
    (typeof amount === 'number' || (typeof amount === 'string' && /^(0|[1-9][0-9]*)$/.test(amount))) &&
    Number.isSafeInteger(Number(amount)) && Number(amount) === operation.cents &&
    typeof status.createdAt === 'string' && Number.isFinite(Date.parse(status.createdAt)) &&
    (operation.type === 'transfer' ? status.recipientCode === operation.code : status.recipientCode === null);
}
export function createDemoReceipt(operation, status) {
  if (!matchesProcessedStatus(operation, status)) throw Error('RECEIPT_STATUS_INVALID');
  return Object.freeze({actor:operation.actor, requestId:operation.id, operationId:status.operationId,
    type:operation.type, cents:operation.cents, createdAt:status.createdAt});
}
