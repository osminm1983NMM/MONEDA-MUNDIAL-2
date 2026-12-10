# Aceptación física diferencial Android — 10 diciembre 2026

## Identidad y alcance
- Revisión visible en Samsung: b39639f5c8ed9b7c6e3b9dcb47bf0c55599208a1 (2.0.0, LAB unificado).
- [Compilación interna 48666358075](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48666358075): success, firma de desarrollo y comprobaciones de manifiesto/arquitecturas aprobadas.
- [Aceptación nativa offline 48667815195](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48667815195): success; mismo APK, hash comprobado, emulador API 35, entrada a ambos modos y selector tras reinicio. [Artefacto interno 16466765586](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48667815195/artifacts/16466765586), ZIP SHA-256 d444e977afaecce3e41a90921208643567a8acf2719652de8965880f25c5d5c3; retención de siete días. No se ha calculado independientemente el hash de los bytes instalados en el teléfono.
- Validación aislada acumulada: 251 controles Node y 15 escenarios de recuperación; [ejecución inicial 48665973636](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48665973636) con un fallo de aserción obsoleta y [repetición acotada 48666112544](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48666112544) success después de corregir esa aserción. No representa una única ejecución integral completamente verde.

## Evidencia física aportada por el titular
| Control | Resultado observado |
| --- | --- |
| Selector DEMO/LAB e instalación Samsung | Aprobado visualmente |
| Acceso DEMO y cambio entre dos cuentas | Aprobado visualmente |
| Transferencia ficticia entre cuentas | Débito y crédito de 10 MWD; misma referencia y fecha; decremento exacto de saldo emisor; cero reservado; comisión indicada cero |
| LAB financiero cuenta A | Autenticación y consulta propia visibles |
| Billetera A | Digital 700, Coin 300, cero reservado, captura contable 2026-11-27T19:00:37.821Z, no saldo vivo |
| Conversión A | Historial muestra conversión confirmada Digital 200 a Coin 300; no nueva conversión |
| Remesa A | Financiación pendiente; principal USD 100, comisión USD 1.50, total USD 101.50, destino HNL 2500; sin liquidación |
| Revocación A | Diagnóstico de aplicación APROBADO para remesa y billetera; regreso a login, sin datos contables visibles |

Las capturas del titular son evidencia de interfaz; no se adjuntan a GitHub ni se registran correos, referencias individuales, identificadores de billetera, secretos o tokens. No afirmar conciliación administrativa de la transferencia nueva ni independencia simultánea de dos sesiones por la evidencia de interfaz. No se requiere repetir estos escenarios para esta revisión sin motivo material.

## Frentes paralelos de cierre
1. **Android:** conservar candidata exacta. Pendiente aceptación física de recuperación PKCE, operaciones diferenciales no observadas, segunda cuenta LAB y aislamiento cruzado. No ejecutar nuevas pruebas sin autorización. Se observó texto «Servicio de pruebas no conectado» al dejar identificador vacío, aunque la consulta propia funcionó luego. En la fuente de la candidata, remittance-status-host.js publica selectionRequired y remittance-status-panel.js contempla un mensaje de selección; la discrepancia visual merece revisión focalizada del artefacto/estado, no diagnóstico de caída de red ni cambio especulativo. No recompilar por rutina.
2. **Servidor DEMO:** conservar propuestas de sesión, conciliación de conversión y vencimientos con sus guardas aisladas. Consultar matriz DEMO-CANDIDATE-INTEGRATION-20261203.md y preflight/dependencias del 10/12. Bloqueo de promoción: respaldo privado completo y vigente, restauración independiente verificable, preflight actualizado y autorización expresa. Saldo inicial no verificado independientemente y comercio histórico no conciliado; no inferir vínculos ni instalar candidatos.
3. **LAB financiero:** consulta propia A y diagnóstico de revocación A observados. Falta comprobar aislamiento cruzado vigente de A/B, continuidad de B tras revocar A y revocación B según protocolo privado. Sin crear remesas o snapshots ni cambiar fondos, ledger, permisos o cuentas. La consulta histórica no equivale a conversiones o remesas operativas.
4. **Producto público:** objetivo de un solo cliente con autenticación integrada y servicios habilitados por permisos. Mantener entornos DEMO/LAB separados internamente, no reutilizar cuentas ni datos sintéticos como saldos de producción. Pendientes integración operativa, proveedor regulado, cumplimiento, controles contables, seguridad de producción y aceptación. No habilitar dinero real ni publicar el APK de desarrollo.

## Límites de esta intervención
Registro de evidencia ya obtenida y revisión estática de fuentes/documentos. No se hicieron nuevas pruebas, compilaciones, consultas de datos alojados ni modificaciones de código ejecutable o base de datos. No fusionar a main. Este documento actualiza el alcance físico de esta candidata, no aprueba todas las funciones de la aplicación ni sustituye la verificación de respaldo.
