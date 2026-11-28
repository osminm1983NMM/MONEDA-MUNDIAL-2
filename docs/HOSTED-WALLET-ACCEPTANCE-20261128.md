# Aceptación HTTPS de billetera LAB — 28 noviembre 2026

## Alcance
El punto congelado 1ff2ee651bb480f594991d1b220f49ce21e8b9c6 no se modifica. La rama dev/hosted-wallet-acceptance-20261128 agrega una herramienta manual de comprobación. No crea cuentas, no siembra datos, no escribe en el diario ni utiliza fondos reales. La prueba offline [46164043535](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46164043535) verificó 413/413 pruebas para 3d98ce852457a184276891c5325d1044606e7e5f, incluido rechazo de ejecución sin autorización. No demuestra aceptación HTTPS real.

## Condiciones previas
- Operador autoriza expresamente el proyecto LAB independiente y las dos cuentas sintéticas A/B ya enroladas; nunca las cuentas DEMO compartidas ni producción.
- Los dos snapshots deben provenir de wallet-acceptance-fixture.cjs, con el mismo exportedAt UTC exacto. A: DIGITAL_TEST 700, COIN_TEST 300 y una conversión confirmada; B: DIGITAL_TEST 100, COIN_TEST 0 y ninguna conversión. Valores en unidades menores ficticias, no dólares.
- Verificar por separado procedencia del snapshot, manifiesto, asociación privada A/B y barreras de entorno antes de ejecutar; el cliente no recibe el manifiesto y por tanto no lo certifica.
- Estación privada Node 22 con dependencias del lockfile. Inyectar desde almacenamiento privado las variables MWD_LAB_PUBLISHABLE_KEY, MWD_LAB_A_EMAIL, MWD_LAB_A_PASSWORD, MWD_LAB_B_EMAIL, MWD_LAB_B_PASSWORD, MWD_LAB_WALLET_EXPORTED_AT. No guardar secretos en Git, chat, capturas o logs. No usar claves privilegiadas.
- Solo cuando se autorice la comprobación, establecer MWD_CONFIRM_HOSTED_WALLET_PROOF=YES_AUTHORIZED_SYNTHETIC_ONLY y ejecutar node scripts/verify-hosted-wallet-proof.cjs. No ejecutar en CI con credenciales.

## Resultado exigido
1. Petición anónima denegada.
2. Dos sesiones con identidades distintas; coincidencia íntegra de ambos snapshots con fixture y fecha aprobados.
3. Cerrar A; A pierde acceso y B conserva su snapshot exacto.
4. Cerrar B; ambos tokens quedan sin acceso.
5. Cerrar todas las sesiones adquiridas incluso ante fallo. Registrar únicamente resultado, revisión, fecha y código genérico. Un fallo de red no acredita revocación.
6. Aceptación física posterior en la APK congelada: cuenta propia, aviso de saldo no vivo, fecha de snapshot, cierre de sesión y ausencia de datos residuales. No repetir pruebas previas sin necesidad.

No habilitar, reemplazar ni corregir snapshots alojados por inferencia. Si faltan datos o el resultado es negativo, detener aceptación y revisar con el titular. Esta prueba no valida reservas, emisión, precio comercial ni liquidación de dinero real.

## Evidencia y transporte del ejecutor
- [CI 46164176658](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46164176658): 416/416, sin fallos, cancelaciones, omisiones ni TODO, revisión 03934aafb1049b3c2c4f46ce9f1d94a6af59c8c5. La revocación independiente se comprobó con dependencias simuladas.
- Se prepara una comprobación integral offline del ejecutor con cliente de cartera real y transporte/Auth inyectados; se limita el transporte al origen LAB fijo, con rechazo de redirecciones. [CI 46164538860](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46164538860): 417/417 aprobadas, revisión 092778eaeb9df4d73bde38e0472f281dd95310b7, sin fallos, cancelaciones, omisiones ni TODO. El paso de negativa sin autorización y la comprobación de archivos rastreados también pasaron. No valida SDK Auth real, credenciales, TLS de la red ni autorización remota. No se conectó al proyecto alojado.

## Cierre de preparación offline
Comparación contra 1ff2ee651bb480f594991d1b220f49ce21e8b9c6: solo cuatro archivos nuevos de herramienta, pruebas, workflow y documentación. Sin cambios de código móvil, SQL alojado ni servidor financiero. Conservar el punto congelado. Presentar revisión en borrador para el complemento de aceptación; no fusionar automáticamente. El próximo hito de esta herramienta es la ejecución autorizada de HTTPS con las identidades sintéticas y el snapshot ya verificado, no más simulaciones equivalentes.

## Auditoría alojada de solo lectura — 28 noviembre 2026
Proyecto LAB independiente, PostgreSQL 17, estado ACTIVE_HEALTHY. Consultas administrativas BEGIN READ ONLY, sin datos personales ni cambios de estado. Se confirma una fila de barrera sandbox, fondos y despacho deshabilitados. Dos snapshots, dos bindings activos, fecha común y un manifiesto común de tres eventos; ambos portfolios coinciden íntegramente con los dos fixtures del job 141041122781 y ambos manifiestos coinciden con el digest sintético esperado. Trigger de inmutabilidad presente y habilitado. No se ha certificado la asociación A/B individual mediante sesiones reales.
- Siete tablas del esquema financiero: RLS habilitada y forzada en las siete, cero con permiso de lectura por columna para anon, cero con permisos de escritura por tabla/columna para authenticated. Tres RPC públicas mwd_lab_* con SECURITY INVOKER, cero ejecutables por anon y tres por authenticated.
- Dos órdenes y dos proyecciones, ambas pendientes de financiación, cero eventos y cero asientos en el ledger alojado de remesas. Cero discrepancias estado/importes entre proyección y ledger, cero órdenes sin proyección y cero proyecciones sin binding activo. No inferir pruebas de contabilización efectivas de un diario vacío; esas pruebas corresponden al PostgreSQL desechable.
- Cero funciones internas multi_create, multi_apply y hosted_register_synthetic_order ejecutables por anon, authenticated o service_role.
- Advisor de seguridad: una advertencia auth_leaked_password_protection; protección contra contraseñas filtradas desactivada. Referencia de remediación https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection . No cambiar configuración ni contratar servicios sin autorización.
- Pendiente aceptación HTTPS con las dos cuentas y aceptación física; las consultas administrativas no ejercitan sesiones JWT ni revocación real. No guardar identidades, tokens o contraseñas en Git. Sin cambios en base de datos ni producción.

## Comprobación negativa efectiva de RLS en el LAB alojado — 28 noviembre 2026
Transacción BEGIN READ ONLY con comprobación previa de la barrera sandbox y de ausencia de colisión del UUID sintético de sesión. Cambio temporal a ROLE authenticated y claims simulados de una identidad de fixture existente, sin utilizar una sesión válida ni emitir JWT, sin registrar identificadores privados. Resultado explícito PASS y transaction_read_only=on. Sesión inexistente: helper has_live_session false, RPC de billetera y ambas órdenes devuelven null, lectura directa de snapshots y proyecciones sin filas. Lectura del diario privado denegada por permisos. Identidad anónima y sesión malformada: helper false y ambas clases de RPC sin datos. RESET ROLE y ROLLBACK. No se crearon sesiones, no se cambiaron datos, ni se ejercitó el gateway HTTPS. El acceso positivo con sesión válida, aislamiento entre sesiones válidas y revocación tras logout real permanecen pendientes. No repetir pruebas equivalentes sin defecto concreto.

## Aceptación histórica y alcance diferencial de la candidata unificada
- [PR 139](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/pull/139) registra evidencia física del titular del 27 noviembre: consultas propias de remesas A/B, denegación cruzada en ambas direcciones, snapshots de billetera distintos y diagnóstico visible de revocación de B para remesa y billetera. Es evidencia histórica de interfaz de la candidata independiente ecda7753937bd7284d9cc2c6f98a8a5616f5b3b5, no captura independiente de tráfico ni aceptación de la revisión unificada.
- Comparación directa de blobs ecda7753 frente a ec1477da: digital-coin-portfolio-client.cjs idéntico (46d70e661f1d253b48dfdbaa3d4cb5ff26fc10e1); order-status-client.cjs diferente por tratamiento explícito de 403 alojado como AUTH_REQUIRED; hosted-lab-entry.jsx diferente por barrera de sesión compartida, limpieza de ambos paneles y rechazo de respuestas tardías. La comparación de ramas diverge, por lo que no usar el diff desde ancestro común como prueba de identidad de archivos.
- En la candidata unificada no repetir instalación, movimientos DEMO ordinarios ni todas las consultas históricas. Priorizar selector tras reinicio, cancelación de cotización y autenticación DEMO aún no acreditada en esa revisión, y una comprobación diferencial de LAB: cuenta propia y ausencia de datos residuales al cerrar sesión. El ejecutor HTTPS manual sigue pendiente de acceso autorizado; comprobar revocación independiente de A/B y continuidad B tras cierre A, sin afirmar que la evidencia histórica acredita ese escenario completo.
- No cambiar la APK congelada, configuración alojada, datos, dinero real ni rama principal. No se ejecutó una nueva prueba física o HTTPS en esta revisión documental.
