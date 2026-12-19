# Evidencia de validación local aislada — 27 pruebas

Fecha: 2026-12-18 (hora de Nueva York).
Revisión de código evaluada: 1a863772bf87a5a622fc7c9d78bc62fcc6e3c78c.
Autorización: ejecución de las 27 pruebas técnicas aisladas, sin modificar Supabase, saldos ni aplicación instalada.

## Resultado observado
Node v22.16.0, TAP, 27 pruebas, 27 aprobadas, 0 fallidas, 0 canceladas, 0 omitidas.
- demo-account-journal-closure.test.cjs: 13/13.
- demo-closure-journals.test.cjs: 9/9.
- demo-password-recovery.test.cjs: 5/5.

## Método
Se extrajeron exclusivamente los siete módulos y tres suites de la revisión indicada, comprobando sus hashes de blob. Se ejecutaron en un directorio temporal, con entorno de proceso reducido, sin dependencias externas ni credenciales. Docker no estaba disponible; en su lugar se usó seccomp para denegar socket, connect, sendto y sendmmsg, y se verificó que la creación de un socket AF_INET era rechazada antes de ejecutar Node.

Resumen TAP observado:
```text
NETWORK BLOCK VERIFIED: AF_INET socket denied by seccomp
Node: v22.16.0
1..27
# tests 27
# suites 0
# pass 27
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 129.848174
```

## Alcance de la aprobación
Los resultados acreditan únicamente las comprobaciones de lógica local con adaptadores simulados. No prueban el cifrado nativo de SecureStore, el servidor, la conciliación contable, el funcionamiento de la interfaz, la recuperación de contraseña real ni un APK.

## Siguiente puerta de cierre
Conciliación e integridad del servidor en fixture desechable, revisión de paridad funcional, compilación Android y aceptación física del binario exacto. Mantener las conversiones y el flujo de recuperación de contraseña deshabilitados hasta validar sus condiciones de activación. No se modificaron Supabase, los saldos, la app instalada ni main. Este registro de evidencia no es una certificación de entrega.
