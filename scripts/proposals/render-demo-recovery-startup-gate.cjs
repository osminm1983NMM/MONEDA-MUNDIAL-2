'use strict';
// FOLLOW-UP PROPOSAL ONLY. Do not substitute for the CI-verified APK.
// Renders to stdout; does not change the application or run tests.
// The existing approved transformation and its original source remain pinned.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const original = path.join(__dirname, 'render-demo-recovery-quarantine.cjs');
const raw = fs.readFileSync(original);
const blob = crypto.createHash('sha1').update('blob ' + raw.length + '\0').update(raw).digest('hex');
if (blob !== '6fc29a031484939e9ccab25805489591cec411ea') {
  throw Error('Unexpected reviewed recovery transformation');
}
let source = execFileSync(process.execPath, [original], { encoding: 'utf8' });
const changes = [
  [
    "  const [quarantineBlocked, setQuarantineBlocked] = useState(true);",
    "  const [quarantineBlocked, setQuarantineBlocked] = useState(true);\n  const [startupLinkFailed, setStartupLinkFailed] = useState(false);"
  ],
  [
    "    let authEventReceived = false;\n    const startupQuarantine",
    "    let authEventReceived = false;\n    let startupLinkFailed = false;\n    let startupTimer = null;\n    const startupQuarantine"
  ],
  [
    "        setQuarantineBlocked(recoveryQuarantine.isBlocked());\n        setQuarantineReady(true);",
    "        setQuarantineBlocked(recoveryQuarantine.isBlocked());"
  ],
  [
    "      await startupQuarantine;\n      if (!active) return;\n      let claimedCode",
    "      await startupQuarantine;\n      if (!active || startupLinkFailed) return;\n      let claimedCode"
  ],
  [
    "    Linking.getInitialURL().then(url => {\n      if (active) void handleAuthUrl(url);\n    }).catch(error => {\n      if (active) message('Enlace de acceso', error.message || 'No se pudo abrir el enlace.');\n    });",
    "    // Only bound the initial URL lookup and marker restoration, not an\n    // exchange already in progress. A timeout must never authorize access.\n    const startupDeadline = new Promise((_, reject) => {\n      startupTimer = setTimeout(() => reject(new Error('STARTUP_LINK_TIMEOUT')), 15000);\n    });\n    Promise.race([Promise.all([Linking.getInitialURL(), startupQuarantine]), startupDeadline])\n      .then(async ([url]) => {\n        clearTimeout(startupTimer);\n        if (!active || startupLinkFailed) return;\n        await handleAuthUrl(url);\n        if (active && !startupLinkFailed) {\n          setQuarantineBlocked(recoveryQuarantine.isBlocked());\n          setQuarantineReady(true);\n        }\n      }).catch(() => {\n        clearTimeout(startupTimer);\n        startupLinkFailed = true;\n        if (active) {\n          invalidateFinancialSession();\n          setStartupLinkFailed(true);\n        }\n      });"
  ],
  [
    "      active = false;\n      subscription.unsubscribe();",
    "      active = false;\n      clearTimeout(startupTimer);\n      subscription.unsubscribe();"
  ],
  [
    "{authLoading || !quarantineReady || (session && (userId !== preparedUserId || sessionRevision !== preparedSessionRevision)) ?",
    "{startupLinkFailed ? (\n          <View style={styles.card}>\n            <Text style={styles.heading}>Inicio seguro no disponible</Text>\n            <Text style={styles.muted}>Tus datos permanecen ocultos. Cierra completamente la aplicación y vuelve a abrirla. No borres tus datos.</Text>\n          </View>\n        ) : authLoading || !quarantineReady || (session && (userId !== preparedUserId || sessionRevision !== preparedSessionRevision)) ?"
  ]
];
for (const [before, after] of changes) {
  if (source.split(before).length !== 2) throw Error('Unexpected startup gate boundary');
  source = source.replace(before, after);
}
// This proposal does not handle an independent PASSWORD_RECOVERY event
// without a validated link exchange. Nor does it bound an exchange already
// in flight: never retry or release the quarantine on an ambiguous result.
// The 15-second startup lookup threshold is a proposed UX choice, not an SDK
// guarantee. Late lookup completion cannot re-enable the financial UI.
// Required differential acceptance: delayed/null/error/never-settled initial
// URL or marker restoration; unmount before deadline; late completion after
// timeout; warm/cold duplicate delivery; interrupted recovery; no private UI
// or financial requests before gate ready; no secret logging.
// Verify on Android before changing any build workflow or delivering an APK.
process.stdout.write(source);
