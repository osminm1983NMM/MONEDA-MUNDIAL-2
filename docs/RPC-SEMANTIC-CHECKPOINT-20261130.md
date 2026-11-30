# DEMO — revisión semántica parcial y candidata Android, 30/11/2026

## Alcance y evidencia
Consulta exclusiva del catálogo de DEMO, sin invocar RPC mutadoras ni leer filas personales. Candidata congelada `e2b33f8aa9ab36eb2fb31730a312563c9bc59600`. [CI 46435362066](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46435362066): preflight, APK, smoke = success. Artefacto verificado 15387099975, vence 2026-12-07 14:15:45 UTC; digest del ZIP informado por GitHub `sha256:36b201daf378f57f6a2a9b10a954ed07e7eb3d35e2624c4aedec67b57fddacec` (no equivale al SHA del APK). No se descargó ni se instaló. No repetir CI sin cambios.

## Inventario actualizado
58 funciones públicas MWD SECURITY DEFINER ejecutables por authenticated (antes 56); 0 sin search_path fijado y 0 ejecutables por anon en este conjunto. Las dos funciones de lectura de reservas están presentes. La presencia de search_path fijo no certifica por sí sola que su valor sea seguro ni que todas las funciones estén autorizadas correctamente.

## Cinco cuerpos públicos revisados
| RPC | Observación de código actual | Estado |
|---|---|---|
| mwd_demo_reservation_list_v1 | auth.uid y sesión vigente; WHERE user_id=u; máximo 100; cursor compuesto; proyección limitada y pagos reales false | revisión estática favorable; JWT real pendiente |
| mwd_demo_reservation_wallet_v1 | auth.uid y sesión vigente; billetera filtrada por titular; devuelve total, reservado, disponible en MWD ficticio | revisión estática favorable; JWT real y conciliación de valores pendientes |
| mwd_owner_complete_payout_sample_demo | assert_owner; bloquea orden/asignación/muestra; exige muestra consumida, referencia, identidad simulada y evento consumed antes de cierre; reintento misma referencia; dinero pagado false | hallazgo histórico de issue 8 corregido en cuerpo actual; no cerrar issue sin prueba negativa/positiva aislada |
| mwd_owner_partner_audit_feed_demo | assert_owner; límite 1–100; filtro país y socio; lectura de proyección limitada; orden estable | revisión estática favorable; verificar argumentos y autorización real |
| mwd_owner_partner_location_save_demo | assert_owner; validación de campos, bloqueo de socio activo, actualización restringida al socio indicado | revisar semántica de estado devuelto: siempre draft aunque modifica sucursal existente; no asumir estado persistido ni habilitación real a partir de la respuesta |

## Dependencias de autorización inspeccionadas
Los dos assert_owner privados (partners y remittance) requieren auth.uid, sesión vigente y rol owner en mwd_admin_roles; EXECUTE denegado tanto a anon como a authenticated. El guard privado has_live_reservation_session_v1 requiere rol JWT authenticated, no anónimo, UUID de sesión, coincidencia sesión/usuario, vigencia not_after, usuario no eliminado ni bloqueado. Los tres cuerpos fijan search_path vacío. No se certifica revocación de sesión por HTTP ni se ejecutaron llamadas de negocio.

## Pendientes
Continuar revisión semántica individual de las demás funciones y dependencias; verificar la semántica de la respuesta de actualización de sucursal con fixture desechable; conservar aceptación física diferencial y JWT reales para cuando sean indispensables. No activar pagos, cambiar permisos, ejecutar migraciones, modificar main ni reconstruir el APK aprobado por este documento. No se certifica producción.
