# Cierre de candidata DEMO — 18 diciembre 2026

Base main: 061400167e629440a5b8647d685ab21fea72503c.
Rama de integración mínima: fix/main-account-read-fence-20261216.
Corte de preparación: 5327d93fa2455b9f4362fd2fd8601cf71c833652.

## Alcance y evidencia
- App candidata: almacenamiento cifrado de sesión, referencias duraderas de transferencia/aportación, conversión y retiro HN, y confirmaciones vinculadas a la sesión.
- 22 casos locales preparados: 13 en demo-account-journal-closure.test.cjs y 9 en demo-closure-journals.test.cjs. No ejecutados en este corte. No acreditan comportamiento nativo ni atomicidad de servidor.
- Evidencia histórica independiente: servidor sintético [49868679476](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/49868679476), APK offline [49862807872](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/49862807872), bundle conectado [49869619859](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/49869619859). No trasladar su resultado a esta candidata.
- La propuesta SQL de conciliación de conversión exige fixture PostgreSQL 17 marcado, comprueba el hash de definición y revierte todos los cambios. No es una migración de producción.

## Secuencia de aceptación (ejecución bajo autorización)
1. Congelar la revisión exacta y ejecutar `npm run test:closure:isolated` con Node 22; registrar resultados y errores, sin credenciales ni acceso al servidor. Corregir únicamente defectos encontrados.
2. En una base desechable restaurada y marcada, revisar la compatibilidad del esquema, ejecutar la propuesta rollback-only de integridad y sus casos pendientes (ambas direcciones, discrepancias, expiración, identidad, sesión revocada, balances y rollback). El SQL de propuesta por sí solo no incluye los casos funcionales. El informe agregado `scripts/audit/demo-integrated-accounting-cut-20261216.sql` solo se ejecuta con autorización en fixture o snapshot DEMO aprobado; NO_EVIDENCE y cualquier error son bloqueo, no aprobación.
3. Verificar contrato de RPC, unicidad/idempotencia concurrente y atomicidad de transferencias, aportaciones, conversiones, retiros y cancelaciones; conciliación por fila, apertura independiente y control de permisos. No habilitar CONVERSION_RECOVERY_VERIFIED hasta obtener evidencia efectiva del servidor objetivo y aprobación del cambio.
4. Reconciliar diferencial con la candidata histórica aceptada (PR 162/164), incluyendo privacidad en segundo plano, recuperación de contraseña, reservas y recibos. La rama mínima no demuestra paridad funcional. No fusionar ramas masivas ni sustituir la aplicación instalada.
5. Resolver dependencias reproducibles (lockfile revisado y coherente, versión Node/Expo), compilar Metro y luego APK identificada por commit, firma y SHA-256. No incluir credenciales privilegiadas. Para instalación paralela, usar identificador independiente aprobado; confirmar que la configuración de sesión y recuperación corresponde a ese identificador.
6. Aceptación física en Samsung del binario exacto: inicio de sesión, separación A/B, cierre y recuperación tras interrupción, saldos/historial y operaciones ficticias. Confirmar que la aplicación anterior sigue intacta.
7. Para LAB financiero conectado, sigue faltando entorno controlado y origen HTTPS aprobado. No exponer directamente el harness loopback. La aprobación de DEMO no implica que LAB conectado esté operativo.
8. Cerrar fase técnica solo con evidencia de todos los controles aplicables y sin regresiones. Dinero real, emisión de activos, proveedores y cumplimiento requieren autorización y fase operativa separadas.

## Restricciones
No se ejecutaron pruebas nuevas, SQL, despliegues, compilaciones, instalaciones ni cambios en main o Supabase en este corte. Las confirmaciones de conversión están bloqueadas intencionalmente. Los registros antiguos no deben eliminarse sin revisión. No declarar cierre técnico ni entrega certificada hasta completar las puertas anteriores.
