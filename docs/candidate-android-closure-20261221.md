# Candidata Android independiente — cierre técnico 21 diciembre 2026

## Identidad y alcance
- Revisión de aplicación y 60 casos JavaScript: 54e8bfe4953022024da5f2345dfd8714b3200aa4.
- Paquete Android esperado: com.monedamundial.app.reconcilelab.
- Expo 54.0.38, React 19.1.0, React Native 0.81.5 según package-lock.json.
- Lock Git blob: 1d56d406edaeeceb1d948d3977ced2103f5eb45d.
- La conexión DEMO y el historial RPC permanecen desactivados; supabase es null.
- El flujo demo-candidate-apk-manual.yml existente exige otra rama y otro paquete. No usarlo ni relajar sus controles para esta candidata.

## Orden de aceptación (pendiente de autorización)
1. Ejecutar run-candidate-60-isolated-manual.sh con imagen Node 22 local confiable fijada por ID, autorización específica y árbol limpio. Exigir 60/60 sin omisiones.
2. Ejecutar run-candidate-reconciliation-local.manual.sh con imagen PostgreSQL 17 local confiable fijada por ID y autorización independiente. Exigir conciliación, replay y rechazo de duplicados en datos sintéticos.
3. En checkout desechable del commit aprobado, comprobar lock, instalación reproducible, auditoría actual de dependencias y compatibilidad Expo; no alterar el lock para ocultar errores. No usar credenciales del proyecto, EAS ni servicios financieros.
4. Preparar un flujo Android específico, manual y separado, con revisión exacta, verificación de manifiesto, permisos, firma de laboratorio, paquete y hash. No distribuir un APK hasta que se valide en emulador.
5. Validar arranque sin red y sin sesión, cierre seguro de funciones financieras, y ausencia de fallos; registrar revisión, hash APK, firma y resultados. La instalación física Samsung requiere intervención posterior.

## Límites
El resultado histórico de 56 pruebas corresponde a una revisión anterior; no acredita los cambios nuevos. El lock inventariado no acredita ausencia de vulnerabilidades. El ensayo SQL no prueba RPC, RLS funcional, concurrencia ni servidor conectado. La APK anterior no acredita esta candidata. No fusionar main ni modificar Supabase, saldos o aplicación instalada. No habilitar red o pagos reales con esta evidencia.
