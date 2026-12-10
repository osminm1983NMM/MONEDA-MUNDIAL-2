# Revisión de entradas administrativas y vistas privadas — 2026-12-10

Alcance: catálogo de la base DEMO alojada, consultas SELECT solamente. Sin consultar filas de cuentas ni ejecutar RPC de negocio.

## Control administrativo
- Inspección de la apertura de las 35 funciones públicas identificadas previamente como delegadas: todas llaman a uno de los dos assert_owner privados como primera sentencia ejecutable del bloque BEGIN, mediante PERFORM o asignación del actor. Las declaraciones previas visibles solo inicializan variables/parámetros; no se observaron consultas de negocio previas a la llamada.
- Ambos assert_owner exigen auth.uid(), sesión viva y registro de rol owner en public.mwd_admin_roles; error 42501 si no se satisface. Ninguno tiene EXECUTE ni USAGE de esquema para anon/authenticated.
- El helper has_live_reservation_session_v1 verifica rol JWT authenticated, is_anonymous=false, formato UUID de session_id, pertenencia de la sesión al usuario, not_after, cuenta no anónima, no eliminada y no suspendida. No tiene EXECUTE para los clientes actualmente. No confundir sesión existente con garantía de recuperación de contraseña o nivel MFA.
- Esta revisión de entrada no sustituye análisis completo de autorización por objeto, comportamiento concurrente, parámetros, ni pruebas de identidad real. No se afirma que las 35 funciones sean integralmente seguras.

## Vistas
- Nueve vistas de esquemas mwd_* detectadas, ocho en mwd_finance_private y una en mwd_pickup_private. Todas tienen security_invoker=true; anon/authenticated carecen de SELECT y USAGE del esquema. Ninguna vista pública detectada en este inventario.
- Las rutas privilegiadas que consultan las vistas todavía dependen de sus propios controles; security_invoker no impide el acceso del propietario dentro de una rutina SECURITY DEFINER.

## Decisión de integración
Mantener contratos administrativos existentes y no revocar EXECUTE masivamente. Mantener propuestas de sesión y catálogo sin despliegue hasta verificar respaldo recuperable y autorización específica. No repetir ensayos anteriores. No se cambió la base ni la APK.
