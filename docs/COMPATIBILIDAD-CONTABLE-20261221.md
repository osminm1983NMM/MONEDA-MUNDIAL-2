# Compatibilidad contable y orden de restauración — 21 diciembre 2026

Estado: revisión estática y preparación; ningún SQL ejecutado.
Candidata móvil: App.js blob 05951300a201ef8b7dc834dd3c54280075f7f094.
Fuente histórica de reservas revisada: ac85c41a52f536af2fb80ac6879f2f0864cb2fcb.

## Insumos revisados (archivo / blob)
- scripts/proposals/demo-mwd-reservation-core.sql / db6c953fc7778074227892cb2bb7088620a075c7
- scripts/proposals/demo-mwd-reservation-debits.sql / 8313a10262fb62fc97a933b4aae2bee4577cb541
- scripts/proposals/demo-mwd-reservation-api.sql / 4461db95f2129bbc3fd8921f0f22e407c36b8bdf
- scripts/proposals/demo-mwd-reservation-create.sql / 3a06b14d36556f9aa955d4fff3acaaaff3f5ad89
- scripts/audit/demo-reservation-idempotency-readiness.sql / a0dfb5b3a5a58ebbc900ebfe20931d62a2a5f06e
- scripts/tests/demo-reservation-install-base.sql / 8468ca732cd7082d5299694921f1d050f67365ff

## Hallazgos y restricciones
1. El core histórico añade reserved_cents con valor inicial cero y restricción 0 <= reserved <= balance, más diario privado de reservas. No usar ese valor inicial como sustituto de reservas desconocidas en una restauración con actividad previa.
2. Las propuestas de débito comprueban disponible y serializan por billetera. Sus cuerpos históricos requieren revisión diferencial: no sobrescribir controles de sesión, contabilidad ni conciliación de versiones posteriores.
3. La API de reservas MWD v1 crea/libera retenciones ficticias; no equivale a mwd_pickup_create_demo y no implementa pago ni retiro de efectivo. No vincular ambos ni sumar sus importes sin un contrato explícito de moneda, titularidad y liquidación.
4. El fixture mínimo de instalación histórico no contiene todas las tablas, columnas y RPC de la candidata; no usarlo como prueba de compatibilidad integral.
5. El preflight de catálogo de la candidata verifica 16 RPC y 12 columnas, pero no demuestra la semántica de los débitos ni los permisos efectivos fila por fila.
6. No se verificó la tarifa de remesas ni el cálculo de comisiones en un servidor objetivo. No inferirlos de esta revisión de reservas.

## Orden propuesto bajo autorización separada
- Restaurar una revisión histórica exacta en PostgreSQL 17 desechable sin red ni credenciales alojadas; comprobar hashes, nombre de base y marcador, identidades sintéticas exclusivamente.
- Inventariar definiciones completas y privilegios. Revisar las diferencias de reservas/debitos con las funciones de sesión y libro mayor, sin aplicar de forma ciega los archivos históricos; detenerse ante deriva.
- Preparar un esquema sintético compatible, con dos cuentas, operaciones ficticias, retenciones activas y liberadas. Confirmar que el diario cubre la reserva inicial y que cada débito comparte las garantías de la revisión integrada.
- Ejecutar preflight de catálogos y candidate-reservation-reconciliation.manual.sql. NO_EVIDENCE y REVIEW_REQUIRED son bloqueos.
- Reutilizar los ensayos históricos pertinentes de concurrencia, idempotencia, expiración, aislamiento A/B, permisos y rollback; añadir solo los escenarios de integración no cubiertos (reserva frente a débito, comisiones y estado de órdenes según contratos).
- No habilitar la red ni crear APK de cierre conectada hasta verificar resultados. Mantener separados el binario offline 18/12 y la nueva candidata.

El nuevo gate de conciliación es de solo lectura, incluye nueve controles agregados y no ejecuta RPC. No reemplaza la validación funcional. Las ocho pruebas manuales de sincronización continúan preparadas y no ejecutadas.
