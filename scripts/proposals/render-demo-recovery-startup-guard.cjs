'use strict';
// Independent draft: layer on the exact approved recovery renderer output.
// No APK, hosted changes, or automatic execution. Requires review before use.
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const path = require('node:path');
const crypto = require('node:crypto');
const renderer = path.join(__dirname, 'render-demo-recovery-quarantine.cjs');
const raw = fs.readFileSync(renderer);
const hash = crypto.createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
if (hash !== '6fc29a031484939e9ccab25805489591cec411ea') throw Error('Unexpected recovery renderer baseline');
let source = execFileSync(process.execPath,[renderer],{encoding:'utf8'});
const changes = [
  [
    "  const [authLoading, setAuthLoading] = useState(true);",
    "  const [authLoading, setAuthLoading] = useState(true);\n  const [initialLinkReady, setInitialLinkReady] = useState(false);\n  const initialLinkReadyRef = useRef(false);\n  const recoveryResolvingRef = useRef(false);\n  const [initialLinkFailed, setInitialLinkFailed] = useState(false);"
  ],
  [
    "    Linking.getInitialURL().then(url => {\n      if (active) void handleAuthUrl(url);\n    }).catch(error => {\n      if (active) message('Enlace de acceso', error.message || 'No se pudo abrir el enlace.');\n    });",
    "    // Fail closed until the initial Android link has been processed.\n    Linking.getInitialURL().then(async url => {\n      if (!active) return;\n      await handleAuthUrl(url);\n      if (active) {\n        initialLinkReadyRef.current = true;\n        setInitialLinkReady(true);\n      }\n    }).catch(() => {\n      if (active) {\n        initialLinkReadyRef.current = false;\n        setInitialLinkReady(false);\n        setInitialLinkFailed(true);\n      }\n    });"
  ],
  [
    "    if (!quarantineReady || recoveryQuarantine.isBlocked() || !userId || recoveryActorRef.current || !isCurrentUser(userId)) {",
    "    if (!initialLinkReady || !quarantineReady || recoveryQuarantine.isBlocked() || !userId || recoveryActorRef.current || !isCurrentUser(userId)) {"
  ],
  [
    "  }, [userId, sessionRevision, quarantineReady, quarantineBlocked]);",
    "  }, [userId, sessionRevision, quarantineReady, quarantineBlocked, initialLinkReady]);"
  ],
  [
    "    if (recoveryQuarantine.isBlocked() || !isCurrentUser(id) || recoveryActorRef.current) return;",
    "    if (!initialLinkReadyRef.current || recoveryQuarantine.isBlocked() || !isCurrentUser(id) || recoveryActorRef.current) return;"
  ],
  [
    "    if (recoveryQuarantine.isBlocked()) return;\n    const cleanEmail",
    "    if (!initialLinkReadyRef.current || recoveryQuarantine.isBlocked()) return;\n    const cleanEmail"
  ],
  [
    "{authLoading || !quarantineReady || (session &&",
    "{initialLinkFailed ? (<View style={styles.card}><Text style={styles.heading}>Acceso protegido</Text><Text style={styles.muted}>No se pudo verificar el enlace inicial. Cierra completamente la aplicación y vuelve a abrirla. Tus datos permanecen ocultos.</Text></View>) : authLoading || !initialLinkReady || !quarantineReady || (session &&"
  ],
  [
    "      isCurrentUser: id => !!id && id === currentUserRef.current && id === authEventUserRef.current,",
    "      isCurrentUser: id => isFinancialUser(id),"
  ],
  [
    "    if (!isCurrentUser(actorId) || preparedUserId !== actorId || preparedSessionRevision !== reservationSessionRevisionRef.current || recoveryActorRef.current || authBusyRef.current) return;",
    "    if (!isFinancialAction(actorId) || preparedUserId !== actorId || preparedSessionRevision !== reservationSessionRevisionRef.current || recoveryActorRef.current || authBusyRef.current) return;"
  ],
  [
    "      if (!isCurrentUser(actorId) || preparedSessionRevision !== reservationSessionRevisionRef.current || recoveryActorRef.current || authBusyRef.current) return;",
    "      if (!isFinancialAction(actorId) || preparedSessionRevision !== reservationSessionRevisionRef.current || recoveryActorRef.current || authBusyRef.current) return;"
  ],
  [
    "  const isCurrentUser = id => !!id && id === currentUserRef.current && id === authEventUserRef.current;",
    "  const isCurrentUser = id => !!id && id === currentUserRef.current && id === authEventUserRef.current;\n  // Keep actor identity usable for password reset and logout; restrict financial work separately.\n  const isFinancialUser = id => initialLinkReadyRef.current && !recoveryResolvingRef.current && !recoveryQuarantine.isBlocked() && !recoveryActorRef.current && isCurrentUser(id);\n  // The stable reservation reader uses live identity; render-bound actions also require their original session generation.\n  const isFinancialAction = id => isFinancialUser(id) && sessionRevision === reservationSessionRevisionRef.current;"
  ],
  [
    "  async function requestPasswordReset() {\n    const cleanEmail",
    "  async function requestPasswordReset() {\n    if (!initialLinkReadyRef.current || recoveryQuarantine.isBlocked()) return;\n    const cleanEmail"
  ],
  [
    "  function navigate(to) {\n    setScreen(to);",
    "  function navigate(to) {\n    if (!isFinancialAction(userId)) return;\n    setScreen(to);"
  ],
  [
    "  function resumePendingOperation() {\n    const pending",
    "  function resumePendingOperation() {\n    if (!isFinancialAction(userId)) return;\n    const pending"
  ],
  [
    "  function resumePendingPickup() {\n    const pending",
    "  function resumePendingPickup() {\n    if (!isFinancialAction(userId)) return;\n    const pending"
  ],
  [
    "    let authEventReceived = false;\n    const startupQuarantine",
    "    let authEventReceived = false;\n    let expectedRecoveryExchange = false;\n    let authUrlTail = Promise.resolve();\n    const startupQuarantine"
  ],
  [
    "        const { data, error } = await supabase.auth.exchangeCodeForSession(code);",
    "        expectedRecoveryExchange = true;\n        const { data, error } = await supabase.auth.exchangeCodeForSession(code);"
  ],
  [
    "        if (ownsAuthBusy && active) endAuthBusy();",
    "        if (ownsAuthBusy) {\n          expectedRecoveryExchange = false;\n          if (active) endAuthBusy();\n        }"
  ],
  [
    "    supabase.auth.getSession()\n      .then",
    "    // Serialize initial and warm links; do not allow a duplicate to bypass an in-flight exchange.\n    const enqueueAuthUrl = url => {\n      const result = authUrlTail.then(() => active ? handleAuthUrl(url) : undefined);\n      authUrlTail = result.catch(() => undefined);\n      return result;\n    };\n\n    supabase.auth.getSession()\n      .then"
  ],
  [
    "        // The auth event alone does not authorize password entry.",
    "        // An unexpected recovery event is not a normal session even if the actor matches.\n        if (!expectedRecoveryExchange) {\n          setQuarantineBlocked(true);\n          // begin() blocks synchronously, then persists the marker. Never await SDK calls here.\n          void recoveryQuarantine.begin().catch(() => {\n            if (active) message('Recuperación pendiente', 'No se pudo guardar la protección. Cierra la sesión de forma segura antes de continuar.');\n          });\n        }\n        // The auth event alone does not authorize password entry."
  ],
  [
    "      void handleAuthUrl(url);",
    "      void enqueueAuthUrl(url).catch(() => {\n        if (active) message('Enlace de acceso', 'No se pudo procesar el enlace de forma segura.');\n      });"
  ],
  [
    "      await handleAuthUrl(url);",
    "      await enqueueAuthUrl(url);"
  ]
];
for (const [before,after] of changes) {
  if (source.split(before).length !== 2) throw Error('Unexpected startup source boundary');
  source = source.replace(before,after);
}
// Apply the financial predicate to entry and late-response checks, but never to auth identity checks.
const financialFunctions = ["refreshAccount","recoverPendingOperation","executeOperation","loadSwapWallet","requestSwapQuote","confirmSwap","recoverPendingPickup","createDemoPickup","loadPickupOrders","cancelDemoPickup"];
for (const name of financialFunctions) {
  const startMarker = '  async function ' + name + '(';
  if (source.split(startMarker).length !== 2) throw Error('Unexpected financial function: ' + name);
  const start = source.indexOf(startMarker);
  const tail = source.slice(start + startMarker.length);
  const next = tail.search(/\n  (?:async )?function [A-Za-z]/);
  if (next < 0) throw Error('Missing financial function boundary: ' + name);
  const end = start + startMarker.length + next;
  const body = source.slice(start, end);
  if (!body.includes('isCurrentUser(')) throw Error('Missing financial identity check: ' + name);
  source = source.slice(0, start) + body.replace(/\bisCurrentUser\(/g, 'isFinancialAction(') + source.slice(end);
}
// Keep financial entry points closed while the durable marker is being removed.
// Recheck the live auth actor and quarantine generation after that asynchronous step.
const resolveLine = "      await recoveryQuarantine.resolve(generation, 'signed-out-no-session');";
if (source.split(resolveLine).length !== 3) throw Error('Unexpected recovery resolution count');
source = source.split(resolveLine).join(`      recoveryResolvingRef.current = true;
      try {
        await recoveryQuarantine.resolve(generation, 'signed-out-no-session');
        if (authEventUserRef.current || recoveryQuarantine.currentRevision() !== generation || recoveryQuarantine.isBlocked()) {
          setQuarantineBlocked(true);
          if (!recoveryQuarantine.isBlocked()) await recoveryQuarantine.begin();
          throw new Error('Recovery session changed during resolution');
        }
      } finally {
        recoveryResolvingRef.current = false;
      }`);
// Apply the recovery boundary to child-screen callbacks and owner RPCs.
const childBoundaries = [
  [
    "import React, { useEffect, useRef, useState } from 'react';",
    "import React, { useEffect, useMemo, useRef, useState } from 'react';"
  ],
  [
    "  function prepareOperation(type) {\n    if (pendingOperationRecoveryError)",
    "  function prepareOperation(type) {\n    if (!isFinancialAction(userId)) return;\n    if (pendingOperationRecoveryError)"
  ],
  [
    "isCurrentUser={id => isCurrentUser(id) && id === authEventUserRef.current}",
    "isCurrentUser={id => isFinancialUser(id) && sessionRevision === reservationSessionRevisionRef.current && !accountPrivacyRef.current.blocked}"
  ],
  [
    "<RemittanceQuoteScreen key={userId} supabase={supabase}\n              isActive={() => isCurrentUser(userId) && authEventUserRef.current === userId} />",
    "<RemittanceQuoteScreen key={userId + ':' + sessionRevision} supabase={supabase}\n              isActive={() => isFinancialUser(userId) && sessionRevision === reservationSessionRevisionRef.current && !accountPrivacyRef.current.blocked} />"
  ],
  [
    "      if (accountPrivacyRef.current.blocked) accountPrivacyRef.current = {blocked:false};",
    "      const owner = a.data?.role === 'owner';\n      if (accountPrivacyRef.current.blocked || accountPrivacyRef.current.owner !== owner) {\n        accountPrivacyRef.current = {blocked:false, owner};\n      }"
  ],
  [
    "  function invalidateFinancialSession() {",
    "  // Only the owner screen receives this narrow, generation-scoped RPC adapter.\n  const ownerClient = useMemo(() => {\n    const allowed = () => isFinancialUser(userId) && sessionRevision === reservationSessionRevisionRef.current && !accountPrivacyRef.current.blocked && accountPrivacyRef.current.owner === true;\n    const permitted = new Set(['mwd_owner_partners_demo', 'mwd_owner_partner_locations_demo', 'mwd_owner_partner_audit_demo', 'mwd_owner_partner_save_demo', 'mwd_owner_partner_set_status_demo', 'mwd_owner_partner_location_save_demo']);\n    return { async rpc(name, params) {\n      const privacy = accountPrivacyRef.current;\n      if (!permitted.has(name) || !allowed()) throw new Error('Sesión administrativa no disponible.');\n      const result = await supabase.rpc(name, params);\n      if (!allowed() || accountPrivacyRef.current !== privacy) throw new Error('Sesión administrativa no disponible.');\n      return result;\n    } };\n  }, [userId, sessionRevision]);\n  function invalidateFinancialSession() {"
  ],
  [
    "<PartnerRegistryScreen supabase={supabase} />",
    "<PartnerRegistryScreen key={userId + ':' + sessionRevision} supabase={ownerClient} />"
  ]
];
for (const [before, after] of childBoundaries) {
  if (source.split(before).length !== 2) throw Error('Unexpected child screen boundary');
  source = source.replace(before, after);
}
// Keep transfer dispatch and native confirmation tied to the verified privacy snapshot.
const transferBoundaries = [
  [
    "  function confirmSessionAction(title, detail, action) {\n    const actorId = userId;",
    "  function confirmSessionAction(title, detail, action) {\n    const actorId = userId;\n    const privacy = accountPrivacyRef.current;\n    if (privacy.blocked) return;"
  ],
  [
    "      if (confirmationRef.current !== token) return;\n      confirmationRef.current = null;",
    "      if (confirmationRef.current !== token) return;\n      confirmationRef.current = null;\n      if (accountPrivacyRef.current !== privacy || privacy.blocked) return;"
  ],
  [
    "  async function executeOperation(type, cents, code = '') {\n    if (busyRef.current) return;",
    "  async function executeOperation(type, cents, code = '') {\n    const privacy = accountPrivacyRef.current;\n    if (privacy.blocked || busyRef.current) return;\n    const privacyCurrent = () => accountPrivacyRef.current === privacy && !privacy.blocked;"
  ]
];
for (const [before, after] of transferBoundaries) {
  if (source.split(before).length !== 2) throw Error('Unexpected transfer boundary');
  source = source.replace(before, after);
}
const transferStart = source.indexOf('  async function executeOperation(');
const transferEnd = source.indexOf('  function prepareOperation(', transferStart);
if (transferStart < 0 || transferEnd <= transferStart) throw Error('Missing transfer function');
let transfer = source.slice(transferStart, transferEnd);
// Keep cleanup of the local busy token separate from the privacy gate.
// All other post-await actions, including dispatch and removal of references,
// must stop when the account snapshot becomes invalid.
const cleanup = '    } finally {\n      if (isActive()) {';
if (transfer.split(cleanup).length !== 2) throw Error('Unexpected transfer cleanup');
const [work, finalCleanup] = transfer.split(cleanup);
transfer = work.replace(/if \(!isActive\(\)\) return;/g, 'if (!isActive() || !privacyCurrent()) return;')
  .replace('    } catch (error) {\n      if (isActive()) {', '    } catch (error) {\n      if (isActive() && privacyCurrent()) {')
  + cleanup + finalCleanup;
source = source.slice(0, transferStart) + transfer + source.slice(transferEnd);
// Fail closed on corrupt local references and verify durable writes before dispatch.
const pendingBoundaries = [
  [
    "    setItem: (key, value) => enqueue(key, () => nativeStorage.setItem(key, value)),",
    "    setItem: (key, value) => enqueue(key, async () => {\n      const existing = await nativeStorage.getItem(key);\n      // Never overwrite an uncertain or malformed reference with another request.\n      if (existing !== null && existing !== value) throw new Error('Referencia pendiente no reconciliada.');\n      if (existing === null) await nativeStorage.setItem(key, value);\n      if (await nativeStorage.getItem(key) !== value) throw new Error('No se pudo verificar la referencia guardada.');\n    }),"
  ],
  [
    "      if (!saved) {\n        pendingRef.current = null;",
    "      if (saved === null) {\n        pendingRef.current = null;"
  ],
  [
    "        if (saved) pending = parsePendingOperation(saved, actorId);",
    "        if (saved !== null) pending = parsePendingOperation(saved, actorId);"
  ],
  [
    "      if (saved) {\n        const pending = JSON.parse(saved);",
    "      if (saved !== null) {\n        const pending = JSON.parse(saved);",
    2
  ],
  [
    "      if (!isActive() || !saved) return;",
    "      if (!isActive() || saved === null) return;"
  ],
  [
    "        if (saved) pending = parsePendingPickup(saved, actorId);",
    "        if (saved !== null) pending = parsePendingPickup(saved, actorId);"
  ]
];
for (const [before, after, count = 1] of pendingBoundaries) {
  if (source.split(before).length !== count + 1) throw Error('Unexpected pending storage boundary');
  source = source.split(before).join(after);
}
// Use the existing actor-scoped reconciliation RPC before clearing conversion references.
const confirmBefore = "      const { data, error, status } = await supabase.rpc('mwd_conversion_confirm_demo', {\n        p_quote_id: quote.quoteId,\n      });\n      if (!isActive() || !privacyCurrent()) return;\n      if (error) {\n        if (isDefinitiveRpcRejection(error, status)) {\n          await AsyncStorage.removeItem(key);\n          if (!isActive() || !privacyCurrent()) return;\n          swapQuoteRef.current = null;\n          setSwapQuote(null);\n          message('Cotización rechazada',\n            (error.message || 'La cotización ya no se puede usar.') +\n            '\\nLa conversión no se registró. Solicita una cotización nueva.');\n          return;\n        }\n        throw error;\n      }\n      if (!['ok', 'already_processed'].includes(data?.status)) throw new Error('Confirmación no reconocida.');\n      await AsyncStorage.removeItem(key);\n      if (!isActive() || !privacyCurrent()) return;\n      swapQuoteRef.current = null;\n      setSwapQuote(null);\n";
const confirmAfter = "      // A response to confirmation is not sufficient evidence to retire a durable reference.\n      // Read the authoritative, actor-scoped reconciliation projection even after a lost response.\n      let confirmation = null;\n      try {\n        confirmation = await supabase.rpc('mwd_conversion_confirm_demo', { p_quote_id: quote.quoteId });\n      } catch {\n        // The write may have committed. Never issue a second write here.\n      }\n      if (!isActive() || !privacyCurrent()) return;\n      const reconciliation = await supabase.rpc('mwd_conversion_reconcile_demo', { p_quote_id: quote.quoteId });\n      if (!isActive() || !privacyCurrent()) return;\n      if (reconciliation.error) throw new Error('No se pudo conciliar la conversión. Conservamos su referencia.');\n      const result = reconciliation.data;\n      const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;\n      const matches = result?.mode === 'sandbox_only' && result.realPaymentsEnabled === false &&\n        result.quoteId === quote.quoteId && result.fromAsset === quote.fromAsset &&\n        result.toAsset === quote.toAsset &&\n        ['amountInMicro','amountOutMicro','feeOutMicro'].every(field =>\n          Number.isSafeInteger(quote[field]) && quote[field] >= 0 && result[field] === quote[field]);\n      if (!matches) throw new Error('La conciliación no coincide con la cotización guardada.');\n      if (result.status === 'expired' && result.conversionId === null) {\n        if (['ok','already_processed'].includes(confirmation?.data?.status)) {\n          throw new Error('Confirmación y conciliación contradictorias. Conservamos la referencia.');\n        }\n        await AsyncStorage.removeItem(key);\n        if (!isActive() || !privacyCurrent()) return;\n        swapQuoteRef.current = null;\n        setSwapQuote(null);\n        message('Cotización vencida', 'La conciliación confirmó que no se ejecutó. Solicita una nueva cotización.');\n        return;\n      }\n      if (result.status !== 'executed' || !uuid.test(result.conversionId || '')) {\n        throw new Error('La conversión sigue pendiente de conciliación.');\n      }\n      if (['ok','already_processed'].includes(confirmation?.data?.status) &&\n          (confirmation.data.conversionId !== result.conversionId || confirmation.data.realPaymentsEnabled !== false)) {\n        throw new Error('La confirmación no coincide con la conciliación.');\n      }\n      await AsyncStorage.removeItem(key);\n      if (!isActive() || !privacyCurrent()) return;\n      swapQuoteRef.current = null;\n      setSwapQuote(null);\n";
if (source.split(confirmBefore).length !== 2) throw Error('Unexpected conversion reconciliation boundary');
source = source.replace(confirmBefore, confirmAfter);
process.stdout.write(source);
