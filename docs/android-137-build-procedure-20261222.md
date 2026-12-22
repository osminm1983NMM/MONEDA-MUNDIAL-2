# Candidata Android LAB — procedimiento de 137 pruebas

Rama `draft/android-abi-gate-20261222`. El nuevo punto de entrada es `scripts/proposals/build-after-137.manual.py`; los scripts anteriores se conservan para reproducibilidad y no se consideran el procedimiento de entrega de esta candidata.

1. Congelar y revisar el commit definitivo. Preparar una VM desechable offline con las imágenes locales confiables Node 22 y PostgreSQL 17.
2. Con autorización para la revisión exacta, ejecutar `run-full-137-synthetic-preflight.manual.sh` con el token `MWD_FULL_137_SYNTHETIC_PREFLIGHT_AUTHORIZED`, commit, IDs de imágenes y directorio nuevo de evidencia. Deben pasar 64 comprobaciones Python y 73 JavaScript, además del ensayo contable aislado.
3. Revisar independientemente la procedencia y el contenido de la evidencia completa; comunicar el SHA-256 del manifiesto superior por un canal independiente. No confundir un hash generado localmente con aprobación.
4. Revisar y probar el nuevo punto de entrada antes de utilizarlo. Con autorización de compilación separada, ejecutar `python3 -I -B scripts/proposals/build-after-137.manual.py MWD_BUILD_AFTER_137_AUTHORIZED <revision> <salida-nueva> <evidencia> <sha256-aprobado>` en una VM de compilación desechable sin credenciales.
5. La salida contiene `package/` con el formato interno previo, `full-synthetic-evidence/` y el digest aprobado. Inspeccionar el mismo binario de `package/` con el verificador ABI actualizado, después realizar aceptación del emulador y finalmente una prueba física separada. No distribuir sin aprobación.

Estado: código preparado y registrado, sin ejecución de pruebas, compilación o instalación en este bloque. El nuevo punto de entrada aún necesita pruebas negativas propias (manifiesto alterado, ausencia de evidencia ABI, revisión incorrecta, resumen fallido). No constituye una barrera global: el script histórico todavía existe y no se debe usar para la entrega de esta candidata. No tocar main, Supabase, saldos o dispositivo físico.
