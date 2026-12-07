# Matriz de aceptación funcional — Moneda Mundial LAB
Fecha: 2026-12-07. Estado: PREPARADA, NO EJECUTADA.
Candidato exacto: 369906a3bf2dc35e48f0f488f3089538cc909379.
APK SHA-256: 22bbdc66d844c4518c3613f0140087a016756728be8eed2cc7fd8726baa79bd7.
[Entrega y procedencia](demo-apk-delivery-20261207.md).

La ejecución #4 verificó compilación, integridad y apertura de ambos modos en emulador API 35 y retorno al selector después de cierre forzado. El script smoke-unified-lab.py NO autentica usuarios ni realiza transferencias. No confundir el resultado con la aceptación funcional.

## Precondiciones
- Autorización explícita para cada bloque de pruebas; identificar entorno DEMO y cuentas A/B de prueba. No usar credenciales reales de producción ni publicar contraseñas, códigos, capturas con datos de usuarios o identificadores completos.
- Conservar APK exacto y datos de cualquier instalación existente. Si Android rechaza firma/actualización, detenerse; no borrar datos ni desinstalar automáticamente.
- Registrar balances total, reservado y disponible de A y B y movimientos iniciales de forma privada. Usar cantidades ficticias pequeñas y acordadas; no suponer que las cuentas existentes tienen 10,000 MWD.
- Para cada caso guardar estado PASS/FAIL/BLOCKED/NOT_RUN, hora, versión, observación redactada y referencias privadas. Todos los casos comienzan NOT_RUN.

## Matriz de casos
| ID | Acción futura autorizada | Criterio de aceptación |
|---|---|---|
| UI01 | Instalar y abrir APK exacto en Samsung | Selector con advertencia SIN DINERO REAL y ambos modos; sin cierre inesperado. |
| UI02 | Abrir DEMO, regresar al selector según flujo disponible, abrir LAB financiero | Modos separados; LAB financiero de consulta, sin ejecución de dinero real. |
| AUTH01 | Iniciar sesión A y actualizar saldo e historial | Identidad correcta; saldo total, reservado y disponible coherentes; historial propio. |
| AUTH02 | Cerrar A, iniciar B y actualizar | No se muestran saldo, historial, reservas o referencias de A; verificar B antes de habilitar operaciones. |
| AUTH03 | Contraseña inválida, cancelar recuperación | Mensaje seguro; sin revelar datos de terceros ni mantener sesión equivocada. No cambiar contraseña existente sin permiso separado. |
| SYNC01 | Consultar sin conexión y recuperar conexión | Aviso de saldo no verificado/desactualizado; impedir nuevas operaciones con saldo no verificado; refrescar correctamente al volver. |
| TR01 | Enviar cantidad ficticia pequeña A→B | Un único movimiento lógico; importes de débito/crédito y cualquier cargo explícito reconciliados con contrato DEMO; disponible=total-reservado. |
| TR02 | Probar monto inválido, saldo insuficiente, código inválido | Rechazo sin movimiento, reserva o cargo adicional. |
| TR03 | Reintentar referencia de operación ambigua solo en entorno aislado | Reconciliar referencia original; nunca crear segundo débito por el mismo intento; no generar incertidumbre deliberadamente en entorno compartido. |
| HIST01 | Ver Mis movimientos de A y B después de TR01 | Dirección enviada/recibida, importe y fecha correctos; sin movimientos de otra cuenta. |
| ACC01 | Mi cuenta / recibir | Identificador correcto; no muestra contraseña. |
| CON01 | Registrar aportación ficticia pequeña | Débito y movimiento de aportación coherentes; no recarga ni cobro real. |
| RES01 | Consultar Reservas MWD de prueba | Solo lectura, información de la propia cuenta, saldo disponible coherente, sin crear/cancelar reserva desde pantalla de consulta. |
| QUOTE01 | Cotizar remesa internacional DEMO | Importe, moneda y cargos claramente simulados; no desembolso. |
| PICK01 | Crear y cancelar orden ficticia Honduras | Dentro de límites declarados (1–1000 MWD, hasta 5 nuevas órdenes/hora/cuenta, 24 h); reconciliar balance y estado; sin retiro real. No saturar límites en entorno compartido. |
| PICK02 | Consultar Mis retiros ficticios desde B | Solo órdenes propias; sin códigos de A. |
| SWAP01 | Consultar saldos Coin/Digital, solicitar cotización y confirmar pequeña conversión autorizada | Simulador sin precio de mercado ni respaldo real; cambios reconciliados según cotización y contrato; no doble ejecución. |
| PRIV01 | Cambiar sesión mientras una consulta está pendiente (solo escenario controlado) | Respuesta tardía no se muestra en la nueva cuenta. |
| ADMIN01 | Consultar Administración con cuenta normal | No concede facultades administrativas ni acceso a datos ajenos; autorización efectiva del servidor requerida. |
| REC01 | Revisar recuperación de datos | Bloque independiente con autorización y destino aislado; seguir checklist de recuperación, nunca restaurar sobre origen. |

## Criterio de cierre
Detener mutaciones ante fallo de aislamiento, saldo no reconciliado, duplicación, destino incorrecto o efecto real. Documentar sin datos privados y conservar versión original. Cualquier arreglo de código exige nuevo candidato y validación propia. No promover a producción por aprobación DEMO. No se han ejecutado casos, alterado cuentas ni modificado el APK mediante este documento.
