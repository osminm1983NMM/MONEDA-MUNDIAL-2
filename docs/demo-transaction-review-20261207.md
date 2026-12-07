# Revisión estática de transacciones y privacidad — 2026-12-07
Estado: revisión de cliente, no ejecución de pruebas ni certificación del servidor.
Candidato congelado: 369906a3bf2dc35e48f0f488f3089538cc909379.
Fuente: [App.js exacto](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/blob/369906a3bf2dc35e48f0f488f3089538cc909379/App.js).
Complementa [matriz de aceptación](demo-functional-acceptance-20261207.md).

## Controles observados
- Líneas 235–318 y 433–481: invalidación de sesión, tokens y referencias de operaciones; limpieza de datos al cambiar usuario.
- Líneas 484–560: refreshAccount consulta billetera, historial y rol; rechaza respuestas fuera de la revisión vigente, identidad incorrecta y saldo inválido; ante fallo oculta datos.
- Líneas 632–686 y 711–838: referencia por cuenta persistida antes de ejecutar; consulta del estado en reintentos; coincidencia de tipo, importe y destino; no descarta una referencia ante error ambiguo.
- Líneas 842–875: validación de importe, código, saldo disponible y confirmación ligada a sesión.
- Líneas 894–1040: conversión guarda cotización pendiente antes de confirmar; mantiene referencia ante respuesta ambigua; ignora respuestas obsoletas con barreras de sesión/privacidad.
- Líneas 1458–1475: interfaz de administración restringe registro de socios al rol owner. Esto no demuestra permisos efectivos del servidor.

## Hallazgos a resolver mediante aceptación o candidato posterior
T01 — Consistencia temporal de lectura. refreshAccount usa tres consultas paralelas independientes (líneas 491–504). Identidad verificada no equivale a una instantánea atómica. No se demuestra que saldo e historial representen el mismo instante cuando hay movimientos concurrentes. Prioridad: reconciliar en entorno aislado; evaluar una RPC transaccional de lectura versionada si el contrato del servidor no ofrece una instantánea común. No cambiar cliente ni esquema hasta conocer contrato, permisos y efecto sobre reservas. Referencia SYNC01/HIST01/TR01.
T02 — Presentación y validación de cotización recuperada. requestSwapQuote lee JSON local y verifica usuario y formato de quoteId (líneas 928–941), pero no valida exhaustivamente los demás campos ni vuelve a sincronizar el importe/origen del formulario con la cotización recuperada. Confirmación usa quoteId, no importe editable. No se ha demostrado cobro incorrecto ni bypass de servidor. Propuesta: contrato estricto de cotización, mostrar claramente origen/importe de referencia recuperada, no reemplazarla hasta reconciliar su estado, y verificar propiedad y resultado en servidor. Referencia SWAP01/TR03.
T03 — Dependencia de autorización e idempotencia del servidor. Controles de cliente y referencias locales no prueban atomicidad, RLS, exclusividad de referencias ni ausencia de doble débito. Verificar políticas y contratos RPC en entorno autorizado antes de cualquier promoción. No ejecutar operaciones ni consultar datos reales en este bloque.

## Disposición
No modificar el APK validado ni la rama de compilación. Los hallazgos T01–T03 son riesgos/preguntas de aceptación, no fallos reproducidos. Priorizar conciliación e aislamiento en pruebas autorizadas; cualquier corrección requiere nuevo candidato, revisión y nueva compilación. No se realizaron pruebas ni cambios de saldos, credenciales o base de datos.
