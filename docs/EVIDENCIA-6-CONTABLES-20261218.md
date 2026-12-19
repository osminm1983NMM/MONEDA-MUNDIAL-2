# Evidencia contable aislada — 18 diciembre 2026 (ET)
Revisión de los tres archivos de prueba: 629776ea0787bfd252189534a7006bd80a55cf96.
Ejecución aprobada: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/50422709153
Commit ejecutado: 9bf1c5787754aa9cf1558955a9e42b193fba0e2a. La comparación con la candidata de prueba contiene solo el workflow adicional.
PostgreSQL 17.12, base mwd_accounting_report_fixture, network=none, socket_only=true.
Registro comprobado: PASS baseline; PASS quote identity mismatch; PASS duplicate quote; PASS orphan journal; PASS unbalanced journal; PASS empty conversion evidence; Fixture cleanup exit=0.
Primera ejecución 50422636818: seis PASS, fallo de limpieza; segunda ejecución: éxito completo.
Total acumulado de escenarios distintos en esta candidata: 27 locales + 6 contables sintéticos = 33. No sumar los reintentos.
## Alcance
Se verificó la reacción de un informe SQL ante datos sintéticos; no se ejecutaron RPC reales, ni se verificó el esquema activo, ni RLS, concurrencia, atomicidad o el saldo de un usuario. No se tocó Supabase, main ni la app instalada. Mantener las conversiones y recuperación de contraseña bloqueadas según sus puertas de activación.
## Puerta siguiente
Reutilizar el replay histórico del esquema DEMO en una rama de validación independiente, con revisión exacta de los archivos y base desechable, y ejecutar los gates funcionales y de concurrencia ya existentes solo bajo nueva autorización. Registrar cualquier incompatibilidad de esquema con la candidata; no interpretar una prueba histórica como validación actual. Después, revisar compatibilidad del APK y aceptación física. El cierre de DEMO no autoriza fondos reales.
