# Expediente técnico de revisión — vencimiento de retiro DEMO

Fecha: 3 de diciembre de 2026. Estado: candidato aislado verificado, promoción hospedada bloqueada. Este expediente no contiene un instalador ni autoriza cambios en DEMO.

## Archivos fijados

| Archivo | Blob Git | Función |
| --- | --- | --- |
| [scripts/proposals/demo-pickup-expiry-clock-rehearsal.sql](../scripts/proposals/demo-pickup-expiry-clock-rehearsal.sql) | `302ba7005a7e8a63f6b3f42718886c3969e6494f` | Candidato de ensayo, no migración |
| [scripts/proposals/demo-pickup-expiry-rollback-rehearsal.sql](../scripts/proposals/demo-pickup-expiry-rollback-rehearsal.sql) | `cfef5203e910eb7ba30ee7d703ec3e94c92d1c3f` | Reversión de ensayo exclusivamente |
| [scripts/audit/demo-pickup-expiry-preflight.sql](../scripts/audit/demo-pickup-expiry-preflight.sql) | `d8700eec2018d59923794246bb5fa2c08f9a0d02` | Preflight de catálogo solo lectura |
| [tests/financial/pickup-expiry-fixture.sql](../tests/financial/pickup-expiry-fixture.sql) | `be375052b158617ab849c77a07f5e7ec8b579fc6` | Esquema sintético |
| [scripts/proposals/demo-reservation-session-guard.sql](../scripts/proposals/demo-reservation-session-guard.sql) | `ff07c195262d816e874252f0035acd131bda0f97` | Definición del guard para ensayo |

## Evidencia de ejecución

- [Vencimiento bajo bloqueo — CI 47231869824](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47231869824): trabajo `pickup-expiry-fixture` completado con éxito. Resultado de ejecución consultado antes de emitir este expediente.
- [Reversión y reaplicación — CI 47232376444](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47232376444): trabajo `rollback-fixture` completado con éxito. Resultado de ejecución consultado antes de emitir este expediente.
- [Autorización administrativa: 52 rechazos — CI 47233602871](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47233602871): trabajo `owner-session-fixture` completado con éxito. Resultado de ejecución consultado antes de emitir este expediente.

- [Preflight reforzado ejecutado en DEMO](DEMO-CANDIDATE-INTEGRATION-20261203.md): cuatro RPC originales y dos helpers privados coincidentes; cinco tablas presentes; acceso directo denegado. No constituye una validación funcional hospedada.

## Decisión de promoción

Conservar los archivos de ensayo sin modificar sus guardas. No ejecutar el candidato ni la reversión sobre datos de clientes. El cambio se limita a once sustituciones temporales en cuatro funciones administrativas. No sustituye las RPC de retiro de usuario ni soluciona la conciliación comercial.

Condiciones acumulativas de revisión futura:

1. Recuperación integral privada comprobada, con punto de recuperación vigente, alcance, acceso y destino compatibles documentados.
2. Identificación de entorno objetivo y autorización expresa del titular; no usar marcadores de fixture en DEMO.
3. Preflight de huellas actualizado al momento de instalación, incluyendo ambas dependencias de autorización y comprobación de permisos; cualquier divergencia detiene el cambio.
4. Preparar una migración específica para el entorno autorizado, conservar definiciones y permisos actuales, y revisar reversión segura en una restauración aislada. No instalar el SQL de ensayo directamente. No restaurar deliberadamente el comportamiento vulnerable como operación rutinaria.
5. Validar autenticación real y permisos por HTTPS en el destino autorizado; los JWT sintéticos no comprueban revocación real ni firma. Verificar las cuatro rutas afectadas, sin repetir operaciones ajenas al cambio.
6. Aprobar el cambio hospedado por separado. Si falla una condición, conservar la versión activa y documentar la discrepancia sin pérdida de datos.

La instalación permanece BLOQUEADA. No se modificaron APK, saldos, configuración, roles ni registros. Consultar [puertas generales](DEMO-RELEASE-GATES.md) y [procedimiento de recuperación](DEMO-RECOVERY-RUNBOOK-20261202.md).
