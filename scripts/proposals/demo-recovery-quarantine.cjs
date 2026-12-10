'use strict';
// Proposed recovery quarantine, not wired into the installed App.js.
// Use the same encrypted authStorage adapter and its exact DEMO auth namespace.
// Only a fixed marker is persisted: no account ID, recovery code, token or password.
function createRecoveryQuarantine(storage, authKey) {
  if (!storage || typeof storage.getItem !== 'function' ||
      typeof storage.setItem !== 'function' || typeof storage.removeItem !== 'function' ||
      typeof authKey !== 'string' || !/^sb-[a-zA-Z0-9]+-auth-token$/.test(authKey)) {
    throw new Error('Invalid recovery quarantine adapter');
  }
  const key = authKey + '-recovery-quarantine-v1';
  const marker = 'recovery-pending-v1';
  let blocked = true;
  let revision = 0;
  let tail = Promise.resolve();
  function enqueue(work) {
    const result = tail.then(work);
    tail = result.then(() => undefined, () => undefined);
    return result;
  }
  function blockNow() {
    blocked = true;
    return ++revision;
  }
  return {
    isBlocked: () => blocked,
    // Must finish before startup session restoration can unlock private screens.
    restore() {
      const generation = blockNow();
      return enqueue(async () => {
        const value = await storage.getItem(key);
        // Unknown/corrupt values are blocked, not discarded.
        if (generation === revision) blocked = value !== null;
        return { blocked, revision: generation };
      });
    },
    // Must be awaited successfully BEFORE exchangeCodeForSession is invoked.
    begin() {
      const generation = blockNow();
      return enqueue(async () => {
        await storage.setItem(key, marker);
        if (await storage.getItem(key) !== marker || generation !== revision) {
          throw new Error('Recovery quarantine not verified');
        }
        return generation;
      });
    },
    // Call ONLY after confirmed password update for the same recovery actor,
    // or confirmed sign-out and an empty restored auth session.
    // The caller must serialize all auth actions and recheck actor/session
    // after awaiting this method, before allowing any private UI or RPC.
    resolve(generation, outcome) {
      if (!['password-updated','signed-out-no-session'].includes(outcome) ||
          generation !== revision || !blocked) {
        return Promise.reject(new Error('Unverified recovery resolution'));
      }
      return enqueue(async () => {
        if (generation !== revision) throw new Error('Recovery generation changed');
        await storage.removeItem(key);
        if (await storage.getItem(key) !== null || generation !== revision) {
          throw new Error('Recovery quarantine removal not verified');
        }
        blocked = false;
        return true;
      });
    },
    currentRevision: () => revision,
  };
}
module.exports = { createRecoveryQuarantine };
