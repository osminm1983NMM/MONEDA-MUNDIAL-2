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

## Tercera revisión: 14 RPC adicionales (30/58 acumuladas)

| RPC | Observación de código y catálogo | Pendiente |
|---|---|---|
| mwd_transfer_demo | Sesión vigente, orden global de bloqueo de dos billeteras, deduplicación por actor y referencia, control de saldo disponible descontando reservas y límite destino | mantener pruebas diferenciales para cambios de reservas |
| mwd_contribute_demo | Sesión vigente, bloqueo de billetera, reintento por actor/referencia, controla saldo no reservado | no confundir aportación DEMO con producto de inversión real |
| mwd_conversion_quote_demo | Sesión vigente, activos permitidos, límites, cálculo entero, reintento con parámetros iguales y unicidad por usuario | cotizaciones sin limitación explícita por frecuencia; analizar protección ante abuso antes de exposición real |
| mwd_conversion_confirm_demo | Sesión vigente, titularidad, bloqueo de cotización y balances, cuatro asientos, reintento y vencimiento inicial | defecto ya reproducido al esperar bloqueo de política; candidato de trigger probado en CI, pendiente respaldo y autorización según docs/DEMO-CONVERSION-EXPIRY-DEPLOYMENT-20261128.md |
| mwd_pay_merchant_demo | Sesión vigente, bloqueo de solicitud, rechaza autopago y divisa no MWD | vínculo de liquidación no inequívoco; candidato existente en database/replay/merchant-settlement-link-candidate.sql; no desplegar ni reutilizar sin incorporar guard vigente y conciliar legado |
| mwd_cancel_payment_request_demo | Titularidad del comercio, bloqueo, rechazo de pago realizado | guard de sesión vigente pendiente, propuesta existente |
| mwd_get_payment_request_demo | Solicitudes pendientes accesibles por referencia a pagadores autenticados, otras solo al titular; proyección incluye descripción | guard pendiente, propuesta existente; no usar descripción para datos sensibles |
| mwd_pickup_create_demo | Dedupe, límite por hora serializado, ruta ficticia, código aleatorio y hash | guard pendiente, propuesta existente |
| mwd_pickup_cancel_demo | Titularidad del remitente, bloqueo e idempotencia | guard pendiente; aclarar transición al cancelar orden vencida si el estado persistido sigue pending |
| mwd_quote_international_demo | Límites y cálculo de tarifa, total explícito, costos solo owner; no inventa FX no USD | guard pendiente, propuesta existente |
| mwd_world_countries_demo | Catálogo público a usuarios autenticados, indicador de pagos reales false | guard pendiente, propuesta existente |
| mwd_agent_my_scope_demo | Asignaciones propias activas y vigentes, socio no archivado, sin órdenes ni pago | guard pendiente, propuesta existente |
| mwd_owner_conversion_policy_demo | assert_owner, validación de precio/comisión, versión esperada bajo bloqueo y auditoría | no tratar cotización sintética como precio de mercado |
| mwd_owner_update_demo_fee | Sesión vigente y rol owner, límites, bloqueo, auditoría, solo ruta DEMO sin pago real | evaluar control de actualización concurrente con versión esperada para futuras modificaciones |

### Conciliación de pendientes existentes
- Las siete funciones sin guard se suman a las seis anteriores: 13 cuerpos de cliente en la línea base docs/demo-session-install-baseline.json. No duplicar cambios ni confundir propuestas con instalación.
- Catálogo actual: 19 rutas, 0 con dinero real habilitado; 3 solicitudes comerciales históricas pagadas. El candidato de vínculo comercial exige cero solicitudes pagadas y por diseño no debe instalarse en este estado. No inferir identidad ni modificar registros históricos. Antes de cualquier integración combinar guard de sesión vigente con vínculo inequívoco y política de conciliación autorizada.
- Las restricciones de demo_quotes confirman los dos estados quoted/executed, activos COIN/STABLE distintos, monto de salida positivo, salida = bruto - comisión, y unicidad por usuario y referencia. Esto aclara por qué el confirmador no necesita manejar otros estados persistidos hoy. El vencimiento posterior a espera sigue pendiente; no duplicar su ensayo ya aprobado.
- Se examinaron exclusivamente definiciones, restricciones y conteos agregados; no se hicieron movimientos, cambios de esquema, nueva compilación ni pruebas físicas. 28 cuerpos públicos aún pendientes de revisión individual. El recuento es cobertura de revisión, no certificación de seguridad.

## Cuarta revisión: 28 RPC administrativas adicionales (58/58 acumuladas)

Todos los cuerpos de este bloque invocan antes de acceder a datos uno de los dos assert_owner privados ya revisados, que comprueba sesión vigente y rol owner. No se invocaron operaciones de negocio.

| RPC | Observación de código | Pendiente específico |
|---|---|---|
| mwd_owner_agent_access_demo | acciones limitadas, caducidad 1–30 días, razón obligatoria, auditoría, permisos ficticios de lectura | alta concurrente: unicidad evita duplicado, segundo INSERT puede fallar; revisar bloqueo de socio frente a archivo concurrente |
| mwd_owner_agent_audit_demo | últimos 50 eventos, orden estable | no incluir datos sensibles en razones |
| mwd_owner_agent_list_demo | máximo 100, acceso calculado por estado, caducidad y socio | paginación futura |
| mwd_owner_partner_audit_demo | proyección limitada, filtro de socio y entidades dependientes, máximo 100 | revisar alcance si aparecen nuevas entidades |
| mwd_owner_partner_due_diligence_demo | valida socio y proyecta diez requisitos fijos | revisión interna no es verificación regulatoria externa |
| mwd_owner_partner_due_diligence_save_demo | lista cerrada de estados/requisitos, bloqueo de socio no archivado, upsert y flags ficticios | distinguir revisión documental de autorización real |
| mwd_owner_partner_engagement_demo | valida socio; estado por defecto sin contacto | no asumir respuesta externa |
| mwd_owner_partner_engagement_save_demo | valida etapa/fecha, bloquea socio, upsert; no firma contratos | no acreditar contacto real |
| mwd_owner_partner_expiry_dashboard_demo | ventana 30–365, fechas críticas, máximo 600 y prioridad | revisar paginación si crece catálogo |
| mwd_owner_partner_locations_demo | filtro por socio y máximo 200 | desempate por ID para paginación futura |
| mwd_owner_partner_readiness_overview_demo | diez requisitos, conteo separado de fechas críticas faltantes, máximo 1000, real false | requisito crítico sin fecha puede contarse internamente revisado; panel debe mostrar ambos indicadores, no declarar habilitación |
| mwd_owner_partner_save_demo | valida tipo/nombre/país, solo edita draft/needs_changes y retorna a draft | evaluar invalidación de documentación previa al cambiar identidad/país |
| mwd_owner_partner_set_status_demo | bloqueo de socio y transiciones restringidas | p_new_status NULL no se rechaza explícitamente antes de evaluar expresión ternaria; comprobar restricción NOT NULL y preparar rechazo claro si procede |
| mwd_owner_partners_demo | listado limitado y orden estable | no implica aprobación de socio |
| mwd_owner_assign_payout_design_demo | bloquea orden, dedupe, país y socio documentado, sucursal del socio, flags false | socio/sucursal se leen sin bloqueo; revisar consistencia con archivo concurrente en fixture |
| mwd_owner_cancel_pickup_code_demo | bloquea código, transición y evento, reintento de cancelación | utiliza now() tras bloqueo; revisar semántica temporal |
| mwd_owner_issue_pickup_code_demo | bloqueos orden/asignación/muestra, hash, secreto una sola vez, caducidad, no canjeable | now() anclado al inicio de transacción; revisar tiempo efectivo tras bloqueo |
| mwd_owner_mock_beneficiary_check_demo | bloqueo de muestra, referencia de reintento, marca estrictamente simulada | utiliza now() tras espera; no equivale a KYC |
| mwd_owner_payout_design_summary_demo | proyección de socio/sucursal y eventos, sin fondos | no certificar proveedor |
| mwd_owner_pickup_code_summary_demo | estado efectivo, intentos, no expone código/hash | informativo, no prueba de entrega |
| mwd_owner_pickup_orders_demo | últimos 50, sin secreto, estado vencido calculado | desempate por ID futuro |
| mwd_owner_pickup_simulate_demo | bloqueo de orden, clock_timestamp, limitación de intentos, hash, registro de resultado sin código | no equivale a entrega física |
| mwd_owner_remittance_create_demo | límites, dedupe por creador y referencia, evento atómico | país validado sintácticamente, no evidencia de corredor |
| mwd_owner_remittance_events_demo | verifica orden, proyección y máximo 100 | paginación si se amplía máquina de estados |
| mwd_owner_remittance_monitor_demo | filtros, máximo 100, anomalías visibles y flags false | verificar que panel no confunde normal con aprobación |
| mwd_owner_remittance_transition_demo | bloqueo, dedupe y máquina draft/review/simulated/cancelled | estados terminales ficticios, no confundir con liquidación |
| mwd_owner_remittances_demo | listado limitado y orden estable | no implica remesa real |
| mwd_owner_try_pickup_code_demo | bloqueo muestra, intentos limitados, huella de reintento, requiere identidad simulada y consume una vez; no registra fondos | usa now() al decidir vencimiento después de FOR UPDATE; posibilidad de aceptar un código que vence esperando el bloqueo. Reproducir únicamente en fixture desechable antes de cambiar código; revisar también mock y cancelación |

### Restricciones corroboradas
Asignaciones de agente únicas por usuario/socio; remesas únicas por creador/referencia; una asignación por orden y una muestra por asignación; intentos únicos por muestra/referencia; códigos con hash único; intentos 0–5; consumo exige referencia y estado cerrado. Estas restricciones complementan pero no sustituyen validación semántica y pruebas diferenciales.

### Cierre del inventario
58/58 cuerpos públicos inspeccionados individualmente en las cuatro etapas. No equivale a auditoría independiente, certificación de autorización real ni cierre de todas las incidencias. Priorizar el nuevo hallazgo de vencimiento bajo bloqueo de códigos DEMO (no confundir con el defecto de conversión ya reproducido), después consistencia concurrente de socios/agentes y 13 guardias pendientes ya preparadas. Mantener sin cambios APK congelada, main y bases alojadas. No se efectuaron pruebas de negocio ni DDL.

## Corrección candidata de vencimiento de códigos — 30/11/2026

Archivo [demo-pickup-expiry-clock-rehearsal.sql](../scripts/proposals/demo-pickup-expiry-clock-rehearsal.sql), commit 680285a599022d9a75bfd10fa75d9f2f6cce91bf. Se extrajeron los cuatro cuerpos actuales, sus huellas MD5 y metadatos del catálogo. Se sustituyeron exclusivamente once llamadas now() por clock_timestamp() en emisión (1), cancelación (3), identidad simulada (3) y consumo (4). La comparación reversible de los textos confirma que no hubo otros cambios en los cuerpos. Se verificó lectura del blob de GitHub; no se ejecutó PostgreSQL local (no disponible) ni se aplicó DDL alojado. El cambio conserva firmas, roles, permisos y máquina de estados, sujeto a las comprobaciones de catálogo al ensayar. El guard exige nombre y marcador de base desechable específicos; no autoriza despliegue.

Motivo: now() fija la hora al inicio de la transacción; clock_timestamp() devuelve la hora efectiva, incluida la espera de bloqueo. Referencia: https://www.postgresql.org/docs/17/functions-datetime.html#FUNCTIONS-DATETIME-CURRENT .

### Validación diferencial imprescindible antes de promover
1. Provisionar PostgreSQL desechable con definiciones originales exactas, ACL equivalentes, propietario y cuentas exclusivamente sintéticas; no copiar datos personales ni usar la base alojada. Verificar el guard y las huellas.
2. Preparar código activo con caducidad próxima e identidad simulada; conexión A mantiene bloqueo de la muestra; conexión B empieza intento antes del vencimiento y espera. Observar bloqueo de B y liberar A después de la caducidad. Con cuerpo original, confirmar o refutar la aceptación tardía; con candidato exigir expired, accepted=false, cero consumo y un evento de vencimiento. Si no se observa espera, la prueba es inconclusa.
3. Repetir únicamente el caso afectado para verificación de identidad y cancelación; exigir que no se marque identidad nueva ni cancelación activa después de vencer. Verificar que emisión después de espera concede 30 minutos desde reloj efectivo, sin reemitir secretos al reintentar.
4. Controles mínimos de regresión: código válido antes de vencer, código incorrecto, límite de intentos, reintento de referencia ya procesada con mismos datos, rechazo de referencia con otros datos; autorización de owner y bloqueo de roles no autorizados. No cambiar política de reintentos: respuesta histórica no crea un consumo nuevo.
5. Si los casos pasan, preparar instalación y reversión separadas con respaldo verificado, revisión de línea base y autorización. Mantener dinero real deshabilitado. No distribuir APK nueva por este cambio SQL. No certificar corrección instalada ni cerrar hallazgo antes de evidencia dinámica.
