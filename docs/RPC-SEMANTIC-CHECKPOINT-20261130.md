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
| mwd_owner_partner_location_save_demo | assert_owner; validación de campos, bloqueo de socio activo, actualización restringida al socio indicado | aclarado: CHECK locations_review_status_check exige review_status = 'draft'; respuesta coherente con esquema actual; no requiere cambio |

## Dependencias de autorización inspeccionadas
Los dos assert_owner privados (partners y remittance) requieren auth.uid, sesión vigente y rol owner en mwd_admin_roles; EXECUTE denegado tanto a anon como a authenticated. El guard privado has_live_reservation_session_v1 requiere rol JWT authenticated, no anónimo, UUID de sesión, coincidencia sesión/usuario, vigencia not_after, usuario no eliminado ni bloqueado. Los tres cuerpos fijan search_path vacío. No se certifica revocación de sesión por HTTP ni se ejecutaron llamadas de negocio.

## Pendientes
Continuar revisión semántica individual de las demás funciones y dependencias; conservar aceptación física diferencial y JWT reales para cuando sean indispensables. No activar pagos, cambiar permisos, ejecutar migraciones, modificar main ni reconstruir el APK aprobado por este documento. No se certifica producción.

## Segunda revisión: 11 RPC adicionales (16/58 acumuladas, revisión de código)

| RPC | Observación | Pendiente |
|---|---|---|
| mwd_history_demo | Filtra emisor o receptor por auth.uid, máximo 50; orden por fecha | guard de sesión vigente ya propuesto, no instalado; desempate por ID si se necesita paginación estable |
| mwd_operation_status_demo | Referencia por actor, verifica tipo y origen antes de revelar destino | guard ya propuesto, no instalado |
| mwd_pending_recipient_check_demo | Referencia por actor; valida formato de destinatario; consulta existencia sin revelar perfil | guard ya propuesto, no instalado; evaluar límite de consultas |
| mwd_conversion_reconcile_demo | Cotización y conversión por titular; bloqueo y estados coherentes | guard ya propuesto, no instalado |
| mwd_conversion_wallet_demo | Saldos e historial por titular; inicializa saldos DEMO, no es lectura pura | guard ya propuesto, no instalado |
| mwd_pickup_my_orders_demo | Filtra remitente, omite código secreto, máximo 50 y calcula vencimiento | guard ya propuesto, no instalado |
| mwd_owner_accounting_alerts_demo | assert_owner vigente antes de consultar vistas agregadas | validar semántica de las vistas por separado |
| mwd_owner_conversion_dashboard_demo | assert_owner vigente; agregados, auditoría limitada a 25; indicadores exclusivamente sintéticos | no equivale a conciliación exhaustiva |
| mwd_owner_demo_fee_catalog | auth.uid, sesión vigente y rol owner antes de mostrar costos | contrastar rutas reales deshabilitadas |
| mwd_owner_pickup_security_demo | assert_owner vigente; agregados de intentos y hasta 30 eventos, no devuelve códigos | revisar reglas de bloqueo por separado |
| mwd_owner_summary_demo | auth.uid, sesión vigente y rol owner; solo totales | no certifica contabilidad ni autorización de producción |

Se verificó en catálogo que la columna locations.review_status tiene DEFAULT 'draft' y CHECK que solo admite 'draft'; el hallazgo de la primera revisión queda aclarado sin cambios de código. Si en el futuro se amplían estados, revisar contrato de respuesta.

Las seis funciones de cliente sin guard de sesión vigente tienen propuesta existente en scripts/proposals/demo-final-session-reads-rehearsal.sql, demo-recovery-session-rehearsal.sql y demo-pickup-live-session-rehearsal.sql. No duplicar esas propuestas ni ejecutar scripts de fixture en DEMO compartida. Mantener pendiente instalación controlada, preflight y rollback según baseline. No se hicieron llamadas funcionales, escrituras SQL, cambios de APK ni pruebas físicas. Quedan 42 cuerpos públicos por revisar individualmente y pruebas de aceptación por evidencia específica.
