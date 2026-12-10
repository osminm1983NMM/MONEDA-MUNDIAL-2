# Cierre diferencial de seguridad y recuperación — 10 diciembre 2026

## Evidencia aprobada, no repetir sin cambio material
- [Recuperación, 15/15](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48600622972), job 149345485244, cero fallos. El otro job de esta ejecución no instaló PostgreSQL 17; queda sustituido por el siguiente ensayo aprobado.
- [PostgreSQL 17 aislado](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48600786583), job 149346203251, success: controles estructurales, sesiones, escrituras y estados de cuenta sintéticos; ROLLBACK y comprobación de restauración aprobados. Sin conexión con base alojada.
- [Exportación Android](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48600986395), job 149347036675, success: generación de fuente revisada, dependencias bloqueadas y exportación Expo Android (672 módulos). No es una APK.
- [Compilación candidata](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/e21895898f7e5664dad90cae7e8a7b60c5413b07): workflow de APK y emulador, construido a partir de las mismas fuentes revisadas. Resultado aún no confirmado al registrar. No distribuir artefacto interno.

## Límites y siguientes puertas
- Las propuestas de base de datos fueron ensayadas en una instancia temporal sintética, no migradas a Supabase. Antes de una migración alojada: revisión de deriva del esquema, respaldo recuperable y autorización independiente.
- Las pruebas de recuperación son simuladas; la exportación no certifica entrega de correo, comportamiento del SDK real ni privacidad física.
- Antes de instalar una APK candidata: verificar emulador, hash, procedencia y compatibilidad de firma con la APK instalada; no borrar datos ni desinstalar para forzar actualización.
- No repetir transferencias conciliadas. La aceptación física diferencial requiere recuperación real de cuenta DEMO existente, aislamiento entre cuentas, acceso LAB financiero de solo lectura y verificación de privacidad.
- Producción, dinero real, tiendas y migraciones alojadas permanecen fuera del alcance.

## Referencia de actualización Android verificada — 10 diciembre 2026
- Artefacto previo 16426125321, run 48585494858, revisión f777a1230c1956cd6abea480422ef819e8865f36. ZIP descargado y SHA-256 recalculado localmente: `8c7013373359a99fd82cafa2d1db53bb1e42cc2d08aba2f95ba29022c4b23bdf`, coincide con GitHub.
- APK extraído en memoria, SHA-256 recalculado: `dc6cbad5f3dc7a368f3ad30d146c4078ad41c78bc12e2a30b9f1b4540290933e`, coincide con SHA256SUMS.
- Certificado DER extraído del bloque de firma v2 del APK y huella SHA-256 recalculada: `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`, coincide con el informe de apksigner incluido. Firma v2 aprobada en CI; la extracción local de certificado no sustituye una verificación criptográfica completa mediante apksigner.
- La nueva candidata debe tener certificado compatible y package idéntico; verificar ambos binarios y la versión instalada antes de actualización. La huella de la instalación física todavía no se leyó del teléfono.
- [Compilación corregida 48602668178](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48602668178): adaptador Expo 54.0.28 / tar 8.0.2 y prebuild aprobados; APK en ejecución al consultar. No instalar ni borrar datos hasta completar puertas de entrega.

- Comparador offline `scripts/audit/compare-demo-android-candidate.py` (blob `8dde3f984eec698b271cd2aa83e9926be61494c6`): se ejecutó una copia local cuyo hash Git coincide exactamente con el repositorio. La inspección del ZIP anterior aprobó revisión, huella ZIP/APK, evidencia de emulador y certificado. Tres controles negativos rechazaron digest ZIP erróneo, revisión incorrecta y run incorrecto. La comparación con la nueva candidata queda pendiente de su artefacto final. No se ha verificado la firma instalada en el teléfono ni se ha instalado nada.

## Aceptación física diferencial: arranque y recuperación (pendiente)
Revisión estática de App.js (blob 2c450009fd29cc81361a59a454af2cb7db3eeba3), transformación 6fc29a031484939e9ccab25805489591cec411ea y marcador 195a64bffb8d55e1ce3888068841766da930c864:
- El SDK usa PKCE y detectSessionInUrl=false; el intercambio manual persiste y relee el marcador antes de invocar exchangeCodeForSession.
- El arranque espera la lectura del marcador para habilitar datos privados. La entrega de Linking.getInitialURL y los eventos del SDK son asíncronos e independientes. La simulación aprobada no certifica su orden real en Android.
- Al recibir un evento PASSWORD_RECOVERY sin el intercambio manual validado, el código no habilita el formulario, pero el evento por sí solo no establece un marcador persistente. No se ha demostrado que tal evento independiente sea alcanzable con la configuración actual; tratar cualquier aparición como fallo de aceptación, no como vulnerabilidad confirmada.
- Caso físico A: con una sesión DEMO existente, abrir un enlace de recuperación desde correo con la aplicación detenida. Confirmar que no se muestran datos financieros de una sesión de recuperación, que el formulario pertenece a la cuenta prevista y que la nueva contraseña requiere inicio de sesión fresco.
- Caso físico B: interrumpir la aplicación durante la recuperación, después de que se haya recibido el enlace. Al reabrir, comprobar que el acceso financiero permanece bloqueado si el intercambio ya ocurrió, y que la salida segura permite iniciar sesión nuevamente sin borrar datos.
- Caso físico C: cambiar a la segunda cuenta DEMO tras salida segura. Verificar ausencia de saldo, historial y confirmaciones residuales de la primera cuenta. No realizar nuevas transferencias.
- No capturar ni publicar enlaces PKCE, códigos, correos, contraseñas o tokens. Registrar únicamente revisión visible, resultado y descripción no sensible. No forzar desinstalación si las firmas no coinciden.

## Comparación binaria de la nueva candidata (artefacto interno, no distribuir)
- Run 48602668178, revisión 146152d37eb422485de3f7f39ce5da413f8a6f15, artefacto interno 16433191828. ZIP SHA-256 recalculado: 2589e18692ee52896d5066feecc48de92510bcc46cd9c9050d9161c21c6a4afb, coincide con metadatos GitHub.
- APK SHA-256 recalculado: 1c41ff31f9860fc17bdc0d80a408dbbb7f8b076ad96e63a4c957b011fdf5dd36, coincide con manifiesto del artefacto.
- Certificados DER extraídos de ambas APK v2: idénticos byte por byte, SHA-256 fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c. La verificación criptográfica de firma v2 consta en ambos informes CI.
- Package com.monedamundial.unifiedlab, versionCode 1 y versionName 2.0.0 coinciden en ambos informes. No certifica que el teléfono tenga ese mismo certificado ni que su instalador acepte la actualización.
- APK compilada y verificada en CI; falta concluir emulador y verificar el artefacto final antes de cualquier entrega. No instalar el artefacto interno.

## Cierre de emulador y publicación de candidata CI — 10 diciembre 2026
- Run [48602668178](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48602668178): jobs apk 149353122137 y smoke 149358094261 concluyeron success. Registro del emulador API 35 a las 17:28:39 UTC: PASS de pantallas de entrada de ambos modos y restablecimiento del selector después de force-stop; SHA256SUMS aprobado para la APK exacta y revisión verificada.
- El log confirma publicación del [artefacto CI 16433801654](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48602668178/artifacts/16433801654), 25396817 bytes, SHA-256 ZIP `7b111bd782c9a6f9388e9f024b1f4fee22c33ff4842aa51c242efa95a56e6539`, coincidente con metadatos de GitHub. Expira 17 diciembre 2026 17:28:39 UTC. No confundir con artefacto interno 16433191828. El paso de carga aparece skipped en el resumen del job, pero el log explícito confirma carga y el artefacto existe.
- La verificación de la descarga final fuera de CI y la firma de la instalación física siguen pendientes. No autoriza distribución ni migración alojada. No repetir emulador, compilación ni transferencias aprobadas sin cambio material.

## Verificación independiente de los ZIP finales y firmas v2 — 10 diciembre 2026
- Descargados desde GitHub los artefactos 16426125321 (anterior) y 16433801654 (candidata final). CRC ZIP, ausencia de nombres duplicados, SHA-256 ZIP y APK, revisión, evidencia de emulador y paquete/versiones según informe de ambos: aprobados.
- SHA-256 de ZIP final `7b111bd782c9a6f9388e9f024b1f4fee22c33ff4842aa51c242efa95a56e6539`; SHA-256 APK final `1c41ff31f9860fc17bdc0d80a408dbbb7f8b076ad96e63a4c957b011fdf5dd36`. Coinciden con metadatos y manifiesto.
- Verificación independiente mediante Python cryptography: firma RSA PKCS#1 v1.5 SHA-256 (algoritmo v2 0x0103), correspondencia clave pública DER y certificado, y digest de contenido APK v2 por bloques de 1 MiB (incluida corrección de offset EOCD) aprobados en ambas APK. Certificados DER idénticos byte por byte, huella `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`. El primer intento del analizador rechazó un campo vacío adicional; se corrigió el análisis para admitir exclusivamente campos extra vacíos y se verificaron ambas firmas. Este control acotado complementa, no sustituye, apksigner oficial de CI.
- Ambas APK son de desarrollo (Android Debug), exclusivamente LAB/DEMO. Pendiente comprobar el certificado del APK instalado físicamente, sin borrar ni reinstalar datos, y ejecutar aceptación diferencial cuando el propietario la solicite. Sin nuevos movimientos financieros, sin cambios en Supabase ni distribución.

## Preflight de instalación física sin modificación — 10 diciembre 2026
- Nuevo verificador `scripts/audit/check-installed-demo-android.py`, blob `4289dfe2ce685941cd0582fd666025e50af0299c`, commit `8aa7b2b4e85b42b76ea4b87eeb28baf8c4b49ad7`. Sintaxis Python aprobada y 3/3 controles simulados: coincidencia de firmas, rechazo de certificado ajeno, rechazo de APK alterada antes de acceder a ADB. No se ejecutaron pruebas de la aplicación ni del teléfono.
- Desde Ubuntu, con Python 3.9+, adb y apksigner oficial de Android SDK disponibles, un único dispositivo autorizado y la APK extraída del artefacto CI final: `python3 scripts/audit/check-installed-demo-android.py /ruta/MonedaMundial-LAB-Unificado.apk` (usar `--apksigner /ruta/apksigner` si no está en PATH). Lee únicamente pm path y copia temporal de APK instalada; no lee datos privados, no instala, no desinstala. Borra copias temporales. Comparación de firma no sustituye comprobación de versión ni aceptación física. Si STOP, no forzar actualización. Desactivar depuración USB cuando termine.
- Bloqueador actual: sin acceso ADB al dispositivo real en esta sesión. Mantener candidata exclusiva LAB; no avanzar migración alojada ni distribución. Pendiente de deriva del esquema, respaldo recuperable y autorización específica para Supabase.
