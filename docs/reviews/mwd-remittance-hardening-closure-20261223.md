# Moneda Mundial — puerta de cierre de remesas sintéticas
Fecha: 2026-12-23. Estado: pendiente de autorización y ejecución.
Revisión de código congelada para el ensayo: 595deffa05677cbc29cebcb8d090fa4f50ecf0e8.
Ejecutor: scripts/proposals/run-mwd-remittance-hardening-97.manual.cjs (blob 0f9862978e2ae17ac83278fbd50bfa3a573b49db).

## Alcance
Ocho suites: 6 eventos, 6 límites de conciliación, 9 módulos independientes, 24 ciclo, 12 conciliación completa, 16 conciliación dual, 12 pagos y 12 reembolsos. Total 97 casos inventariados: 21 nuevos y 76 regresiones existentes. No son resultados de ejecución. Consultas de runs para el SHA exacto, eventos push, pull_request y workflow_dispatch, no devuelven ejecuciones registradas.

## Puerta de aceptación
- No iniciar hasta autorización expresa del titular. Mantener congelado el SHA indicado, sin añadir cambios de código para aumentar el recuento.
- Usar una copia desechable del SHA, sin red, secretos, Supabase, datos personales ni acceso a dinero real; verificar aislamiento fuera del ejecutor. Node compatible. No instalar dependencias de la aplicación para estos scripts de Node.
- Ejecutar solamente el runner manual con su argumento de autorización. Conservar SHA, versión de Node, salidas completas por suite, códigos de salida y un manifiesto SHA-256 de evidencias. Revisar los 97 casos y las ocho terminaciones; un código de salida por sí solo no reemplaza el inventario.
- Si falla un caso, no fusionar: registrar la causa, corregir de forma acotada y solicitar autorización para repetir lo afectado. Si todo pasa, registrar alcance sintético únicamente; no afirmar validación de app, proveedor o dinero real.

## Android: bloqueo independiente
El diagnóstico anterior indica KVM inaccesible en el runner y aceleración por software no admitida. Referencia: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51403470822 .
En Ubuntu bajo control del titular, el siguiente paso es el diagnóstico de solo lectura scripts/proposals/reconcilelab-local-kvm-readonly.manual.sh, con autorización independiente, sin sudo, conexión de teléfono ni arranque de emulador. La compilación protegida y la instalación en emulador desechable requieren aprobación separada. La APK anterior no se conserva; la candidata offline anterior no integra las propuestas financieras.

No modificar main, Supabase, saldos o aplicación instalada. No desplegar ni publicar APK. Coin Wins y Moneda Mundial Digital se preservan como líneas separadas; prioridad remesas.
