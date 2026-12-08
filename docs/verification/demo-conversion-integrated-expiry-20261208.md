# Cierre diferencial de conversiones — borrador 2026-12-08

Base: c640663e6df7649dc8bd5b230e16719487f915d7. No ejecutar ni desplegar sin autorización expresa.

- La APK validada anterior no contiene los refuerzos de esta rama.
- El ensayo histórico de vencimiento ya cubre bloqueos, reversión y aprovisionamiento; no repetirlo por rutina. El nuevo ejecutor `tests/financial/conversion-integrated-expiry-postgres.py` extrae únicamente el cuerpo de confirmación integrado y usa PostgreSQL 17 desechable. Requiere GITHUB_ACTIONS=true, FIXTURE_CONTAINER (ID de contenedor desechable) y MWD_CONVERSION_TEST_AUTHORIZATION=CONVERSION_SYNTHETIC_ONLY. Base dedicada: mwd_conversion_integrated_expiry_fixture. Nunca marcar una base privada o compartida como fixture.
- Cobertura nueva preparada: espera real sobre pool y billetera con vencimiento, conservación de las cinco tablas, operación válida, aislamiento de titular, replay posterior al vencimiento, sesión revocada antes de llamada. No se ejecutó.
- Límite importante: el helper existente es STABLE y usa statement_timestamp() para not_after y banned_until; repetir su llamada dentro de la misma sentencia no garantiza observar una revocación concurrente ni el paso del tiempo. No certificar este requisito hasta revisar contrato de autorización, snapshots, hora real y bloqueo/serialización de revocación. No cambiar globalmente la volatilidad sin revisar consumidores. El trigger de expiración al insertar sigue siendo una protección independiente ante una espera posterior en la fila de política.
- El workflow de APK existente está deliberadamente restringido a otra rama y otro hash App.js. No relajar controles ni disparar una compilación en este borrador. Tras revisión/autorización, preparar un workflow manual dedicado con lista exacta de archivos, hash de fuente y registro en main solo si es imprescindible; mantener artefacto anterior.
- El ensayo no sustituye recuperación privada ni aceptación física. Ningún cambio en saldos, roles, Auth alojado, precio real ni módulos comerciales.

Estado: código y ensayos preparados; ejecución pendiente de autorización.

## Refuerzo posterior de sesión

Helper privado VOLATILE, SECURITY INVOKER, sin EXECUTE para clientes, restringido a READ COMMITTED/READ UNCOMMITTED. Se invoca desde la RPC privilegiada tras bloqueo de cotización y antes del débito. Usa clock_timestamp() y mantiene el helper original. Referencia: https://www.postgresql.org/docs/17/xfunc-volatility.html. Dos escenarios de espera observada preparados: vencimiento de sesión y revocación confirmada antes del último chequeo, sin cambios financieros. No ejecutados. No garantiza revocación atómica posterior al chequeo ni comportamiento real de PostgREST/Auth. No instalar; revisar privilegios del propietario, aislamiento y alcance de despliegue.
