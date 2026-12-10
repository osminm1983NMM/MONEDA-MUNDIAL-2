'use strict';
// Draft source transformation. No application files are written or tests run.
// Usage after review: node scripts/proposals/render-demo-recovery-quarantine.cjs > /path/to/disposable/App.js
// Also copy demo-recovery-quarantine.cjs to recovery-quarantine.js next to generated App.js.
// Do not apply to the current candidate or release branch without separate approval.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const raw = fs.readFileSync(path.join(root, 'App.js'));
const blob = crypto.createHash('sha1').update('blob ' + raw.length + '\0').update(raw).digest('hex');
if (blob !== '2c450009fd29cc81361a59a454af2cb7db3eeba3') throw Error('Unexpected App.js baseline');
const changes = [
  [
    "import { createAuthStorage, createMemoryAuthStorage } from './auth-storage';",
    "import { createAuthStorage, createMemoryAuthStorage } from './auth-storage';\nimport { createRecoveryQuarantine } from './recovery-quarantine';"
  ],
  [
    "const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {",
    "const recoveryQuarantine = createRecoveryQuarantine(authStorage, AUTH_STORAGE_KEY);\nconst supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {"
  ],
  [
    "  const [authLoading, setAuthLoading] = useState(true);",
    "  const [authLoading, setAuthLoading] = useState(true);\n  const [quarantineReady, setQuarantineReady] = useState(false);\n  const [quarantineBlocked, setQuarantineBlocked] = useState(true);"
  ],
  [
    "    let authEventReceived = false;\n    const handleAuthUrl",
    "    let authEventReceived = false;\n    const startupQuarantine = recoveryQuarantine.restore().catch(() => null).then(() => {\n      if (active) {\n        setQuarantineBlocked(recoveryQuarantine.isBlocked());\n        setQuarantineReady(true);\n      }\n    });\n    const handleAuthUrl"
  ],
  [
    "      if (!url) return;\n      let claimedCode",
    "      if (!url) return;\n      await startupQuarantine;\n      if (!active) return;\n      let claimedCode"
  ],
  [
    "        const { data, error } = await supabase.auth.exchangeCodeForSession(code);",
    "        // Persist the marker before the SDK can store the recovery session.\n        setQuarantineBlocked(true);\n        recoveryActorRef.current = null;\n        invalidateFinancialSession();\n        await recoveryQuarantine.begin();\n        if (!active) return;\n        const { data, error } = await supabase.auth.exchangeCodeForSession(code);"
  ],
  [
    "        recoveryActorRef.current = nextUser;\n        setNewPassword('');\n        setConfirmNewPassword('');\n        setScreen('CambiarContraseña');",
    "        // The auth event alone does not authorize password entry.\n        // The awaited exchange must validate redirectType and the actor first.\n        recoveryActorRef.current = null;\n        setNewPassword('');\n        setConfirmNewPassword('');\n        setScreen('Inicio');"
  ],
  [
    "    if (!userId || recoveryActorRef.current || !isCurrentUser(userId)) {",
    "    if (!quarantineReady || recoveryQuarantine.isBlocked() || !userId || recoveryActorRef.current || !isCurrentUser(userId)) {"
  ],
  [
    "  }, [userId, sessionRevision]);",
    "  }, [userId, sessionRevision, quarantineReady, quarantineBlocked]);"
  ],
  [
    "    if (!isCurrentUser(id) || recoveryActorRef.current) return;",
    "    if (recoveryQuarantine.isBlocked() || !isCurrentUser(id) || recoveryActorRef.current) return;"
  ],
  [
    "  async function authenticate(action) {\n    const cleanEmail",
    "  async function authenticate(action) {\n    if (recoveryQuarantine.isBlocked()) return;\n    const cleanEmail"
  ],
  [
    "  async function saveNewPassword() {\n    if (newPassword.length",
    "  async function saveNewPassword() {\n    if (!recoveryQuarantine.isBlocked()) return;\n    const generation = recoveryQuarantine.currentRevision();\n    if (newPassword.length"
  ],
  [
    "      if (error) throw error;\n      recoveryActorRef.current = null;\n      invalidateFinancialSession();",
    "      if (error) throw error;\n      // A successful password change does not turn a recovery session into\n      // a normal financial session. Force a fresh password sign-in.\n      const { error: signOutError } = await supabase.auth.signOut();\n      if (signOutError) throw signOutError;\n      const restored = await supabase.auth.getSession();\n      if (restored.error || restored.data.session || authEventUserRef.current) {\n        throw new Error('Sign-out not confirmed');\n      }\n      await recoveryQuarantine.resolve(generation, 'signed-out-no-session');\n      recoveryActorRef.current = null;\n      setPassword('');\n      setQuarantineBlocked(false);\n      invalidateFinancialSession();"
  ],
  [
    "  async function logout() {",
    "  async function discardInterruptedRecovery() {\n    if (!recoveryQuarantine.isBlocked() || !beginAuthBusy()) return;\n    const generation = recoveryQuarantine.currentRevision();\n    try {\n      const before = await supabase.auth.getSession();\n      if (before.error) throw before.error;\n      if (before.data.session) {\n        const { error } = await supabase.auth.signOut();\n        if (error) throw error;\n      }\n      const after = await supabase.auth.getSession();\n      if (after.error || after.data.session || authEventUserRef.current) throw new Error('Session still present');\n      await recoveryQuarantine.resolve(generation, 'signed-out-no-session');\n      recoveryActorRef.current = null;\n      invalidateFinancialSession();\n      setNewPassword('');\n      setConfirmNewPassword('');\n      setPassword('');\n      setScreen('Inicio');\n      setQuarantineBlocked(false);\n    } catch {\n      message('Recuperación pendiente', 'No se pudo confirmar la salida segura. Reinténtalo sin borrar tus datos.');\n    } finally {\n      endAuthBusy();\n    }\n  }\n\n  async function logout() {"
  ],
  [
    "    const actorId = userId;\n    if (!isCurrentUser(actorId) || !beginAuthBusy()) return;\n    try {\n      const { error } = await supabase.auth.signOut();",
    "    if (recoveryQuarantine.isBlocked()) return discardInterruptedRecovery();\n    const actorId = userId;\n    if (!isCurrentUser(actorId) || !beginAuthBusy()) return;\n    try {\n      const { error } = await supabase.auth.signOut();"
  ],
  [
    "{authLoading || (session && (userId !== preparedUserId || sessionRevision !== preparedSessionRevision)) ? <ActivityIndicator color=\"#4a8dff\" size=\"large\" /> : !session ? (",
    "{authLoading || !quarantineReady || (session && (userId !== preparedUserId || sessionRevision !== preparedSessionRevision)) ? <ActivityIndicator color=\"#4a8dff\" size=\"large\" /> : quarantineBlocked && !(session && recoveryActorRef.current === userId && screen === 'CambiarContraseña') ? (\n          <View style={styles.card}>\n            <Text style={styles.heading}>Recuperación pendiente</Text>\n            <Text style={styles.muted}>Tus datos permanecen ocultos. Cierra la sesión de forma segura y solicita un nuevo enlace si lo necesitas.</Text>\n            <Btn title=\"Restablecer acceso seguro\" onPress={discardInterruptedRecovery} disabled={authBusy} />\n          </View>\n        ) : !session ? ("
  ],
  [
    "      message('Contraseña actualizada', 'La contraseña se actualizó. Tu sesión actual sigue activa.');",
    "      message('Contraseña actualizada', 'Inicia sesión nuevamente con tu contraseña nueva.');"
  ],
  [
    "      if (isCurrentUser(actorId) && recoveryActorRef.current === actorId && authEventUserRef.current === actorId) {\n        message('Contraseña', 'No se pudo actualizar la contraseña. Revisa los requisitos e inténtalo nuevamente.');\n      }",
    "      if (recoveryQuarantine.isBlocked()) {\n        recoveryActorRef.current = null;\n        setNewPassword('');\n        setConfirmNewPassword('');\n        setScreen('Inicio');\n        setQuarantineBlocked(true);\n        message('Recuperación pendiente', 'No se pudo confirmar todo el proceso. Restablece el acceso seguro antes de volver a iniciar sesión.');\n      }"
  ]
];
let source = raw.toString('utf8');
for (const [before, after] of changes) {
  if (source.split(before).length !== 2) throw Error('Unexpected source boundary');
  source = source.replace(before, after);
}
process.stdout.write(source);
