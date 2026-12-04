# DEMO — revisión de Vault y permisos, 3 de diciembre de 2026

Consultas de solo lectura sobre el proyecto DEMO identificado por la configuración de la aplicación. Sin cambios en el servidor ni en el APK.

## Resultados agregados
- Vault 0.3.1: cero registros de secretos en la consulta. No se consultaron valores ni claves.
- Cero coincidencias textuales de Vault en cuerpos de funciones propias; cero dependencias directas registradas entre tablas/funciones propias y objetos miembros de la extensión. No demuestra ausencia de dependencias transitivas o dinámicas.
- 42 tablas propias; 37 con RLS. Las cinco restantes son catálogos internos o planificación, sin permisos directos de lectura/escritura para anon/authenticated según las consultas realizadas.
- Cero tablas con permisos de modificación para anon y cero funciones SECURITY DEFINER ejecutables por anon en el alcance revisado.
- Dos tablas comerciales tienen permiso INSERT para authenticated, RLS habilitado y condiciones de inserción vinculadas al usuario; las condiciones de solicitudes requieren estado pendiente. Esto es revisión estática, no aceptación funcional de sesión revocada ni verificación exhaustiva de permisos de columna.

## Decisión de cierre
La recuperación parcial del 3 de diciembre conserva datos de las 42 tablas con coincidencia SHA-256. El recuento actual de Vault reduce el riesgo de pérdida de secretos almacenados allí, pero no certifica la recuperación del catálogo de extensión, claves de otros servicios, permisos originales, autenticación ni almacenamiento. No sustituir Vault con una implementación ficticia; no modificar permisos hospedados hasta completar la puerta de recuperación. Conservar las pruebas aprobadas y no repetirlas sin cambio de alcance.

El siguiente trabajo técnico debe centrarse en recuperar un entorno compatible y comparar estructura, permisos efectivos y configuración de autenticación. Mantener dinero real deshabilitado.
