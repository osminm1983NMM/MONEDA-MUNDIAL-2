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
    "  const [authLoading, setAuthLoading] = useState(true);\n  const [initialLinkReady, setInitialLinkReady] = useState(false);\n  const initialLinkReadyRef = useRef(false);\n  const [initialLinkFailed, setInitialLinkFailed] = useState(false);"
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
    "      isCurrentUser: id => initialLinkReadyRef.current && !recoveryQuarantine.isBlocked() && !!id && id === currentUserRef.current && id === authEventUserRef.current,"
  ],
  [
    "    if (!isCurrentUser(actorId) || preparedUserId !== actorId || preparedSessionRevision !== reservationSessionRevisionRef.current || recoveryActorRef.current || authBusyRef.current) return;",
    "    if (!initialLinkReadyRef.current || recoveryQuarantine.isBlocked() || !isCurrentUser(actorId) || preparedUserId !== actorId || preparedSessionRevision !== reservationSessionRevisionRef.current || recoveryActorRef.current || authBusyRef.current) return;"
  ],
  [
    "      if (!isCurrentUser(actorId) || preparedSessionRevision !== reservationSessionRevisionRef.current || recoveryActorRef.current || authBusyRef.current) return;",
    "      if (!initialLinkReadyRef.current || recoveryQuarantine.isBlocked() || !isCurrentUser(actorId) || preparedSessionRevision !== reservationSessionRevisionRef.current || recoveryActorRef.current || authBusyRef.current) return;"
  ]
];
for (const [before,after] of changes) {
  if (source.split(before).length !== 2) throw Error('Unexpected startup source boundary');
  source = source.replace(before,after);
}
process.stdout.write(source);
