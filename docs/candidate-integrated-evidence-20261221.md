# Evidencia de validación integrada — 2026-12-21

Ejecución: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/50853335099
Job: 156955821619. Conclusión: success (17:04:25 UTC).
Commit de workflow: 1850a1fdfe53de20cce2fce93d44ed8286b28331.
Checkout validado: 3a03038e695189315ac5bd06d2b8015d41bb7048.
Fuente JavaScript: 54e8bfe4953022024da5f2345dfd8714b3200aa4.

## Resultados confirmados en logs
- 60 pruebas, 60 aprobadas, 0 fallidas, 0 canceladas, 0 omitidas, 0 todo.
- Conciliación de filas sintéticas: 12 controles aprobados en estado inicial y restaurado.
- Replay contable de transferencia sintética aprobado antes y después de restauración.
- Dos inserciones duplicadas rechazadas por restricciones de unicidad.
- Control negativo: discrepancia intencional de reserva detectada; error esperado RESERVATION_RECONCILIATION_NOT_READY; restauración verificada.
- Resultado final: PASS del bloque sintético integrado.

Artefacto candidate-integrated-synthetic-evidence, ID 17460132222; vencimiento reportado por GitHub: 2027-01-04 17:04:22 UTC. Se verificaron los logs y metadatos; no se descargó el ZIP.

## Alcance y siguiente puerta
El commit posterior dcfb3ec813808fabf61d9a7164f1e1c102be2af2 refuerza los controles de evidencia del runner; ese cambio no fue ejecutado en esta corrida. No se declara aprobado el nuevo runner por extrapolación.
La validación no prueba RPC reales, RLS funcional, concurrencia, servidor conectado ni APK. La siguiente etapa requiere autorización de compilación independiente, inspección binaria y emulador aislado. No modificar main, Supabase, saldos ni aplicación física.
