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
