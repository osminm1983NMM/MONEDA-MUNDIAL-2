# Revisión de dependencias y puerta de respaldo DEMO — 2026-12-10

Consultas de catálogo de solo lectura sobre el proyecto DEMO previamente identificado. Sin registros de clientes, sin DDL, sin RPC de negocio, sin transferencias.

## Cinco tablas privadas de catálogo
Objetivos: mwd_core.countries, country_currencies, currencies, payment_corridors y mwd_planning.requirements.
- Roles no superusuario ni BYPASSRLS con USAGE y privilegio de tabla SELECT/INSERT/UPDATE/DELETE: únicamente roles predefinidos pg_read_all_data y pg_write_all_data en las cinco tablas (excluidos postgres, anon y authenticated de esta consulta complementaria).
- Miembros transitivos detectados de esos roles: postgres, supabase_admin, supabase_etl_admin, supabase_read_only_user. Todos tienen BYPASSRLS actualmente. No se detectaron otros miembros. Esto no autoriza cambiar permisos de roles gestionados.
- pg_depend, dependencias no automáticas/internas: 13 registros distintos, exclusivamente restricciones CHECK y claves foráneas entre tablas del catálogo; sin vistas u otros objetos en ese resultado.
- Búsqueda textual de nombres cualificados de los cinco objetivos en funciones de public y esquemas mwd_*: ninguna coincidencia. No prueba ausencia de SQL dinámico, referencias no cualificadas, funciones en otros esquemas o consumidores externos.
- Edge Functions: ninguna según listado del proyecto. Extensiones pg_cron, pg_net, postgres_fdw y dblink: ninguna instalada según pg_extension. No excluye otros mecanismos o integraciones externas.
- Mantener ENABLE RLS sin FORCE y sin nuevas políticas de acceso para los clientes como propuesta ensayada, no como cambio aplicado.

## Puerta de respaldo
El conector disponible no ofrece enumeración de backups, descarga de copias ni comprobación de restauración. Por ello no se certifica la existencia, integridad, fecha o cobertura de una copia alojada. La prueba anterior de rollback en fixture no acredita un respaldo recuperable de DEMO.
Antes de una migración: confirmar copia reciente y método de restauración disponible en el panel de Supabase; verificar recuperación en instancia aislada autorizada (nunca sobre DEMO activa), cobertura de esquemas, permisos y objetos Auth pertinentes, y concordancia de controles de integridad. No publicar copia, secretos ni datos de cuentas en GitHub. Si no existe evidencia verificable, STOP. Revalidar deriva justo antes de aplicar y obtener autorización específica.
Panel de respaldos: https://supabase.com/dashboard/project/egrsdrlpavrtbgxoyxvg/database/backups

No se repitieron ensayos aprobados. No se implementó ninguna modificación alojada. Esta revisión acotada complementa DEMO-HOSTED-SCHEMA-PREFLIGHT-20261210.md.
