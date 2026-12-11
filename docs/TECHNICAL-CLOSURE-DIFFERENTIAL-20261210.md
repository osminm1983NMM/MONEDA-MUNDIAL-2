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

## Resultado autorizado — 10 diciembre 2026, 19:00 EST (11 diciembre 00:00 UTC)

El titular autorizó expresamente ambos bloques aislados, sin modificar Supabase ni la aplicación instalada. [CI 48677661098](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48677661098), workflow commit dd25ff06e39005b557615d93c7a41fc05bf3f42e, checkout exacto 58a4ef2d6b51af6848ccdeb340505fc2172c06f0. Ambos trabajos completed/success, verificados mediante sus logs. Sustituye los estados pendientes de ejecución de los dos ensayos descritos arriba, no los de despliegue o recuperación.

- navigation, job 149619868185: 17/17 pruebas Node aprobadas, 0 fallos, 0 cancelaciones, 0 omisiones, 0 TODO; cuatro archivos de pruebas, 16 archivos fijados. Imagen sha256:a9d1a8d55c021ed343f07bf360b214da01a663c00e1ea1ab925e64b296611a31. Validó identidad sintética, aislamiento de resultados, denegación, cierre de sesión, reemplazo de cuenta, navegación y exclusión de producción.
- postgres, job 149619868662: PostgreSQL 17 desechable, imagen sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9. Los logs confirmaron PASS de sesiones activas, titularidad, costos exclusivos del propietario, sesiones inválidas y segunda cuenta independiente; ROLLBACK; PASS de catálogo original y datos preservados. No sumar mensajes PASS como número de pruebas.
- Ambas imágenes públicas se obtuvieron antes de iniciar los contenedores sin red. Sin credenciales alojadas, datos operativos, DDL en Supabase, cambios en main, APK, saldos o fondos reales. No confundir estos ensayos con autenticación real o recuperación integral. La navegación todavía no se ha incorporado a la aplicación.
- Siguiente puerta: integración controlada de la candidata y recuperación privada vigente antes de autorizar promoción de cambios alojados. No repetir estas pruebas sobre la misma revisión sin motivo material.

## Validación autorizada cliente-servidor — 10 diciembre 2026, 19:34 EST

[CI 48682701157](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48682701157), job 149637413916 completed/success, workflow commit 14304f1081b5a116e3637e03ec3ccf92d1bac135, checkout dc9e815e5ed149481e0b2a2c01c9670db78a5d45, ejecutor a24111289f6797f2fe42f8f0bebd4cae3cc341aa. Imagen Node 22 sha256:a9d1a8d55c021ed343f07bf360b214da01a663c00e1ea1ab925e64b296611a31, contenedor sin red, 17 archivos fijados y extraídos del catálogo Git. Logs: 13 pruebas, 13 aprobadas, 0 fallos, cancelaciones, omisiones o TODO. Incluye seis escenarios de integración cliente-gateway y siete HTTP. Verificadas consultas propias A/B, separación y revocación de cuentas, errores de ruta frente a remesa inexistente, dos idiomas, validación de permisos y respuestas, límites, cancelación y rechazo de escrituras y producción. Transporte Fetch en memoria con HTTPS representado por URL, no certificado TLS real ni servidor desplegado.

El titular autorizó las 13 pruebas nuevas, no instalación o cambios alojados. No se repitieron las 17 pruebas anteriores; 30 escenarios Node aprobados acumulados en dos revisiones y ejecuciones separadas, no una sola corrida integral. Continúa pendiente incorporar el cliente al APK candidato, configurar gateway autorizado con TLS y controles operativos, definir identidad única y acreditar recuperación integral vigente. No se modificó Supabase, APK instalado, main ni saldos. No habilitar dinero real.

## Validación autorizada del controlador móvil — 10 diciembre 2026, 19:40 EST

[CI 48683625852](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48683625852), job 149640607901 completed/success, workflow commit cebd235ebb68b35be68affc625785cc74d23869b, checkout 56464c0369515c830b3b355a3a76ae2276f6c807, ejecutor 76c9beaf4bee9ffe50eafa632c3a2a7b82de1e14. Imagen Node 22 sha256:a9d1a8d55c021ed343f07bf360b214da01a663c00e1ea1ab925e64b296611a31; siete blobs fijados y extraídos de Git, contenedor sin red, solo lectura y sin credenciales. Logs: 6 pruebas, 6 aprobadas, cero fallos, cancelaciones, omisiones o TODO. Validadas navegación de solo lectura, captura contable inmutable y fechada, cambio de cuenta con borrado de vistas, rechazo de acciones obsoletas, denegación tardía A sin afectar B, denegación vigente que limpia todas las vistas, cambio de remesa con cancelación y cierre de sesión durante verificación. Transporte sintético en memoria, no prueba física ni compilación Android.

El titular autorizó solo esta validación aislada. Se acumulan 36/36 escenarios Node aprobados en tres ejecuciones y revisiones separadas (17+13+6), además del ensayo PostgreSQL 17 aprobado por separado; no es una corrida integral de toda la aplicación. No se repitieron los 30 controles anteriores. El controlador móvil financial-sandbox/mobile/customer-gateway-host.cjs sigue sin conexión a la interfaz del APK: falta integración de ciclo de vida, configuración de gateway autorizado y comprobación física. No modificar Supabase, saldos, APK instalado o main; recuperación privada vigente e identidad única pendientes. Sin dinero real.
