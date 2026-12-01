# DEMO: consistencia concurrente de socios y agentes

Candidato SQL aislado: [demo-partner-concurrency-rehearsal.sql](../scripts/proposals/demo-partner-concurrency-rehearsal.sql), commit 5721b4288282dc17eeac5ecd03795dc76ff55d87. Verificado por lectura del archivo guardado; no ejecutado. Tres cambios limitados: bloqueo exclusivo de socio antes de alta/cambio de agente; bloqueo compartido de socio y sucursal después de orden/asignación; rechazo explícito de estado nulo. La restricción NOT NULL del estado del socio ya impide persistir NULL: el tercer cambio mejora el error, no corrige corrupción confirmada. El estado archivado ya excluye acceso efectivo en la lectura de agentes. Ninguna asignación representa aprobación o pago real.

## Validación diferencial pendiente (solo fixture desechable)

- Archivo concurrente: conexión A cambia socio documentado a archivado sin confirmar, conexión B solicita agente nuevo. Original puede observar versión anterior; candidato debe esperar y rechazar después de confirmar A. Comprobar ausencia de asignación y auditoría nueva. Si original espera por FK, observar resultado real en vez de asumir reproducción.
- Dos altas concurrentes de agente nuevo para mismo socio/usuario: original puede producir conflicto de unicidad; candidato serializa, mantiene una fila y dos eventos coherentes si ambas solicitudes son válidas. Verificar que suspensión posterior niega acceso. No cambiar reglas de renovación ni deduplicar auditoría por inferencia.
- Diseño de retiro: conexión A archiva socio o modifica moneda de sucursal mientras B asigna remesa en revisión. Observar espera del candidato y exigir rechazo si archivado, o moneda coherente con la versión confirmada si sigue válido. Verificar un solo vínculo y evento; conservar reintento histórico aun si el socio cambió después. No se promete que un socio permanezca documentado para siempre tras una asignación válida.
- Estado nulo: comprobar rechazo 22023, estado sin cambios; original ya protegido por NOT NULL. Probar transición válida y no permitida.
- Verificar orden de bloqueos con edición de sucursal, archivo, creación de agente y asociación de orden; investigar cualquier deadlock antes de promover. El fixture mínimo debe representar FK, unicidad, auditoría y guard de rol. Repetir solo diferencial necesario; no usar base alojada ni datos personales.

No se instalaron cambios ni se alteró APK o main. Pendiente ejecución y evidencia, después revisión de promoción con respaldo y autorización.
