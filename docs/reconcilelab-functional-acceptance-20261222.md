# Aceptación funcional integrada — Moneda Mundial 2.0 LAB

## Alcance y bloqueo
La candidata independiente tiene App.js blob d812dbf5cda15534be034ce7501f1e4eab0fdc52 y package com.monedamundial.app.reconcilelab. DEMO_NETWORK_APPROVED=false, DEMO_RECEIPT_HISTORY_ENABLED=false y supabase=null. No habilitar estos valores, no introducir credenciales ni cambiar main. No hay prueba financiera interactiva posible en esta APK.

## Orden de aceptación offline (sin ejecutar)
1. Congelar revisión exacta y revisar código de puertas y pruebas. Obtener autorización específica de ejecución.
2. Generar evidencia sintética de la revisión y aprobar su digest por canal independiente. Ejecutar compilación manual autorizada y conservar procedencia, firma y hash.
3. Verificar paquete de entrega, firma y manifiesto. Ejecutar smoke de emulador en VM desechable aislada de red. Conservar evidencia del mismo hash instalado.
4. Capturar jerarquía UI y pantalla inicial; comprobar aviso de conexión desactivada, ausencia de campos de credenciales y controles financieros.
5. Detener y relanzar la misma aplicación en el emulador; repetir captura y revisar ausencia de información privada. No usar Samsung. Conservar dos capturas, sus hashes y registro de acciones revisados independientemente.
6. Usar review-reconcilelab-offline-ui.py con autorización manual y digests aprobados. La salida solo acredita contenido de capturas, no autenticidad ni ejecución de reinicio. Una discrepancia de accesibilidad requiere revisión, no aprobación automática.
7. Registrar resultado y pendientes. No publicar APK ni afirmar aceptación de funcionalidades financieras.

## Entrega de evidencia entre bloques (revisión estática)
La puerta nueva `scripts/proposals/build-from-full-evidence.manual.sh` enlaza la prevalidación completa (53 métodos Python, 73 pruebas JavaScript y ensayo contable aislado) con la compilación interna existente. Estos números describen la cobertura prevista, no resultados ejecutados.

- Congelar el SHA final antes de generar evidencia; cualquier commit posterior exige revisar y generar evidencia para la nueva revisión exacta. No reutilizar aprobaciones de otro SHA.
- Con autorización específica, ejecutar `run-full-synthetic-preflight.manual.sh` con imágenes locales confiables y conservar el directorio completo fuera del repositorio. Aprobar independientemente el SHA-256 del manifiesto superior `SHA256SUMS`; no confundir un digest calculado localmente con evidencia de procedencia.
- Con autorización de compilación, invocar `build-from-full-evidence.manual.sh MWD_FULL_EVIDENCE_ANDROID_BUILD_AUTHORIZED <revision> <salida-nueva> <evidencia-completa> <digest-superior-aprobado>`. El puente verifica ambos submanifiestos y entrega al compilador una copia privada del bloque financiero.
- El paquete interno conserva el submanifiesto financiero, no toda la evidencia Android. Retener por separado el directorio completo aprobado, el registro de compilación, ambos digests y la revisión. El verificador de entrega recibe el digest **financiero**, no el digest superior.
- La integridad interna del paquete no autentica por sí sola el binario. Antes de inspección y emulador, obtener por un canal independiente los digests del APK y del certificado del firmante, junto con la procedencia de la compilación y la lista de permisos revisada. No aprobar a partir de los valores contenidos únicamente en el propio paquete.
- Los dos archivos de recuperación se integraron en la candidata y se sincronizaron los controles de evidencia para 73 pruebas JavaScript y 53 métodos Python. La revisión de código no constituye ejecución de pruebas. Antes de congelar el SHA final, verificar todas las referencias fijadas y obtener autorización específica.

## Matriz de aceptación futura conectada (no ejecutable con la candidata actual)
ID | Escenario sintético | Resultado esperado
---|---|---
F01 | Inicio de sesión válido en cuenta A | Identidad verificada antes de presentar saldo
F02 | Cierre de sesión y acceso B | No se muestran datos de A
F03 | Respuesta antigua tras cerrar y reabrir sesión | Se descarta por revisión de cuenta
F04 | Error o espera agotada al actualizar | Saldo, historial y rol no verificados se ocultan
F05 | Transferencia ficticia A a B | Débito y crédito exactos, sin saldo disponible negativo
F06 | Doble confirmación/reintento | Una operación económica para la misma clave
F07 | Respuesta perdida después de confirmación | Recuperación mediante consulta de la misma operación
F08 | Monto inválido o fondos insuficientes | Sin cambios contables
F09 | Transferencia reservada | No gastar saldo reservado
F10 | Cotización Coin/Digital expirada | Sin conversión ejecutada
F11 | Cambio de monto después de cotizar | Invalida cotización anterior
F12 | Conversión confirmada con respuesta perdida | Recuperación del mismo identificador, sin duplicación
F13 | Reconciliación inconsistente | Bloqueo, no mostrar éxito ni saldo confirmado
F14 | Historial de cuenta ajena | Sin datos ajenos
F15 | Recibos no aprobados | No presentar recibo como verificado
F16 | Creación/revisión de retiro ficticio | Referencia coherente, sin dinero real
F17 | Cancelación de retiro pendiente | Liberación única de reserva, estado reconciliado
F18 | Acceso directo a función privilegiada por usuario normal | Denegado por servidor
F19 | Reinicio tras operación pendiente | Recuperación sin envío automático de nueva operación
F20 | Interrupción/red caída | Estado explícito de incertidumbre, sin duplicación

Estos escenarios son criterios propuestos, no pruebas ejecutables ni resultados. Requieren candidata distinta revisada, cliente de pruebas, dos cuentas sintéticas y PostgreSQL/servidor desechable, además de autorización específica. Nunca utilizar saldos, cuentas, infraestructura o dispositivos reales. La habilitación de recibos necesita revisión y autorización aparte. Los resultados de PostgreSQL local no sustituyen pruebas de autenticación/RLS del servidor aislado.
