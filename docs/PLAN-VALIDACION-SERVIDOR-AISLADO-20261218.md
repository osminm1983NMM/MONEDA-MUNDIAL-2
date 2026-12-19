# Bloque de validación integral del servidor DEMO — 18 diciembre 2026

## Fuente congelada
Revisión histórica ac85c41a52f536af2fb80ac6879f2f0864cb2fcb (validation/demo-release-20261216). No fusionar esta rama con la candidata móvil. Preparar ejecución en rama independiente nacida de ese commit; no usar main ni secretos del repositorio.

Archivos de reconstrucción y ejecutores localizados en la revisión, con hashes Git de blob:
```text
d1571eec2829af8e4f7873e4f6909ad258aafb0f database/replay/migration-history-20261126.txt
4293db9a6791a875b1fa71e9127b29c359b893cb database/replay/catalog-missing-objects-20261126.json
10264a0d98ac2312fbcd4c9256fd917324b295e0 database/replay/current-rpc-overrides-20261126.json
128dcc3d5036f4536c55ace9754b58b5e0258183 scripts/build-isolated-demo-sql.cjs
1ad4f3986e77fdf3cbc0e36bcb5ea1b576c11056 scripts/run-demo-sql-gates.cjs
3fa0b5a19292af9e5289835a30f9a4dbd27622a6 scripts/test-demo-concurrency-local.cjs
c2528c11635c839ca3863d1af5592138e3df7fe3 scripts/merchant-concurrency-local.cjs
e38cbbc8a5b48b269a4b4b5a981b14909297f7cc tests/sql/prepare-disposable-concurrency-fixtures.sql
```

## Ejecución bajo autorización explícita
1. PostgreSQL 17 desechable en contenedor privado, acceso restringido al loopback del runner 127.0.0.1:54322 (los ejecutores históricos esperan TCP local). Base mwd_demo_isolated, marcador MWD_DISPOSABLE_CONCURRENCY_TEST_ONLY, contraseña desechable. Sin URL de Supabase, credenciales reales, túneles ni datos personales. El runner y el contenedor no deben acceder al servicio activo. Confirmar imagen, puerto, versión y revisión; verificar hashes e inventario completo antes de ejecutar.
2. Generar replay SQL con Node 22; aplicar exclusivamente al contenedor vacío marcado. Confirmar dos identidades ficticias y rutas sin pagos reales mediante el guard histórico.
3. Ejecutar los tres gates funcionales de transferencia, conversión y aportación/retiro; luego gate de comercio.
4. Ejecutar cuatro escenarios concurrentes del script test-demo-concurrency-local.cjs y el escenario de comercio del script merchant-concurrency-local.cjs.
5. Ejecutar los controles posteriores del workflow histórico demo-postgres-isolated.yml (contabilidad, cobertura inversa, identidad de asientos, seguridad, permisos, aislamiento, remesas simuladas, autorización y recuperación, auditoría V2 y privilegios RPC). Verificar su inventario antes de activar el workflow. Contar únicamente escenarios realmente observados, no sumar repeticiones.
6. Registrar errores y limpieza del contenedor. Si una precondición falla, detener y revisar; no relajar el guard. Comparar con la candidata móvil y la propuesta de conciliación de conversión por separado: el replay es una captura histórica y no acredita el esquema activo.

## Estado
33 escenarios previamente aprobados (27 locales + 6 informe sintético), con evidencia separada. Este bloque no ejecutado en esta intervención. No se modificaron Supabase, saldos, main ni app instalada. No habilitar conversión ni recuperación de contraseña a partir de esta preparación.
