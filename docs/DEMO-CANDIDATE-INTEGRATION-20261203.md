# DEMO — matriz de integración de candidatos (3/12/2026)

Control de alcance por lectura de los tres archivos exactos. No es una migración ni una autorización de despliegue.

| Candidato | Blob Git inspeccionado | Funciones CREATE OR REPLACE | Evidencia |
| --- | --- | --- | --- |
| [Sesión conjunta](../scripts/proposals/demo-joint-session-ddl.sql) | `2496305a2b1ac6d66c214b586da9d43e446d0f58` | 13 | [CI 46431954898](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46431954898) |
| [Vencimiento de códigos administrativos](../scripts/proposals/demo-pickup-expiry-clock-rehearsal.sql) | `302ba7005a7e8a63f6b3f42718886c3969e6494f` | 4 | [CI 47231869824](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47231869824) |
| [Liquidación comercial combinada](../database/replay/merchant-settlement-session-combined-candidate.sql) | `5bb4c38acbacfdafc247fb6b4818618bb44db14d` | 2 | [CI 47228788281](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47228788281) |

## Inventario y solapamiento

### Sesión conjunta

- `public.mwd_cancel_payment_request_demo`
- `public.mwd_conversion_reconcile_demo`
- `public.mwd_conversion_wallet_demo`
- `public.mwd_operation_status_demo`
- `public.mwd_pending_recipient_check_demo`
- `public.mwd_pickup_cancel_demo`
- `public.mwd_pickup_create_demo`
- `public.mwd_pickup_my_orders_demo`
- `public.mwd_agent_my_scope_demo`
- `public.mwd_get_payment_request_demo`
- `public.mwd_history_demo`
- `public.mwd_quote_international_demo`
- `public.mwd_world_countries_demo`

### Vencimiento administrativo

- `public.mwd_owner_cancel_pickup_code_demo`
- `public.mwd_owner_issue_pickup_code_demo`
- `public.mwd_owner_mock_beneficiary_check_demo`
- `public.mwd_owner_try_pickup_code_demo`

### Liquidación comercial combinada

- `public.mwd_pay_merchant_demo`
- `public.mwd_history_demo`

19 declaraciones, 18 nombres distintos. Único solapamiento nominal detectado: `public.mwd_history_demo`. No se detectó solapamiento nominal de las cuatro funciones de vencimiento administrativo con las trece de sesión. La comparación de nombres no acredita dependencias transitivas, firmas, semántica, tablas, permisos ni compatibilidad de instalación. Las propuestas tienen marcadores de bases desechables diferentes; no concatenar ni quitar guardas.

## Reglas de promoción y bloqueos

1. Recuperación integral privada, vigente y verificada. Ninguna de las tres propuestas se promueve directamente a DEMO.
2. Para una futura promoción de sesión, conservar el contrato del helper de sesión, verificar las 13 definiciones originales y los permisos en destino aislado compatible. La separación de los cambios comerciales requiere revisión de contrato, incluso si se decide diferir comercio.
3. Vencimiento administrativo: verificación de catálogo de solo lectura aprobada el 3/12; ensayos de vencimiento y reversión aprobados. Mantener separado de las RPC de retiro de usuario con nombres distintos. Revisar autorización de titular y dependencias antes de instalación.
4. Comercio: NO promover el candidato mientras existan pagos históricos sin conciliación acreditada. No inventar vínculos ni usar el orden de ejecución para resolver el solapamiento de historial. Si se autoriza comercio en una etapa posterior, generar una sola definición integrada de historial que conserve simultáneamente el guard de sesión y el vínculo comercial; probarla contra estado previamente instalado. Si se aplaza, conservar historial de sesión y aprobar explícitamente el alcance, sin borrar ni alterar datos existentes.
5. Cualquier candidato futuro debe fijar huellas del estado real anterior, incluir reversión compatible y validarse integralmente en destino privado; no sustituir evidencia de recuperación por los ensayos anteriores.

La APK congelada y el servidor activo permanecen intactos. La comparación no justifica repetir pruebas de transferencia, conversión o retiro ya aprobadas ni autoriza dinero real.

## Auditoría de clasificación histórica — 3 de diciembre

Se ejecutó en DEMO, en transacción de solo lectura, [el SQL de clasificación histórica](../scripts/audit/demo-history-merchant-classification.sql) fijado en f2fd311715b5c128e8f2cf4fced2b18e61d75d6e (blob 8556a946d0ddcb8adaa3f702fe297d502fb401bf). Resultado agregado: tres operaciones clasificadas por el criterio legado; cero coincidencias no transferencias, discrepancias de actor, pagador, moneda o cronología; cero coincidencias sospechosas según estos criterios y cero pagos con múltiples operaciones coincidentes. Tres coincidencias plausibles, no demostradas. No se devolvieron identificadores ni importes y no se ejecutaron escrituras.

Esto complementa la auditoría de candidatos y libro contable anterior, pero no demuestra procedencia de las liquidaciones históricas. La versión comercial requiere vínculo explícito; no usar coincidencias como autorización de backfill, ni ocultar operaciones anteriores por sustituir el historial sin conciliación. El bloqueo de promoción del módulo comercial permanece. No repetir esta auditoría sin cambios materiales.

## Dependencia de autorización administrativa — 3 de diciembre

Consultas de catálogo exclusivamente en lectura del DEMO alojado: 13 funciones públicas contienen una llamada explícita a mwd_remittance_demo_private.assert_owner(), incluidas las cuatro de vencimiento administrativo. Se inspeccionaron las definiciones efectivas, no solo los nombres:

- assert_owner(): MD5 normalizado 424cb87d668a9c4f346b435997c92431. Requiere auth.uid(), guard de sesión vigente y registro owner en mwd_admin_roles; error 42501 en caso contrario. Sin EXECUTE para anon/authenticated.
- has_live_reservation_session_v1(): MD5 normalizado 444c0074c04712edb97ae03cefafeb02. Devuelve false ante identidad/rol/claim anónimo inválido o session_id ausente/malformado; EXISTS devuelve booleano no nulo para la sesión correspondiente al usuario y no expirada, usuario no anónimo/no eliminado/no bloqueado. Sin EXECUTE para anon/authenticated.

La protección administrativa depende de ambas definiciones y de los permisos del rol propietario. Fijar estas huellas como precondiciones al preparar la promoción aislada de vencimiento. No duplicar el guard en las cuatro funciones por rutina. La inspección de catálogo no prueba revocación por HTTPS, carreras con revocación durante una transacción ni autorización real de cada llamada. No se invocaron RPC ni se consultaron registros de usuarios. Ningún cambio en el servidor, ningún permiso nuevo; continúa el bloqueo de recuperación integral privada.

## Preflight integral de autorización — 3 de diciembre

El [preflight reforzado](../scripts/audit/demo-pickup-expiry-preflight.sql), revisión a2e5348ff6fe2260ed9b66e17278c963882a04ee, blob d8700eec2018d59923794246bb5fa2c08f9a0d02, fue ejecutado en DEMO mediante transacción de solo lectura. catalog_gate_pass=true: cuatro RPC coincidentes, cinco relaciones presentes, acceso directo denegado, ambas funciones privadas con definiciones, atributos y permisos coincidentes. No hubo escrituras.

El [ensayo de autorización administrativa 47233602871](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47233602871), revisión c4682d6ab9a7abbd2a4fc6fab78544cf9cb4da4e, usa las dos definiciones exactas verificadas por MD5 y las cuatro RPC corregidas. Trabajo owner-session-fixture completado/success: 13 contextos de rechazo por cuatro RPC (52 comprobaciones), sin cambios en registros ni secuencia al rechazar, flujo válido de emisión, identidad y consumo ficticio. Los JWT y auth.users/auth.sessions del ensayo son sintéticos, no se verifica firma JWT ni PostgREST real. La aprobación del catálogo no autoriza promoción alojada ni reemplaza recuperación privada integral. No repetir pruebas temporales o de reversión anteriores sin cambios materiales.

## Contrato de conversión — revisión estática de integración

Comparación textual exacta de las dos definiciones completas de mwd_conversion_reconcile_demo(uuid) y mwd_conversion_wallet_demo() entre la propuesta de sesión conjunta (blob 2496305a2b1ac6d66c214b586da9d43e446d0f58) y su baseline sintético (blob 6f6313c39814e53721e5fe7cd62e50b6974e1f82): en ambas, sustituir únicamente la condición de identidad nula por identidad nula o sesión no vigente reproduce byte por byte la definición candidata. La conciliación conserva SELECT FOR UPDATE antes de evaluar expires_at con clock_timestamp(), filtro por titular y contrato de estados; la billetera conserva sus filtros por titular, límite de 20 conversiones, unidades micro y flags de simulación. No se agregó ninguna modificación a importes, tasas, comisiones ni lógica contable.

Este resultado se limita a los dos cuerpos y a su baseline de ensayo, no compara la función que confirma una conversión ni acredita compatibilidad con todas las propuestas temporales independientes. Antes de promover cualquier corrección temporal adicional, identificar firma y cuerpo exactos, comparar con la revisión desplegada y conservar las protecciones de sesión. No repetir ensayos aprobados por esta comparación estática. No se ejecutaron RPC, ni hubo cambios en servidor o Android. La recuperación privada sigue siendo requisito previo.

## Vencimiento final de confirmación — validación aislada

[CI 47244919128](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47244919128), revisión 018cdb5e84e8711bf0a98cce7a3460d27a657236, trabajo conversion-final-expiry-fixture completado/success. La propuesta scripts/proposals/demo-conversion-final-expiry-rehearsal.sql conserva la sesión vigente, titularidad y repetición idempotente y añade una comprobación de vencimiento después de obtener bloqueos explícitos de liquidez y saldos, antes de modificar importes. Huella original normalizada: e366f92dbf9487037fb40dba122f44ec. El ensayo reconstruye esa definición exacta, comprueba espera observada de bloqueo en liquidez y saldo individual, reproduce aceptación tardía original, confirma rechazo corregido sin mutación de cinco tablas sintéticas, conversión válida con cuatro asientos equilibrados, rechazo de otro titular y repetición tras vencimiento sin nueva escritura.

La autenticación y aprovisionamiento de saldos del ensayo son sintéticos; no certifica Auth real, finalización antes del vencimiento ni revocación durante la sentencia. No se instaló la propuesta en DEMO. Mantener guardas de entorno desechable y requisito de recuperación integral privada antes de cualquier promoción. No repetir la validación sin cambio material.

## Reversión de vencimiento de conversión — validación posterior a COMMIT

[CI 47247388722](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47247388722), revisión `a813fb12bf8fea57828e5a6a0eb0ae4a16d30ed8`, job 144754015979, completed/success. Los logs confirman reversión comprometida, rechazo de deriva de atributos y cuerpo, restauración de la definición original exacta, preservación de metadatos/ACL y de cinco tablas financieras sintéticas, rechazo de segunda reversión y reaplicación del candidato. El archivo `scripts/proposals/demo-conversion-final-expiry-rollback-rehearsal.sql` (blob `c1bdaf6830a485ad1aaf8bfbaadb4e2ea6121247`) conserva la guardia de base desechable PostgreSQL 17. No usarlo sobre DEMO alojado: devuelve temporalmente el comportamiento original vulnerable a vencimiento tardío. La prueba no acredita recuperación del servidor ni autenticación real. No repetir sin cambios materiales. Mantener la recuperación integral privada y autorización de promoción como requisitos previos.

## Preflight de catálogo de conversión — DEMO, 3/12

El [control de solo lectura](../scripts/audit/demo-conversion-final-expiry-preflight.sql), revisión 38cc86356b693118caeeb859deb36be798176e2b, blob 13051a73bd81bbe15e26ad8e632756c2edb7127c, se ejecutó en el proyecto DEMO identificado por la configuración de App.js. Resultado: 3/3 funciones y 5/5 tablas coincidentes, catalog_gate_pass=true. La confirmación, el helper de sesión y el aprovisionamiento de saldos coinciden con las huellas y atributos esperados; los dos roles cliente carecen de acceso directo a las cinco tablas, incluso por columna. No se leyeron filas de clientes, invocaron RPC ni modificaron datos. Esta comprobación de catálogo no prueba funcionalmente el aprovisionamiento real, Auth, RLS, todas las dependencias transitivas ni restauración. Mantener la propuesta sin instalar hasta recuperación privada integral y autorización. Revalidar únicamente ante cambios o inmediatamente antes de la promoción autorizada.

## Aprovisionamiento de saldos durante conversión — validación aislada

[CI 47249615247](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47249615247), revisión `5c8c0112986a0fa828994bdd56be8d9890ae31c7`, job 144761676752, completed/success. Los logs confirman la definición exacta del helper de aprovisionamiento (MD5 `3ffe36ccebb68e4bd87cbe4eb5d17366`), reversión del bono inicial al vencer durante espera de bloqueo de liquidez, conversión válida de billetera nueva, conservación del saldo preexistente en billetera parcial, inicialización del activo faltante y ausencia de nuevo bono al reintentar. Las cinco tablas y Auth siguen siendo sintéticas. No certifica autenticación real ni recuperación del servidor. No repetir sin cambios materiales. No modificar servidor activo ni APK; mantener recuperación integral privada y autorización previa como puertas de promoción.

## Control integrado de catálogo — 3 de diciembre

El [control consolidado](../scripts/audit/demo-integrated-candidate-preflight.sql), revisión `551a6a06d117d8ba8da8ae3f346efb8aa979f748`, blob `6bfa59da0b760ec14ce5df718a649bbda8f98cf7`, se ejecutó sobre el proyecto DEMO correcto en una única transacción repetible de solo lectura. Resultado: 21/21 funciones (13 de sesión, 4 de retiro administrativo, 1 confirmación de conversión y 3 helpers), 10/10 relaciones privadas sin permisos directos de tabla ni columna para anon/authenticated, cero discrepancias y catalog_gate_pass=true. Fija las huellas de definiciones actuales y los atributos básicos y permisos efectivos; no ejecuta RPC, no lee filas de clientes y no modifica el servidor. No incluye liquidación comercial, todas las dependencias transitivas, permisos de todos los roles ni prueba funcional de recuperación.

Comparación de las trece funciones de sesión con las definiciones alojadas: las firmas corresponden, todas devuelven jsonb, propietario postgres, SECURITY DEFINER, search_path vacío, anon sin EXECUTE y authenticated con EXECUTE. Al retirar exclusivamente la llamada adicional al guard de sesión, siete cuerpos coinciden exactamente, tres coinciden en la comparación textual normalizada de espacios y mayúsculas (no prueba de equivalencia semántica), dos funciones de solicitud comercial cambian también el SQLSTATE de identidad ausente a 42501 y el historial cambia de SQL a PL/pgSQL para incorporar el rechazo explícito antes de la consulta histórica. Se conserva la clasificación histórica en ese candidato de sesión; no sustituirla por el vínculo comercial aún no conciliado. Ninguna de las trece definiciones candidatas está instalada según esta comparación. La comparación textual no autoriza la instalación ni acredita equivalencia de comportamiento; el ensayo de sesión conjunto previo es sintético.

El control consolidado reduce la necesidad de consultas separadas antes de una eventual instalación autorizada; ejecutar de nuevo únicamente ante cambio material o inmediatamente antes de una promoción expresamente autorizada. Mantener guardas de entorno desechable, revisión de dependencias y reversión, recuperación integral privada y aceptación de Android. No modificar saldos, APK, permisos alojados ni registros históricos por este resultado.

## Preservación financiera de la reversión de sesión — 3/12

Comparación estática de la propuesta conjunta, la reversión capturada, el manifiesto original y el preflight consolidado: 13/13 firmas coinciden, las 13 huellas originales del manifiesto aparecen en el preflight y las 13 funciones candidatas contienen el guard de sesión. El historial de sesión conserva la clasificación comercial legada, sin crear vínculos de liquidación. La equivalencia textual tras retirar las diferencias deliberadas de autenticación no demuestra equivalencia semántica.

[CI 47255200567](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47255200567), revisión `15b804ea97c3d5fbc6a2ac4844bb15b16f14bb2e`, job 144780603098, completado/success: confirmó las 13 huellas originales exactas, reversión y reinstalación comprometidas después de actividad ficticia, igualdad de todas las tablas del fixture y de ambos historiales de un pago legado. La primera ejecución 47255098444 falló por evaluación de pg_get_functiondef sobre un agregado; se corrigió la consulta con CASE por prokind. No fue un fallo financiero del candidato. Se obtuvieron las 13 huellas del candidato instalado en el fixture.

Refuerzo posterior `a0f46494cb11c425cc04e6f6e655fac0880a0099`: reversión desechable exige las 13 huellas del candidato exacto y permisos/atributos esperados, verifica las 13 huellas originales antes de COMMIT del llamador. Agrega casos negativos de deriva y segunda reversión, dentro de transacciones explícitas. [CI 47255395614](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47255395614) en ejecución en la última consulta. No extender este resultado al servidor alojado ni ejecutar la reversión allí, pues restaura el estado anterior de autorización. La recuperación integral, decisión comercial y autorización de instalación siguen pendientes. No repetir sin cambio material.

## Acceso directo con sesión vigente — propuesta adicional, 3/12

Los logs de [CI 47255510538](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47255510538), revisión 0c29c77da352e49770b8f3caed5a6d02f41fb3a1, job 144781654247, confirmaron rechazo de deriva y segunda reversión sin mutación financiera. [CI 47255684674](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47255684674), revisión 2f824d4960326d29a4dca229a55da688dea7ee79, job 144782266079, confirmó además rechazo de instalación sobre original alterado y sobre candidato ya instalado. Ambos completed/success en PG17 sintético.

Auditoría alojada de solo lectura: 16/16 dependencias de tabla presentes y RLS activo; 9/9 tablas privadas y 2/2 tablas Auth sin permisos de tabla/columna para anon/authenticated; seis funciones auxiliares con permiso de ejecución y uso de esquema para postgres. Cinco tablas public tienen SELECT para authenticated; merchants y payment_requests también INSERT. Ocho políticas de propietario/participante, ninguna exige sesión vigente. App.js 476–483 lee directamente wallets, operations y admin_roles. El guard de RPC no cubre esa vía.

Propuesta de ensayo desechable 3d89aa9dbdca23e7e4167a122c419c8c3dedfdca: cinco políticas restrictivas AND, preservando las ocho permisivas, y helper booleano sin argumentos dentro de esquema privado, con EXECUTE para authenticated sin USAGE de esquema. El helper original permanece restringido. No se alteran permisos de las tablas. La reversión de ensayo retira solo las políticas nuevas y el helper nuevo. [CI 47256239692](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47256239692) verifica reproducción sintética, sesión válida, propiedad, revocación, expiración, identidad no coincidente, cuenta anónima/bloqueada/eliminada, escrituras y restauración de políticas/grants. No constituye demostración de explotación alojada, JWT real, concurrencia de revocación ni autorización de instalación. Falta revisión de cobertura de otros accesos, preflight exacto de políticas y ensayo de recuperación privada. No tocar servidor, main, APK o dinero real.

Resultado confirmado: CI 47256239692, job 144784117058, completed/success. Cinco marcadores PASS: reproducción de acceso propio con sesión sintética eliminada bajo política original; rechazo de cinco lecturas y dos escrituras con sesión revocada; sesiones activas, propiedad, referencias malformadas/no coincidentes y anonimato; expiración, bloqueo y eliminación; reversión exacta de ocho políticas y grants de tabla. Solo datos sintéticos, sin modificación alojada.

## Preflight exacto de acceso directo — 3/12

Control de catálogo `scripts/audit/demo-direct-session-rls-preflight.sql`, revisión c277bc8f78d6e4a6372c05a626c800174d32ca29, ejecutado exclusivamente de lectura sobre DEMO: 8/8 políticas, 5/5 tablas y helper original exacto, helper nuevo ausente, catalog_gate_pass=true. Primera versión detectó discrepancia de merchants: UPDATE de columna (business_name, country_code), no UPDATE de tabla; inspección de las cuatro columnas confirmó que owner_user_id y created_at no tienen ese permiso. Se conserva ese acceso, no se amplían privilegios. El laboratorio actualizado incorpora ambos campos, escritura legítima, rechazo de actualización entre propietarios, rechazo de cambio de propietario/fecha, bloqueo de actualización con sesión inválida y comparación de ACL por columna tras reversión. [CI 47256653248](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47256653248) en ejecución en la consulta inicial. Revisión textual de 16 archivos de aplicación/pantallas/adaptadores identificó tres consultas directas literales en App.js (wallets, operations, admin_roles); no equivale a auditoría exhaustiva de todas las vías API. Sin cambios alojados; recuperación privada y autorización previa siguen bloqueando promoción.

## Puerta de privacidad Android — 3/12

CI 47256653248, job 144785495653, completado/success: confirmó permisos de actualización de columnas comerciales, rechazo de modificación de dueño y fecha, revocación de sesión y reversión de permisos de tabla/columna. Nueva revisión 599f31b81ebe4b5675b7e87689c8fc942aa5272e: App.js incorpora una puerta visual inicial cerrada hasta verificación de cuenta; ante fallo del snapshot oculta pantallas privadas, limpia saldo, historial, rol, billetera/cotización de conversión y resultados/listado de retiros, cancela confirmación visual y vuelve a Inicio. No borra almacenamiento durable ni interrumpe RPC en tránsito. Recuperación de contraseña permanece accesible. Una verificación posterior válida reabre la interfaz. No es monitoreo continuo de revocación, no cancela escrituras ya enviadas, ni garantiza ausencia de respuestas tardías en la misma sesión; la protección alojada sigue pendiente. Un código de retiro previamente visible puede dejar de mostrarse después de un fallo; no crear otra orden por ese motivo. [CI 47257226112](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47257226112) comprueba handlers reales con dobles de transporte y almacenamiento, pendiente en la consulta inicial. No APK nuevo ni despliegue alojado.

## Barrera de respuestas tardías Android

Revisión f56fa959e83b80956af0f9a656811c1cfa2fc74a. La puerta de privacidad incorpora identidad de objeto para distinguir la verificación fallida y la posterior reapertura. Seis handlers de conversión y retiro rechazan respuestas de una época de privacidad anterior, conservando los bloqueos de escritura hasta finalizar las solicitudes en tránsito. La prueba de cambio de usuario ahora verifica que el saldo de B permanezca intacto en lugar de esperar undefined después de la limpieza inicial de A. CI inicial 47257226112: 21/22; CI ampliada 47257580935: 26/27, detectó un aviso de cotización que se emitía antes de comprobar bloqueo. Se corrigió el orden. CI final [47257643955](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47257643955), job 144788890564, completed/success, 27/27, cero fallos. Incluye descarte de lecturas tardías de billetera, cotización y órdenes; conservación de referencias de confirmación y creación cuando la respuesta llega después del bloqueo; y pruebas anteriores de transferencia y contraseña. Son pruebas Node de handlers con dobles, no render físico ni certificación de autenticación alojada. No implica cancelación de RPC ya transmitidas, ni garantía de persistencia si el almacenamiento falla durante una eliminación ya iniciada. Sin nueva APK, sin despliegue y sin cambios de saldo. Recuperación privada e instalación autorizada pendientes.

## Integración Android y compilación de candidata privada

CI 47258100645, job 144790440713, revisión f7575cc3dffb7435daf88ac1bf82e225dde1fe28, completed/success: 222/222 pruebas Node y staging aislado aprobados. Ejecución anterior 47258013036: 220/222; dos expectativas antiguas no contabilizaban la limpieza deliberada del saldo antes de consultar/confirmar, se corrigieron para exigir exactamente esas limpiezas y el único saldo nuevo. Se conservó la comprobación exacta del blob App.js a2debe0d12d42f34d4e6c4abc3904cb0e78720a1. No se repitieron pruebas financieras PostgreSQL sin cambios.

Workflow de compilación `.github/workflows/demo-integrated-privacy-apk.yml`, revisión aad5a6dc81b1f8c49d2136daa374e0ca12a0b63e, exige padre exacto aprobado y diferencia exclusiva del workflow. [Run 47258272917](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47258272917) iniciado; preflight en curso en consulta inicial. Exige lockfile, auditoría npm, compatibilidad Expo, export Android, paquete LAB separado de DEMO independiente, firma de desarrollo, manifiesto binario, hash, procedencia y smoke de ambas pantallas de acceso en emulador sin credenciales antes de publicar artefacto verificado. No certifica autenticación real ni privacidad física. No cambiar APK instalada, no desinstalar ni borrar datos. No hay APK nueva aprobada todavía. Supabase activo sin modificaciones; recuperación integral privada y promoción autorizada pendientes.


## Alternativa comercial de históricos sin verificar — 4/12/2026

Se prepara, sin decisión de alcance ni autorización de instalación, una alternativa aislada basada en el ensayo histórico 2314d7e5c. [Propuesta fail-closed](../scripts/proposals/demo-merchant-legacy-failclosed-rehearsal.sql): rechaza sesión false o null, conserva metadatos y permisos de las dos RPC revisadas, registra únicamente las identidades de solicitudes pagadas preexistentes como legado sin atribuir pagador ni operación de liquidación, y clasifica coincidencias de historial con filtros de actor, moneda y cronología. Los recibos nuevos requieren vínculo explícito de operación y solicitud; la API v2 expone ordinary, legacy_unverified y merchant_verified. No modificar el histórico alojado, no desplegar; la API v2 aún necesita integración cliente y validación con el contrato real. Los registros legados se preservan, no se declaran conciliados. No sustituir la alternativa original de bloqueo de instalación sin aprobación del titular.

[Fixture diferencial](../tests/financial/merchant-legacy-failclosed-postgres.py) y [workflow](../.github/workflows/demo-merchant-legacy-failclosed.yml) limitados a PostgreSQL desechable con Auth y transferencia simulados. [Revisión de permisos del fixture c9d7e60](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/c9d7e60641afab876d32cadb8cc05df1584106e7). La [ejecución inicial 47365905894](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47365905894) falló por falta de USAGE en el esquema auth del fixture sintético al invocar la API v2 SECURITY INVOKER. Se corrigió exclusivamente el fixture, sin ampliar permisos del servidor real. [CI final 47365938004](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47365938004), revisión c9d7e60641afab876d32cadb8cc05df1584106e7, job 145155604149 completed/success: preservación de legado sin vínculos inferidos, rechazo de sesión false/null y acceso anónimo/directo, rechazo de actor incompatible, clasificación histórica no verificada, nuevo pago enlazado, reintento idempotente, rechazo del segundo pagador, aislamiento de historial y un solo débito comprobados en el fixture. Pendiente validar cliente v2 y contrato real antes de cualquier instalación. No repetir el ensayo aprobado sin modificación material. No equivale a pruebas de JWT, contabilidad real, concurrencia ni aceptación física. Continúa bloqueo de recuperación integral privada, autorización del titular e instalación. APK congelada, datos y main intactos.


### Contrato cliente de recibos v2 — 4/12

El Android congelado aad5a6d obtiene historial directamente de mwd_operations y no dispone de clasificación comercial. Se incorpora [adaptador candidato](../merchant-receipt-reader.js) en 3b2c38d, no importado ni habilitado en App.js. Valida hasta 50 movimientos, pertenencia a la cuenta, campos, importes enteros y tres estados de recibo explícitos; descarta campos ajenos, rechaza duplicados, datos de otra cuenta y respuestas inválidas. Lectura exclusivamente de mwd_history_receipts_v2_demo, deshabilitada por defecto; no usa fallback a booleano histórico ni a consultas directas. Comprueba sesión y revisión antes y después de RPC, con límite de transporte y cancelación. [Regresiones](../tests/android/merchant-receipt-reader.test.cjs) y [CI específica](../.github/workflows/demo-merchant-receipt-client.yml) preparadas; validación inicial aprobada: [7/7](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47366727497). No se modificó App.js, ni compilación congelada, ni servidor. Antes de incorporar a la interfaz, confirmar inventario de tipos y forma real de contribuciones, contrato de timestamps, orden estable con empates, sesión Auth real y alternativa comercial autorizada; integrar al snapshot protegido sin exponer datos anteriores ni bloquear la recuperación de referencias pendientes. El adaptador no constituye integración de UI, disponibilidad alojada ni aprobación de comercio. No crear otra APK antes de decidir alcance y completar los requisitos operativos.

### Compatibilidad del cliente y contrato real — 4/12

La ejecución integrada [47366703651](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47366703651) falló exclusivamente por el inventario de archivos raíz: 228 aprobadas, una fallida. El cambio b6b1066 fija la huella del lector inactivo y conserva el rechazo de archivos ausentes o modificados. [CI integrada 47367291048](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47367291048): 229/229 aprobadas, staging correcto, sin compilación nativa. Consultas exclusivamente de catálogo en DEMO confirmaron UUID de id y source no nulos, destination UUID nullable, bigint positivo 1..100000000, timestamp with time zone, tipo transfer/contribution y destino nulo en contribuciones. No se leyeron filas de usuarios. [Cambio atómico f420eb5](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/f420eb5456705da81385f6623ebb67dfc4d2ce96) alinea el lector, añade regresión y actualiza su huella sin modificar App.js ni la APK. Resultado CI de esa revisión pendiente de confirmación al registrar. Integración comercial y activación quedan sujetas a autorización y recuperación privada; no desplegar ni modificar saldos.
