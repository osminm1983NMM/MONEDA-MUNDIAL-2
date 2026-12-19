# Conversión DEMO: límite entre evidencia histórica y candidata conectada

Revisión estática: 18 diciembre 2026. No se ejecutan consultas contra Supabase.

## Diferencia que impide cerrar el bloque
La reconstrucción histórica ac85c41a52f536af2fb80ac6879f2f0864cb2fcb contiene mwd_conversion_reconcile_demo(uuid), migración archivada anterior al 26 de noviembre. Usa auth.uid(), propiedad y bloqueo de la cotización. En estado ejecutado comprueba existencia de la conversión, pero devuelve importes de la cotización sin verificar igualdad de los seis campos de la fila ejecutada. No reproduce la verificación de sesión viva descrita en la revisión de catálogo del 9 de diciembre.

La ejecución histórica 50424114094 aprobó sus propios gates y demostró la corrección candidata de vencimiento bajo contención, no la conciliación de la función activa. El archivo scripts/proposals/demo-conversion-reconcile-integrity-review.sql exige otra huella de función (c5706832f1605337734349f5b109938f) y otra base desechable. No quitar esa exigencia ni aplicar esa revisión al replay antiguo para forzar un PASS.

## Secuencia de aceptación
1. Mantener CONVERSION_RECOVERY_VERIFIED=false. No confirmar conversiones desde la candidata ni borrar referencias pendientes por el reloj local.
2. Obtener definición y metadatos exactos del contrato objetivo por lectura autorizada, sin datos de clientes. Reconstruirlos en PostgreSQL 17 desechable, con mecanismo de sesión sintético explícito; no asumir que la sesión viva del proveedor queda certificada por auth.uid() simulado.
3. Probar en ambas direcciones COIN/STABLE: cotizada, ejecutada, repetida, vencida bajo bloqueo, y las seis divergencias de campos; verificar que la respuesta ejecutada coincide con la fila y con los cuatro asientos contables, y que ninguna consulta altera saldos ni diario. En los casos negativos, conservar la referencia local.
4. Probar propietario ajeno, sesión revocada, fallo de transporte y repetición de consentimiento; comprobar DDL y privilegios tras rollback.
5. Validar conjuntamente la corrección de expiración y conciliación en un único objetivo LAB HTTPS autorizado. El cambio de configuración que desbloquea la función requiere aprobación separada y evidencia del objetivo, no solo de la reconstrucción.

La APK sin red no requiere habilitar conversiones. La aceptación de instalación/arranque es independiente de este bloque financiero. No se modifican la aplicación instalada, los saldos ni el servidor activo.
