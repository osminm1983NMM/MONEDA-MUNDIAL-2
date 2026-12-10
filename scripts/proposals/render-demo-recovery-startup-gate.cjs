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
    '        setQuarantineBlocked(recoveryQuarantine.isBlocked());\n        setQuarantineReady(true);',
    '        setQuarantineBlocked(recoveryQuarantine.isBlocked());'
  ],
  [
    "    Linking.getInitialURL().then(url => {\n      if (active) void handleAuthUrl(url);\n    }).catch(error => {\n      if (active) message('Enlace de acceso', error.message || 'No se pudo abrir el enlace.');\n    });",
    "    // Keep the financial UI closed until both storage restoration and\n    // initial link processing finish. The SDK and Linking can resolve independently.\n    Linking.getInitialURL().then(async url => {\n      await startupQuarantine;\n      if (!active) return;\n      await handleAuthUrl(url);\n      if (active) {\n        setQuarantineBlocked(recoveryQuarantine.isBlocked());\n        setQuarantineReady(true);\n      }\n    }).catch(() => {\n      // Fail closed; do not log URL, token, or native exception text.\n      if (active) {\n        invalidateFinancialSession();\n        message('Acceso seguro', 'No se pudo verificar el inicio. Cierra y vuelve a abrir la aplicación.');\n      }\n    });"
  ],
];
for (const [before, after] of changes) {
  if (source.split(before).length !== 2) throw Error('Unexpected startup gate boundary');
  source = source.replace(before, after);
}
// This proposal does not handle an independent PASSWORD_RECOVERY event that
// lacks a validated link exchange, nor a Linking promise that never settles.
// Required differential acceptance: delayed/null/error initial URL; existing
// session plus cold recovery; duplicate warm/cold delivery; interruption;
// no private UI or financial request until gate ready; no secret logging.
// Verify on Android before changing any build workflow or delivering an APK.
process.stdout.write(source);
