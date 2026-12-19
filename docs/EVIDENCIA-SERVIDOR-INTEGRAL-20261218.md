# Evidencia de validación integral del servidor — 18 diciembre 2026 (ET)

- Ejecución: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/50424114094
- Job: 155581333303, completed / success; todos los pasos completados exitosamente.
- Revisión histórica reconstruida: ac85c41a52f536af2fb80ac6879f2f0864cb2fcb.
- Revisión ejecutada: 8481c2ed0b65fa0f236789aedbcf48ce03ddf36d.
- Contenedor PostgreSQL 17 sin red (network=none), acceso por socket Unix, dos identidades sintéticas, guard de base desechable y 8 hashes de insumos verificados. Limpieza: Fixture cleanup exit=0.

## Resultados observados
- Tres gates funcionales (transferencia, conversión, aportación/retiro), y un gate de comercio.
- Cuatro escenarios concurrentes (transferencia, aportación, conversión y retiro) y un escenario concurrente de comercio.
- Dos escenarios de vencimiento bajo bloqueo real: diagnóstico de versión histórica que aceptó fuera de plazo y se revirtió; corrección candidata que rechazó sin cambios de balance o diario. El diagnóstico exitoso no significa que el comportamiento histórico sea aceptable.
- Catorce gates de contabilidad, identidad/cobertura de asientos, conversiones, seguridad, permisos, aislamiento auth/wallet, remesas, rutas simuladas, autorización y recuperación.
- Tres repeticiones de gates contables después del pago de comercio (no contar como casos distintos).
- Auditoría privada V2 con control negativo e inventario de privilegios: 56 RPC públicas privilegiadas para authenticated, de las cuales 38 son de owner según el inventario del gate.

## Límites de evidencia y condiciones de cierre
Se aprobaron los controles ejecutados sobre el esquema histórico reconstruido, no sobre la base activa ni sobre una instalación móvil. Se detectó el defecto histórico de expiración y la corrección se probó dentro de una transacción aislada; no se desplegó. No activar CONVERSION_RECOVERY_VERIFIED ni recuperación de contraseña sin evidencia específica y aprobación. Los 33 casos anteriores (27 locales + 6 informe contable sintético) conservan sus alcances; no convertir una suma de suites parcialmente solapadas en un porcentaje de finalización del proyecto.

No se modificaron Supabase, saldos reales/activos, main ni la aplicación instalada. Siguiente bloque: revisar contrato/paridad de la candidata móvil y preparar compilación Android independiente con evidencia de revisión, firma e integridad, sin instalar ni publicar. La aceptación física y la validación del servidor objetivo siguen pendientes.
