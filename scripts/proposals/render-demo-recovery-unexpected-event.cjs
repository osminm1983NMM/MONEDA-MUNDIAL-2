'use strict';
// Additional proposal on top of the startup gate. Not included in the APK.
// Render to stdout only; no tests or writes. The previous renderer stays pinned.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const previous = path.join(__dirname, 'render-demo-recovery-startup-gate.cjs');
const raw = fs.readFileSync(previous);
const blob = crypto.createHash('sha1').update('blob ' + raw.length + '\0').update(raw).digest('hex');
if (blob !== 'bb96110f2a500195dfa85f1aa40d5896b85b28c7') throw Error('Unexpected startup gate');
let source = execFileSync(process.execPath, [previous], { encoding: 'utf8' });
const changes = [
  [
    "    let startupTimer = null;\n    const startupQuarantine",
    "    let startupTimer = null;\n    let manualRecoveryExchange = false;\n    const startupQuarantine"
  ],
  [
    "        await recoveryQuarantine.begin();\n        if (!active) return;\n        const { data, error } = await supabase.auth.exchangeCodeForSession(code);",
    "        const generation = await recoveryQuarantine.begin();\n        if (!active || startupLinkFailed || generation !== recoveryQuarantine.currentRevision()) return;\n        manualRecoveryExchange = true;\n        const { data, error } = await supabase.auth.exchangeCodeForSession(code);\n        manualRecoveryExchange = false;\n        if (!active || startupLinkFailed || generation !== recoveryQuarantine.currentRevision()) return;"
  ],
  [
    "        if (claimedCode) recoveryCodeStateRef.current.inFlight.delete(claimedCode);",
    "        if (ownsAuthBusy) manualRecoveryExchange = false;\n        if (claimedCode) recoveryCodeStateRef.current.inFlight.delete(claimedCode);"
  ],
  [
    "      authEventUserRef.current = nextUser;\n      setSession(nextSession);",
    "      // An unanticipated recovery event cannot authorize private screens or\n      // password entry. begin() blocks synchronously and queues persistence.\n      // Do not await or call a Supabase auth method from this callback.\n      if (event === 'PASSWORD_RECOVERY' && (!manualRecoveryExchange || !nextUser)) {\n        recoveryActorRef.current = null;\n        setQuarantineBlocked(true);\n        setNewPassword('');\n        setConfirmNewPassword('');\n        setScreen('Inicio');\n        void recoveryQuarantine.begin().catch(() => {\n          // Remain blocked in this process, including if persistence fails.\n          // A hard stop before durable storage completes is not covered.\n          if (active) {\n            invalidateFinancialSession();\n            setQuarantineBlocked(true);\n          }\n        });\n      }\n      authEventUserRef.current = nextUser;\n      setSession(nextSession);"
  ]
];
for (const [before, after] of changes) {
  if (source.split(before).length !== 2) throw Error('Unexpected recovery event boundary');
  source = source.replace(before, after);
}
// Gate financial entry points and asynchronous continuations on the live
// startup/recovery state rather than a potentially stale rendered screen.
const financialChanges = [
  [
    "  const [quarantineReady, setQuarantineReady] = useState(false);",
    "  const [quarantineReady, setQuarantineReady] = useState(false);\n  const financialStartupReadyRef = useRef(false);"
  ],
  [
    "  const isCurrentUser = id => !!id && id === currentUserRef.current && id === authEventUserRef.current;",
    "  const isCurrentUser = id => !!id && id === currentUserRef.current && id === authEventUserRef.current;\n  // Keep auth identity checks separate: password change and safe logout must work while blocked.\n  const isFinancialSessionCurrent = id => financialStartupReadyRef.current && !recoveryQuarantine.isBlocked() && !recoveryActorRef.current && isCurrentUser(id);"
  ],
  [
    "      isCurrentUser: id => !!id && id === currentUserRef.current && id === authEventUserRef.current,",
    "      isCurrentUser: isFinancialSessionCurrent,"
  ],
  [
    "          setQuarantineReady(true);",
    "          financialStartupReadyRef.current = true;\n          setQuarantineReady(true);"
  ],
  [
    "        startupLinkFailed = true;",
    "        startupLinkFailed = true;\n        financialStartupReadyRef.current = false;"
  ],
  [
    "      active = false;\n      clearTimeout(startupTimer);",
    "      active = false;\n      financialStartupReadyRef.current = false;\n      clearTimeout(startupTimer);"
  ],
  [
    "isCurrentUser={id => isCurrentUser(id) && id === authEventUserRef.current}",
    "isCurrentUser={isFinancialSessionCurrent}"
  ],
  [
    "isActive={() => isCurrentUser(userId) && authEventUserRef.current === userId}",
    "isActive={() => isFinancialSessionCurrent(userId)}"
  ]
];
for (const [before, after] of financialChanges) {
  if (source.split(before).length !== 2) throw Error('Unexpected financial guard boundary');
  source = source.replace(before, after);
}
const financialRanges = [
  [
    "  function confirmSessionAction(",
    "  function beginAuthBusy()",
    2
  ],
  [
    "  async function refreshAccount(",
    "  async function authenticate(",
    4
  ],
  [
    "  async function recoverPendingOperation(",
    "  function prepareOperation(",
    4
  ],
  [
    "  async function loadSwapWallet(",
    "  function navigate(",
    14
  ]
];
for (const [begin, end, expected] of financialRanges) {
  if (source.split(begin).length !== 2 || source.split(end).length !== 2) throw Error('Unexpected financial function boundary');
  const start = source.indexOf(begin), stop = source.indexOf(end, start);
  if (stop <= start) throw Error('Invalid financial range');
  const section = source.slice(start, stop);
  if ((section.match(/\bisCurrentUser\(/g) || []).length !== expected) throw Error('Unexpected financial guard count');
  source = source.slice(0, start) + section.replace(/\bisCurrentUser\(/g, 'isFinancialSessionCurrent(') + source.slice(stop);
}
// Confirm that no auth actor appeared while the persistent marker was removed.
// Do not change the pinned SDK or the prior APK. A failed recheck re-blocks
// synchronously and attempts to restore the marker before returning.
const resolutionBoundary = "      await recoveryQuarantine.resolve(generation, 'signed-out-no-session');";
if (source.split(resolutionBoundary).length !== 3) throw Error('Unexpected recovery resolution count');
source = source.split(resolutionBoundary).join([
  "      await recoveryQuarantine.resolve(generation, 'signed-out-no-session');",
  "      const verification = await supabase.auth.getSession().catch(() => null);",
  "      if (!verification || verification.error || verification.data?.session !== null || authEventUserRef.current || generation !== recoveryQuarantine.currentRevision()) {",
  "        setQuarantineBlocked(true);",
  "        invalidateFinancialSession();",
  "        recoveryActorRef.current = null;",
  "        await recoveryQuarantine.begin();",
  "        throw new Error('Recovery resolution no longer confirmed');",
  "      }",
].join('\n'));
const gate = "const isFinancialSessionCurrent = id => financialStartupReadyRef.current && !recoveryQuarantine.isBlocked() && !recoveryActorRef.current && isCurrentUser(id);";
if (source.split(gate).length !== 2) throw Error('Unexpected financial gate');
source = source.replace(gate, gate.replace('&& !recoveryQuarantine', '&& !recoveryResolutionRef.current && !recoveryQuarantine'));
const refBoundary = '  const financialStartupReadyRef = useRef(false);';
if (source.split(refBoundary).length !== 2) throw Error('Unexpected financial startup ref');
source = source.replace(refBoundary, refBoundary + '\n  const recoveryResolutionRef = useRef(false);');
const resolutionStart = "      await recoveryQuarantine.resolve(generation, 'signed-out-no-session');";
if (source.split(resolutionStart).length !== 3) throw Error('Unexpected resolution gate count');
source = source.split(resolutionStart).join('      recoveryResolutionRef.current = true;\n' + resolutionStart);
const resolutionEnd = '      setQuarantineBlocked(false);';
if (source.split(resolutionEnd).length !== 3) throw Error('Unexpected resolution success count');
source = source.split(resolutionEnd).join('      recoveryResolutionRef.current = false;\n' + resolutionEnd);
// On failure leave the separate ref blocked until a successful safe exit.
// Abrupt termination between marker removal and the recheck remains a limitation.
// In-flight requests sent before invalidation may still commit server-side.
// Existing idempotency/reference reconciliation remains necessary.
// This is a client-side containment proposal, not server-side authorization.
// Independent events are not proven reachable in the pinned SDK configuration.
// A crash before an unexpected-event marker persists remains unresolved.
// A delayed or duplicate event after the exchange conservatively blocks access.
// Require differential tests for these cases and authorized physical acceptance.
// Prior runner validates the earlier proposal only; do not claim coverage here.
process.stdout.write(source);
