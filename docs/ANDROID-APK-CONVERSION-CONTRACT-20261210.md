# Cierre paralelo: integridad APK y contrato de conversión DEMO — 10 diciembre 2026

Complementa ANDROID-INTEGRATED-PHYSICAL-ACCEPTANCE-20261210.md. No es autorización de migración ni de publicación.

## Android: comprobación independiente de bytes
Se descargó el artefacto 16466765586 de [CI 48667815195](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48667815195/artifacts/16466765586). ZIP 25398511 bytes, SHA-256 d444e977afaecce3e41a90921208643567a8acf2719652de8965880f25c5d5c3 igual a GitHub. CRC de los miembros correcto. APK 58284472 bytes, SHA-256 b071926a00086b6f28687ffab1185aebd876c46df4df243b7963b7024c1c09cb igual al manifiesto SHA256SUMS. revision.txt y emulator-validation.txt coinciden con b39639f5c8ed9b7c6e3b9dcb47bf0c55599208a1, build 48666358075, artifact 16466410149, emulador API 35, smoke passed. No se recalculó la firma independientemente ni se inspeccionaron los bytes instalados en Samsung.

El bundle Hermes contiene selectionRequired, los textos de selección válida y de servicio no conectado. Las huellas de host/panel y hosted entry corresponden a la candidata. La fuente del host publica selectionRequired=true cuando hay sesión y falta selección; el panel distingue esta condición. La regresión existente en tests/financial/hosted-shared-session.test.cjs ya cubre selección ausente/inválida, selección válida y cierre. No duplicar prueba. La captura física con mensaje de servicio no conectado antes de seleccionar y la posterior consulta exitosa no permiten establecer la causa del mensaje; la presencia de cadenas en el binario no prueba el estado efectivo del componente. Mantener hallazgo de UX abierto, no diagnosticar caída de servicio. No cambiar el APK por inferencia.

## DEMO: compatibilidad de contrato alojado
Consulta del catálogo en el proyecto DEMO, BEGIN READ ONLY / COMMIT. Solo definiciones de funciones y metadatos, ninguna fila de cliente, sin invocar RPC. Comparación de cuerpos con scripts/proposals/demo-joint-session-ddl.sql (blob 2496305a2b1ac6d66c214b586da9d43e446d0f58):
| Función | MD5 actual | Conclusión |
| --- | --- | --- |
| mwd_conversion_reconcile_demo(uuid) | c5706832f1605337734349f5b109938f | Igual a candidata de sesión tras normalizar exclusivamente mayúsculas del guard IF y terminador exterior |
| mwd_conversion_wallet_demo() | 677459817bb8ba5386532be9a9c25878 | Igual a candidata de sesión con la misma normalización |
| mwd_conversion_confirm_demo(uuid) | e366f92dbf9487037fb40dba122f44ec | Coincide con definición original de preflight de vencimiento final, no con corrección propuesta |

Los dos primeros endpoints existen, retorno jsonb, SECURITY DEFINER, volátiles, anon sin EXECUTE y authenticated con EXECUTE. Ambas definiciones exigen sesión vigente; titularidad en las consultas. La billetera puede inicializar saldos DEMO, por lo que no se invocó como consulta de solo lectura. El reconciliador devuelve todos los campos requeridos por App.js (modo sandbox_only, realPaymentsEnabled=false, estado, identidad de cotización, activos, tres importes micro e identidad de conversión). El cliente conserva referencia ante resultados inconsistentes. Esto resuelve la incertidumbre de existencia y compatibilidad estática básica, no prueba una conversión efectiva, funcionamiento de la RPC bajo sesión real ni carreras.

Hallazgo: confirmación aún tiene comprobación de expires_at antes de bloqueos de liquidez/saldo. Coincide con el original cuya aceptación tardía se reprodujo anteriormente en fixture aislado; la corrección ya ensayada se documenta en DEMO-CANDIDATE-INTEGRATION-20261203.md (CI 47244919128 y reversión 47247388722). No reaplicar la propuesta de sesión conjunta sobre las dos funciones ya equivalentes; no ejecutar el preflight histórico como si el estado original siguiera vigente. Preparar promoción diferencial del vencimiento exclusivamente tras respaldo completo vigente, restauración independiente, preflight de dependencias y autorización explícita. No declarar conversión DEMO integral aprobada mientras falte dicha condición.

## Alcance
Verificación de integridad de archivo, lectura de código y catálogo. Sin recompilar, ejecutar nuevas pruebas funcionales, mover fondos, modificar base de datos, permisos, main o APK. El registro del 10/12 conserva aprobaciones físicas limitadas a los escenarios observados. Dinero real y publicación siguen bloqueados.
