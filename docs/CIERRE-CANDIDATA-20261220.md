# Cierre técnico integrado — candidata 20/12/2026

Estado: BORRADOR, NO CERTIFICADO, NO APTO PARA INSTALACIÓN OPERATIVA.

Base main: 061400167e629440a5b8647d685ab21fea72503c.
Revisión congelada del código desconectado: d6ba285c28c0ce6a0537da947409d05ced2f096d. Los cambios documentales posteriores no modifican esta revisión funcional.
Android: com.monedamundial.app.reconcilelab. Sin asociación EAS anterior.

## Alcance
- Privacidad de cuenta y respuestas obsoletas, referencias persistentes de transferencias, conversiones y órdenes de retiro, separación de saldo reservado/disponible, límites de lecturas y almacenamiento cifrado de autenticación.
- La candidata no reemplaza la APK instalada ni integra automáticamente las demás ramas históricas.
- DEMO_NETWORK_APPROVED=false: no crear el cliente ni montar la aplicación conectada por defecto. El código ya no contiene el origen, la clave publicable ni el espacio de autenticación del DEMO alojado anterior; el cliente permanece nulo. Un paquete Android distinto no constituye aislamiento del servidor. El módulo de almacenamiento cifrado se conserva, pero deberá conectarse de nuevo en una futura revisión autorizada.
- El servidor sigue siendo responsable de identidad, propiedad, atomicidad, idempotencia, reservas, comisiones y revocación. Los controles móviles no prueban esas garantías.

## Puertas de salida (pendientes, no ejecutadas)
1. Revisar estáticamente la candidata exacta, incluidos callbacks antiguos, sesiones, almacenamiento, errores terminales y referencias pendientes entre dispositivos.
2. Verificar contrato de RPC, políticas y restauración privada en entorno aislado autorizado; no usar fondos ni credenciales reales. Resolver conflictos entre ramas sin fusión masiva.
3. Con autorización expresa, ejecutar validaciones aisladas de cantidades, saldos, reservas, estados terminales, idempotencia, dos cuentas, cambio de sesión, interrupciones y latencia. Mantener los fallos visibles; no repetir sin cambio material.
4. Con autorización, verificar instalación de dependencias desde lockfile, compatibilidad Expo SDK 54, compilación y firma Android con identidad independiente, SHA-256 y prueba de apertura.
5. Revisar el origen HTTPS dedicado y autorización del servidor de laboratorio (no publicar el servicio loopback). Solo después preparar una revisión habilitada, explícitamente distinta de esta candidata; revisar administración, recuperación de contraseña y autenticación reforzada antes de aceptar.
6. Aceptación física del binario exacto, recuperación integral y autorización legal/operativa separada antes de cualquier dinero real.

No se han ejecutado nuevas pruebas, compilaciones, migraciones ni despliegues en esta sesión. No fusionar main, instalar ni habilitar la conexión sin las correspondientes puertas de aprobación.

## Revisión de compatibilidad del 20/12
- Preflight manual de catálogos: scripts/proposals/candidate-server-contract.preflight.sql, revisión a487ee121df20c370156e53d3043ce025389c5af. Solo permite una base desechable autorizada con nombre y marcador específicos, utiliza una transacción de solo lectura y no llama RPC ni consulta filas de negocio.
- Cubre 16 denominaciones RPC financieras y administrativas, sus argumentos nominales, permisos de ejecución y ruta de búsqueda vacía cuando son SECURITY DEFINER; 12 columnas de tres tablas y sus permisos; RLS, prohibición de escritura directa y roles sin privilegios elevados. Los tipos de columnas exigidos son requisitos conservadores de la candidata, no un inventario certificado del servidor.
- El fixture conjunto histórico de noviembre (PR 156, ee291ddf8669c381ffe79782f9539fcd738c8b29) no contiene reserved_cents. No sustituir un saldo desconocido por cero ni modificar el esquema alojado para satisfacer la comprobación. Preparar y revisar una restauración aislada compatible con reservas y sus restricciones.
- Las 38 pruebas JavaScript están preparadas, no ejecutadas. El preflight SQL tampoco está ejecutado. Un resultado favorable de catálogos no prueba tipos de argumentos de todas las RPC, equivalencia de cuerpos, aislamiento efectivo, idempotencia, integridad contable ni revocación de sesiones.
- Las propuestas de PR 153 y 156 sirven como evidencia histórica de diseño, no como confirmación de despliegue ni de la candidata actual.
- Para avanzar al siguiente hito verificable se requiere autorización de las pruebas aisladas sobre una revisión exacta. Mantener separada la autorización de cualquier compilación, conexión alojada, migración o instalación.

## Conservación del historial de comprobantes
- Revisión 263bae485953546ded2d80435b81b7787c3dba02 recupera el lector histórico de recibos de la rama de integración de 7/12, con el límite y cancelación de la consulta de cuenta. El lector comprueba identidad, revisión de cuenta y token antes y después de la consulta; solo conserva los campos autorizados.
- DEMO_RECEIPT_HISTORY_ENABLED=false permanece independiente de DEMO_NETWORK_APPROVED=false. No interpretar transferencias sin clasificación como comprobantes verificados.
- Si se autoriza la activación futura, verificar firma, permisos, guardia de sesión y propiedad de mwd_history_receipts_v2_demo() además de los 16 RPC obligatorios del preflight; no activar ni degradar silenciosamente a historial ordinario ante un error de esta RPC. La comprobación opcional no está cubierta por el preflight actual.
- PR 166 añade un ensayo exclusivamente manual del historial, no una aprobación alojada. Reutilizar sus casos pertinentes antes de inventar suites duplicadas. Los 38 casos nuevos y la comprobación SQL continúan pendientes, y el lector adaptado requiere validación diferencial.

## Congelación de candidata y orden de validación

Revisión funcional de referencia: d6ba285c28c0ce6a0537da947409d05ced2f096d.
App.js (blob): 8e49df4f1a54246bf294183bf42228cdb24f0482.
El código conserva DEMO_NETWORK_APPROVED=false, DEMO_RECEIPT_HISTORY_ENABLED=false y cliente nulo.
La identidad Android sigue siendo com.monedamundial.app.reconcilelab.

| Bloque | Alcance | Estado |
| --- | --- | --- |
| A | 38 casos de validadores financieros y recuperación | 38/38 aprobados, ejecución local autorizada 20/12 |
| B | 8 casos históricos adaptados del lector de comprobantes | 8/8 aprobados, ejecución local autorizada 20/12 |
| C | Preflight de catálogos SQL: 16 RPC, 12 columnas, 3 tablas y permisos | Preparado, no ejecutado; requiere esquema aislado compatible |
| D | Pruebas funcionales de sesión, atomicidad e idempotencia con dos cuentas sintéticas | Pendientes; A/B/C no sustituyen estas pruebas |
| E | Compilación Android, firma, huella y aceptación física | Pendientes; APK no generada |
| F | Conexión a entorno controlado y habilitación de recibos | Bloqueadas; autorizaciones independientes |

Ejecución manual de A y B: en un checkout limpio de la rama draft/demo-account-refresh-reconcile-20261220 y únicamente después de autorización expresa, ejecutar:
    bash scripts/proposals/run-candidate-isolated-manual.sh MWD_ISOLATED_TESTS_AUTHORIZED <SHA exacto autorizado>

El marcador es una comprobación de intención del operador, no un mecanismo de autorización criptográfica. Registrar SHA, versión Node, salida TAP y código de retorno. No contar los ocho casos adaptados como ocho escenarios financieros nuevos. El ejecutor no instala dependencias ni invoca SQL, APK, API alojadas o migraciones. El aislamiento depende de usar las dos suites revisadas y un entorno desechable sin credenciales.

Los nuevos caminos de App.js de conciliación posterior a una mutación y de invalidación de proyecciones no son cubiertos de extremo a extremo por las 46 pruebas de módulos. El listado de retiros es acotado; si una orden ya no figura, se conserva su referencia, y la resolución operativa queda pendiente. Antes de habilitar la conexión es imprescindible verificar contrato de confirmación, lista y estado de las operaciones, retención de referencias, cierre/reapertura de sesión y fallos intermitentes en un entorno sintético integrado.

No aumentar alcance ni iniciar otra candidata hasta disponer de resultados de validación o de un defecto concreto. Los resultados históricos corresponden a otras revisiones y no certifican esta. No se ejecutó ninguna prueba en la preparación de este registro.

## Resultado de ejecución autorizada — 20/12/2026
El usuario autorizó expresamente las 46 pruebas aisladas sin modificar Supabase, saldos ni aplicación instalada.
- Revisión fuente d6ba285c28c0ce6a0537da947409d05ced2f096d.
- Git clone directo no disponible por resolución DNS. Los cuatro archivos se recuperaron mediante el conector GitHub y se reprodujeron localmente, verificando sus blobs con git hash-object antes de ejecutar. No se ejecutó el script de checkout completo.
- candidate-financial-guards.js: c5575ce77a49e34df8ff68f373fbb157a946d601
- candidate-receipt-reader.js: a687d02f8bf83ffc47d50645d31b8f0db3c6084b
- scripts/proposals/candidate-financial-guards.manual.test.cjs: 62624d6ec903789ca8d72c8b25a1b0ab471a5c00
- scripts/proposals/candidate-receipt-reader.manual.test.cjs: 874d469370a3408ef6b6d743af81c12fb2efdfff
- Node v22.16.0; entorno de proceso depurado con env -i; node --test --test-reporter=tap de ambas suites; código de salida 0.
- TAP: 46 tests, 46 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo; duración informada 173.629805 ms.
- 38 casos financieros y 8 históricos adaptados, no 46 escenarios nuevos respecto de todo el proyecto.
- El registro TAP completo fue entregado al usuario como archivo de texto. Este documento registra el resumen de ejecución, no un run de GitHub Actions.
- No se modificó código funcional, base alojada, fondos, APK ni se ejecutó preflight SQL. No constituye prueba integral de App.js, servidor o Android.
Siguiente puerta: restauración de esquema sintético compatible y verificación SQL/integrada, con autorización independiente; después compilación Android.
