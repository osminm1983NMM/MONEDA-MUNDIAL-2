# Inventario único de candidatos de seguridad DEMO — 30/11/2026

## Alcance y evidencia

Se verificaron por lectura de GitHub seis blobs exactos y 20 nombres públicos distintos, sin solapamiento entre grupos. Este inventario une evidencia existente, no constituye una migración ni un nuevo ensayo conjunto de los 20 cuerpos. No repetir pruebas aprobadas sin cambio material; validar interacción entre los dos paquetes en una réplica completa antes de promoción.

| Bloque | Evidencia verificada | Estado |
|---|---|---|
| 13 funciones de sesión | [CI 46431457534](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46431457534) | success |
| Restauración de funciones después de COMMIT | [CI 46432919936](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46432919936) | success, fixture |
| 13 funciones y políticas de seis tablas | [CI 46434102048](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46434102048) | success, fixture |
| 4 funciones de vencimiento | [CI 46444154639](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46444154639) y [46444614358](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46444614358) | success |
| 3 funciones administrativas | [CI 46447335585](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46447335585) | success |
| Integración de siete administrativas | [CI 46448054913](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46448054913) | success, fixture |

## Inventario de funciones

### Protección de sesión comercial (1)

[Fuente](../scripts/proposals/demo-merchant-cancel-session-rehearsal.sql) — blob `0ae7fc20a7af311f08b4ee2bdcfce499ae3ced95`

- `mwd_cancel_payment_request_demo`

### Recuperación financiera (4)

[Fuente](../scripts/proposals/demo-recovery-session-rehearsal.sql) — blob `6a9bc3a444c261f1c17d7538dc29a2800ec91deb`

- `mwd_conversion_reconcile_demo`
- `mwd_conversion_wallet_demo`
- `mwd_operation_status_demo`
- `mwd_pending_recipient_check_demo`

### Sesión de retiros (3)

[Fuente](../scripts/proposals/demo-pickup-live-session-rehearsal.sql) — blob `d67ce76452e8018b48c72ea5f8e7d2bce2e2e11f`

- `mwd_pickup_cancel_demo`
- `mwd_pickup_create_demo`
- `mwd_pickup_my_orders_demo`

### Lecturas con sesión vigente (5)

[Fuente](../scripts/proposals/demo-final-session-reads-rehearsal.sql) — blob `11837aa4e7d5304c606f513eae4b09aa2de1a263`

- `mwd_agent_my_scope_demo`
- `mwd_get_payment_request_demo`
- `mwd_history_demo`
- `mwd_quote_international_demo`
- `mwd_world_countries_demo`

### Vencimiento de códigos (4)

[Fuente](../scripts/proposals/demo-pickup-expiry-clock-rehearsal.sql) — blob `302ba7005a7e8a63f6b3f42718886c3969e6494f`

- `mwd_owner_cancel_pickup_code_demo`
- `mwd_owner_issue_pickup_code_demo`
- `mwd_owner_mock_beneficiary_check_demo`
- `mwd_owner_try_pickup_code_demo`

### Consistencia administrativa (3)

[Fuente](../scripts/proposals/demo-partner-concurrency-rehearsal.sql) — blob `c941a07242a1654439872fdef9ce72956a31d015`

- `mwd_owner_agent_access_demo`
- `mwd_owner_assign_payout_design_demo`
- `mwd_owner_partner_set_status_demo`

## Controles previos existentes

- [18 firmas: preflight de sesión y retiros](../scripts/proposals/demo-session-and-pickup-install-preflight.sql), 18/18 coincidencias en DEMO en comprobación anterior.
- Tres funciones administrativas adicionales tienen huellas originales en su propuesta: requieren comprobación en ventana autorizada junto con las otras firmas. No sumar controles a los resultados históricos ni declararlos ejecutados hoy.
- [PR 159, preflight de tablas](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/blob/2eeacc8530469255c8c82aa5e7d99458f1ee097d/scripts/proposals/demo-session-install-table-preflight.sql), blob 56385355031a4e56871d0234f1080312a9a90c3e: seis relaciones, diez políticas de línea base; 6/6 previamente registrado en PR. Revalidar únicamente al instalar o ante deriva.
- [PR 154](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/pull/154): restauración de los 13 cuerpos. No equivale a copia restaurable de base completa.
- [PR 156](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/pull/156): revocación de sesión sintética y segunda cuenta, rollback transaccional y restauración. No certifica HTTPS/JWT auténtico.
- [Puerta de promoción para retiros](DEMO-PICKUP-EXPIRY-RELEASE-GATE-20261130.md): respaldo, autorización, ventana, rollback y controles posteriores.

## Bloqueos para cierre técnico de DEMO

1. Respaldo privado completo y restauración comprobada, autorización explícita para instalación y destino DEMO; no crear infraestructura de pago por inferencia.
2. Preparar ensayo de promoción en réplica completa y validar la interacción de los dos paquetes (20 cuerpos), políticas, helper y dependencias; no fusionar PR 160 ni sustituir la APK congelada.
3. Conciliar tres pagos comerciales históricos sin inferir asociaciones; no instalar candidato de vínculo de pago que exige cero pagos históricos ni quitar guard vigente. El candidato privado de expiración de conversión se mantiene separado y pendiente de promoción. No alterar saldos ni historial.
4. Validar por HTTPS con dos cuentas sintéticas existentes y sesiones reales en estación privada; no compartir contraseñas ni tokens. Diferencial físico U2–U5 de candidata exacta únicamente cuando sea requerido; no repetir U1.
5. Protección de contraseñas filtradas: confirmar disponibilidad y decisión de configuración. No modificar plan ni configuración sin autorización.
6. Producción, proveedores, regulación y fondos reales quedan fuera de esta aceptación DEMO; mantener deshabilitados.

Estado: todos los seis blobs coinciden y 20 nombres únicos inventariados; los ensayos de grupos constan como aprobados. No afirmar 20/20 validados simultáneamente, instalación completada, respaldo verificado, aceptación física o certificación independiente.
