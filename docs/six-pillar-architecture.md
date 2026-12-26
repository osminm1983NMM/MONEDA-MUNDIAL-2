# Moneda Mundial 2.0 — arquitectura de seis pilares

Prioridad: remesas EE. UU.–Honduras. Los módulos Digital, Coin Wins, Pay, Nexus e Intelligence evolucionan en paralelo sin bloquear remesas.

| Módulo | Contrato inicial | Límite |
|---|---|---|
| Remesas | cotización, confirmación, estado | liquidación regulada pendiente |
| Digital | saldo y conversión DEMO | sin promesa de reservas reales |
| Coin Wins | cotización simulada | sin emisión real |
| Pay | alias, intención, confirmación | resolución verificada en servidor pendiente |
| Nexus | compromiso revocable, solicitud, aportes | sin débitos automáticos |
| Intelligence | escenario, recomendación, explicación | solo lectura; no autoriza pagos |

## Invariantes
Importes enteros en unidades menores; moneda explícita; identificador idempotente por operación; autorización y validación del lado servidor; auditoría sin secretos. Nexus no comparte saldos privados entre miembros. Intelligence recibe datos mínimos autorizados y devuelve propuestas, nunca instrucciones ejecutables directamente. Cualquier pago pasa por confirmación y controles financieros existentes.

## Entregables siguientes
1. Contratos DEMO Nexus e Intelligence sin acceso a datos reales.
2. Adaptadores aislados Pay y remesas; conservar flujos existentes.
3. Revisión contable y de seguridad; pruebas únicamente bajo autorización.

No desplegar, modificar main, Supabase activo, saldos ni aplicación instalada. Diseño preliminar, no validado.
