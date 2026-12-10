# Moneda Mundial 2.0 — cierre técnico diferencial, 10 diciembre 2026

Estado: APK interno aceptado dentro del alcance físico registrado; integración posterior en borrador, no desplegada. Esta matriz sustituye estados de planificación anteriores únicamente en los bloques enumerados. No es autorización de ejecución, publicación ni uso de dinero real.

## Evidencia y congelación
- APK de revisión b39639f5c8ed9b7c6e3b9dcb47bf0c55599208a1, CI 48666358075 y aceptación nativa 48667815195. Evidencia física: docs/ANDROID-INTEGRATED-PHYSICAL-ACCEPTANCE-20261210.md; comprobación de bytes del artefacto: docs/ANDROID-APK-CONVERSION-CONTRACT-20261210.md. No se verificó el hash de los bytes instalados en el teléfono.
- Comparación de árboles completos entre esa revisión APK y 341b1b7012a6218292e0831f6f2c28be453fc1fc: 17 rutas añadidas, cero rutas previamente existentes modificadas/eliminadas. Incluye documentación, propuestas, fixtures, auditoría y workflow de aceptación nativa. No recompilar por esos cambios. El alcance de esta comparación termina en esa revisión.
- Auditoría DEMO diferencial 034c665c9abde3d3c855876f99bc2f4266818d: 21/21 definiciones reconocidas (8 equivalentes al candidato de sesión, 2 con diferencia de SQLSTATE, 11 baseline histórico); 10/10 tablas privadas cumplen control de ausencia de privilegios cliente. No afirmar 21 correcciones instaladas ni seguridad integral.

## Puertas de cierre, en orden de dependencia
| Bloque | Estado verificable | Acción siguiente / condición |
| --- | --- | --- |
| APK / transferencia / consultas A | Aceptación parcial ya registrada | No repetir; pendientes específicos PKCE, LAB B y aislamiento cruzado, con autorización y dispositivo. |
| Tres RPC de sesión restantes | Propuesta y fixture preparados | Ejecutar una sola vez el ensayo diferencial autorizado; comparar salidas, revocación, metadatos y reversión. |
| Navegación LAB / sesión / lecturas integradas | Cuatro módulos y cuatro suites sintéticas preparados | Validación aislada autorizada; revisar fallos antes de decidir integración. No se ha incorporado al APK. |
| Conversión y retiro administrativo / acceso directo RLS | Ensayos históricos y propuestas existentes | No repetir sin cambio material. Revisar respaldo y aprobación de promoción; no aplicar DDL. |
| Recuperación DEMO | Custodia cifrada histórica y restauración parcial registradas, vigencia y restauración integral no certificadas | Titular verifica copia vigente completa y recuperación independiente compatible, sin compartir secretos; panel y procedimiento en docs/DEMO-RECOVERY-RUNBOOK-20261202.md. |
| Una cuenta pública | Arquitectura propuesta, sin enlace efectivo entre proyectos | Mantener LAB/DEMO separados; resolver contrato de identidad, alta y autorizaciones servidor; no unir por correo ni reenviar tokens. |
| Liquidación comercial, proveedor, activos y producción | Dependencias no cerradas | Resolver autorización del proveedor y revisión regulatoria, contable, custodia y seguridad. Sin dinero real. |

## Validación acotada preparada
- scripts/proposals/run-session-remaining-three.manual.sh (blob 3e7d07bce765467b49b24e92083bcc77d9f426e4): requiere PG17 ya disponible localmente; sin red externa, solo fixture; espera servidor definitivo, plazo para ensayo SQL, eliminación del contenedor y volúmenes al salir. Cuatro SQL fijados por huella. No ejecutado.
- scripts/proposals/run-customer-navigation.manual.sh (blob c16ba9fb4d00359cf4e0fe49f025e2769c9f1eea): requiere Node22 ya disponible localmente; sin red, contenedor no privilegiado, montaje de 16 archivos fijados de solo lectura. Cuatro suites. No ejecutado. Ninguno requiere respaldo ni credenciales alojadas.
- No se ha verificado disponibilidad de imágenes Docker ni ejecutado los scripts. El respaldo real no se puede validar mediante estos ensayos. El conector no permite restauración completa alojada.
- Evitar añadir más módulos de la misma fase o nuevos ensayos redundantes hasta obtener evidencia de estas dos validaciones, salvo defecto concreto. No cambiar main, APK ni Supabase por esta matriz.
