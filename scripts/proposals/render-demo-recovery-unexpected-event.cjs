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
// This is a client-side containment proposal, not server-side authorization.
// Independent events are not proven reachable in the pinned SDK configuration.
// A crash before an unexpected-event marker persists remains unresolved.
// A delayed or duplicate event after the exchange conservatively blocks access.
// Require differential tests for these cases and authorized physical acceptance.
// Prior runner validates the earlier proposal only; do not claim coverage here.
process.stdout.write(source);
