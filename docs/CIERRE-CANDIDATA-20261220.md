# Cierre técnico integrado — candidata 20/12/2026

Estado: BORRADOR, NO CERTIFICADO, NO APTO PARA INSTALACIÓN OPERATIVA.

Base main: 061400167e629440a5b8647d685ab21fea72503c.
Revisión de código: e29d02d315463745bf0b7a2d1fe6d615d0c463cf.
Android: com.monedamundial.app.reconcilelab. Sin asociación EAS anterior.

## Alcance
- Privacidad de cuenta y respuestas obsoletas, referencias persistentes de transferencias, conversiones y órdenes de retiro, separación de saldo reservado/disponible, límites de lecturas y almacenamiento cifrado de autenticación.
- La candidata no reemplaza la APK instalada ni integra automáticamente las demás ramas históricas.
- DEMO_NETWORK_APPROVED=false: no crear el cliente ni montar la aplicación conectada por defecto. El código conserva una referencia histórica al DEMO alojado; un paquete Android distinto no constituye aislamiento del servidor.
- El servidor sigue siendo responsable de identidad, propiedad, atomicidad, idempotencia, reservas, comisiones y revocación. Los controles móviles no prueban esas garantías.

## Puertas de salida (pendientes, no ejecutadas)
1. Revisar estáticamente la candidata exacta, incluidos callbacks antiguos, sesiones, almacenamiento, errores terminales y referencias pendientes entre dispositivos.
2. Verificar contrato de RPC, políticas y restauración privada en entorno aislado autorizado; no usar fondos ni credenciales reales. Resolver conflictos entre ramas sin fusión masiva.
3. Con autorización expresa, ejecutar validaciones aisladas de cantidades, saldos, reservas, estados terminales, idempotencia, dos cuentas, cambio de sesión, interrupciones y latencia. Mantener los fallos visibles; no repetir sin cambio material.
4. Con autorización, verificar instalación de dependencias desde lockfile, compatibilidad Expo SDK 54, compilación y firma Android con identidad independiente, SHA-256 y prueba de apertura.
5. Revisar el origen HTTPS dedicado y autorización del servidor de laboratorio (no publicar el servicio loopback). Solo después preparar una revisión habilitada, explícitamente distinta de esta candidata; revisar administración, recuperación de contraseña y autenticación reforzada antes de aceptar.
6. Aceptación física del binario exacto, recuperación integral y autorización legal/operativa separada antes de cualquier dinero real.

No se han ejecutado nuevas pruebas, compilaciones, migraciones ni despliegues en esta sesión. No fusionar main, instalar ni habilitar la conexión sin las correspondientes puertas de aprobación.
