# Preflight de deriva del esquema alojado DEMO — 2026-12-10

Solo SELECT de metadatos y asesores, sin consultar registros de clientes, ejecutar RPC financieros ni aplicar DDL. Proyecto DEMO identificado por las seis tablas públicas mwd_; el Laboratorio Financiero separado no presenta tablas base públicas. No se inspeccionaron sus datos.

## Comparación de tres propuestas ensayadas
| Control | Esperado y observado | Resultado |
|---|---|---|
| 10 políticas públicas | a991f903728535dcc2749fc1abcaf7d8 | Coincide |
| has_live_reservation_session_v1() | 444c0074c04712edb97ae03cefafeb02 | Coincide |
| mwd_history_demo() | ffebc25f4a31ce7153b84a8bbbf14796 | Coincide |
| mwd_quote_international_demo(text,bigint,text) | 10ca7a495ebbb3fe54c44f1c9b7f0b88 | Coincide |
| mwd_world_countries_demo() | 9bd1d9b0b5ff5a3ba094346dc1d26049 | Coincide |
| Helper privado: USAGE y EXECUTE anon/authenticated | cuatro false | Coincide |
| Cinco tablas mwd_core/mwd_planning | propietario postgres, sin RLS ni FORCE, sin políticas ni privilegios de columnas/tabla o USAGE para roles cliente | Coincide |

Las seis tablas públicas tienen RLS y ninguna permite SELECT a anon. Las dos con INSERT authenticated son merchants y payment_requests; las seis niegan UPDATE/DELETE a authenticated según has_table_privilege. No se afirma que las políticas o funciones sean correctas solo por existir. En 36 tablas de ocho esquemas mwd_* no se detectaron permisos de tabla SELECT/INSERT/UPDATE/DELETE para anon/authenticated; esta consulta no agota privilegios por columna ni acceso indirecto. 31/36 tienen RLS. Las cinco restantes corresponden a la propuesta de catálogo privado.

## Asesor de seguridad
- 31 INFO RLS sin políticas en esquemas privados: puede ser denegación intencional. No agregar políticas automáticamente.
- 58 WARN funciones SECURITY DEFINER ejecutables por authenticated: clasificar por contrato, propietario, sesión, autorización y grants; no revocar en bloque. No implica 58 vulnerabilidades confirmadas.
- 1 WARN protección de contraseñas filtradas desactivada: revisar disponibilidad y configuración antes de modificar.
- [Guía de asesores](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) y [protección de contraseñas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

## Puerta de entrega
No se encontró deriva en los controles concretos comparados. No es una auditoría integral; falta revisar dependencias y rutas privilegiadas, verificar respaldo recuperable y autorización específica para cualquier migración alojada. Los tres SQL de ensayo conservan guardas de entorno aislado y ROLLBACK; no ejecutarlos contra DEMO. No repetir pruebas sintéticas aprobadas sin cambios materiales. La candidata Android permanece LAB, pendiente de aceptación física. No mover dinero real.
