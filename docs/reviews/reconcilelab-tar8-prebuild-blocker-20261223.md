# ReconcileLAB — bloqueo de compatibilidad tar 8 / Expo prebuild (2026-12-23)

## Evidencia
- Ejecución protegida: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51369088369
- Revisión: f11b746f67d5b3b33273df59f6752bf381b10ab6.
- Autorización, verificación de tres ZIP, Node 22.24.0, Java 17 y npm ci (724 paquetes): satisfactorios.
- npm audit --package-lock-only --omit=dev --audit-level=low: exit 0, total 0. Advertencias de obsolescencia persisten.
- Expo install --check y export Android: satisfactorios (585 módulos).
- Expo prebuild: TypeError: extract needs input or file, en extractNpmTarballAsync de @expo/cli, utils/npm.js:187. No se alcanzó Gradle. No APK ni artefacto de compilación.

## Causa técnicamente sustentada
El lock fija Expo 54.0.38 y @expo/cli 54.0.28, cuyo rango declarado de tar es ^7.5.2. El override global fija tar 8.0.2. La API de tar 8 exige input o file, y reemplaza el patrón stream.pipe(tar.x({cwd})) de v7. El error coincide con la incompatibilidad. Referencia oficial: https://github.com/isaacs/node-tar/blob/main/README.md (Migration from version 7). Aún no se ha reproducido la llamada exacta con un fixture ni validado una corrección.

## Propuesta de intervención aislada (no ejecutada)
1. Obtener el contenido exacto del paquete CLI 54.0.28 mediante el lock y verificar integridad; localizar todos los usos de tar, no únicamente la línea 187.
2. Mantener las protecciones de seguridad de tar 8; comparar actualización compatible de CLI frente a adaptación mínima de su API de extracción. No bajar a tar 7 sin auditoría ni desactivar los controles.
3. En copia desechable sin credenciales, reproducir la extracción con archivo sintético y probar API v8 con input/file según corresponda, preservando opciones y restricciones de extracción. Rechazar rutas fuera del destino y errores.
4. Validar instalación, auditoría estricta, Expo export y prebuild; detener antes de Gradle. Revisar cambios en el lock y cualquier adaptación de código. Registrar hashes y resultados; no aceptar una solución que reinstale dependencias vulnerables.
5. Si se modifica el candidato o el ejecutor protegido, actualizar referencias y evidencias de revisión antes de repetir la compilación. No reutilizar evidencias de otra revisión como certificación.

Se requiere autorización específica de esta corrección y validación. No publicar APK, no modificar main, Supabase, saldos o aplicación instalada. La revisión documental no dispara pruebas o compilaciones.
