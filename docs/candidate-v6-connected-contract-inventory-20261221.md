# Inventario contractual de conexión — candidata V6
Fecha 2026-12-21. Revisión estática de la fuente 99544f75f5f33186ddeb20d37ca0f7575b8a8789, no ejecución ni inspección del servidor desplegado.

## Estado de aislamiento
App.js (d812dbf5cda15534be034ce7501f1e4eab0fdc52) mantiene DEMO_NETWORK_APPROVED=false, DEMO_RECEIPT_HISTORY_ENABLED=false y supabase=null. Retorna la pantalla desconectada antes de montar las funciones conectadas. No habilitar esas funciones en la V6 validada.
El runner contable histórico, blob 7828a8cf814ef343ebd1b6a3a5aaca1872d81b28, usa Docker --network none, filesystem de solo lectura, SQL sintético fijado por blob, PostgreSQL 17 temporal sin escucha TCP y socket Unix local. No conecta a un servidor financiero real. Repetición pendiente de autorización específica.

## Contratos que deben verificarse en una revisión conectada independiente
Inventario de 17 nombres RPC observados en App.js, candidate-receipt-reader.js y PartnerRegistryScreen.js; no afirma que existan en el servidor ni que sus permisos sean correctos.

| Grupo | RPC observadas | Criterio de aceptación propuesto |
|---|---|---|
| Lecturas de estado y saldo | mwd_operation_status_demo, mwd_conversion_wallet_demo, mwd_pickup_my_orders_demo, mwd_conversion_reconcile_demo | Sesión válida; identidad del actor; sin exposición cruzada; verificar semántica real y ausencia de efectos no esperados. |
| Transferencia y aportación | mwd_transfer_demo, mwd_contribute_demo | Idempotencia por solicitud y actor, rechazo de duplicados conflictivos, saldo suficiente, atomicidad, reconciliación. |
| Conversión | mwd_conversion_quote_demo, mwd_conversion_confirm_demo | Cotización vinculada al actor, vencimiento, importes enteros, confirmación única y recuperación de resultado incierto. |
| Retiro | mwd_pickup_create_demo, mwd_pickup_cancel_demo | Reserva y liberación atómicas, pertenencia del pedido, transiciones válidas, cancelación repetida sin doble crédito. |
| Historial opcional (deshabilitado) | mwd_history_receipts_v2_demo | Autorización independiente; recibos propios, integridad y paginación según contrato real. |
| Registro de socios | mwd_owner_partners_demo, mwd_owner_partner_locations_demo, mwd_owner_partner_audit_demo, mwd_owner_partner_save_demo, mwd_owner_partner_set_status_demo, mwd_owner_partner_location_save_demo | Exclusión de usuarios sin rol; identidad del propietario validada en servidor; registros de auditoría y cambios autorizados. |

Tres tablas leídas directamente: mwd_wallets, mwd_operations, mwd_admin_roles. Revisar políticas por actor y rol, especialmente con dos cuentas sintéticas y un tercero sin sesión. No considerar suficientes los filtros del cliente. Auth observado: getSession, onAuthStateChange, signUp, signInWithPassword, signOut. Revisar aislamiento de sesión y almacenamiento de tokens antes de habilitar. No se ha verificado MFA integrado.

## Puertas de aceptación
1. Renovar pruebas sintéticas 60 y controles contables con autorización específica.
2. Identificar un servidor de laboratorio separado, con datos ficticios y sin credenciales de producción. Revisar esquema, firmas RPC, grants, RLS y contratos mediante autorización separada; primero solo lectura.
3. Probar autorización negativa, integridad, concurrencia y recuperación con cuentas sintéticas. No usar saldos existentes ni dinero real.
4. Solo después de evidencia satisfactoria, preparar una candidata conectada nueva con configuración explícita de laboratorio; no reutilizar aceptación de binario V6 como evidencia de la nueva versión.
5. Validación física de V6 desconectada es independiente de la fase conectada y requiere aprobación separada.

Fuente: App.js blob d812dbf5cda15534be034ce7501f1e4eab0fdc52; candidate-receipt-reader.js a687d02f8bf83ffc47d50645d31b8f0db3c6084b; PartnerRegistryScreen.js c5fb5bc30550b835a9fb87bc2afdb3e49342687a; auth-storage.js 56c08654c79860615322084e3f6e64af11684263. No ejecución nueva, no conexión a Supabase, no modificación de saldos, main ni aplicación instalada.
