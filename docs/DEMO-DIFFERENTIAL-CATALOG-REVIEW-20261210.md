# Revisión diferencial del servidor DEMO — 10 diciembre 2026

Consulta histórica de catálogo exclusivamente READ ONLY, sin RPC de negocio ni datos de clientes. Auditoría inicial 0d18501b0a16238d7016b4dbaf1ada8d571a8e24; actualización de clasificación 034c665c9abde3d3c855876f99bc2f2f4266818d. Esta actualización documental no ejecuta nuevamente la auditoría ni certifica el catálogo actual.

## Resultado reconciliado

En la última ejecución registrada: 21/21 definiciones reconocidas, 21/21 atributos evaluados coincidentes y 10/10 tablas privadas sin privilegios directos de tabla/columna para anon/authenticated según el control. Ocho definiciones equivalentes a la propuesta de sesión en la comparación textual acotada, dos diferencias explícitas de SQLSTATE y once definiciones de baseline histórico. El campo all_catalog_entries_recognized pasó; candidate_equivalence_complete permaneció false. Este último exige que todas las 21 entradas pertenezcan a recognized_equivalent, incluyendo helpers y propuestas de vencimiento, por lo que no debe emplearse como única puerta de promoción. deployment_authorized, recovery_verified y commercial_settlement_covered permanecen false.

## Inventario mínimo diferencial

| Grupo | Cantidad | Definiciones | Decisión provisional |
| --- | ---: | --- | --- |
| Sesión equivalente | 8 | conversion_reconcile, conversion_wallet, agent_my_scope, operation_status, pending_recipient_check, pickup_cancel, pickup_create, pickup_my_orders | No reinstalar. |
| Contrato SQLSTATE comercial | 2 | cancel_payment_request, get_payment_request | Mantener guard vigente; revisar consumidores antes de cambiar P0001 por 42501. |
| Sesión pendiente | 3 | history, quote_international, world_countries | Propuesta diferencial desechable preparada, no ejecutada. |
| Vencimiento de retiro administrativo | 4 | owner_cancel_pickup_code, owner_issue_pickup_code, owner_mock_beneficiary_check, owner_try_pickup_code | Conservar propuesta de vencimiento y reversión ya ensayadas; revisar dependencias antes de promover. |
| Vencimiento final de conversión | 1 | conversion_confirm | Conservar corrección aislada y reversión ya ensayadas; no instalar. |
| Helpers de baseline | 3 | assert_owner, has_live_reservation_session_v1, ensure_demo_balances | No reemplazar por el solo hecho de ser históricos. |

Nombres abreviados en esta tabla; firmas completas y huellas en scripts/audit/demo-integrated-differential-catalog-20261210.sql. Los ocho cambios de sesión pendientes de revisión o promoción (3 sesión, 4 retiro, 1 conversión) no son las ocho funciones de sesión ya equivalentes. El acceso directo RLS y las cinco tablas de catálogo privadas constituyen propuestas separadas; no están cubiertos por una aprobación de las 21 funciones.

### Comparación textual realizada anteriormente

- conversion_reconcile y conversion_wallet: equivalencia textual tras normalización acotada del terminador y del guard.
- agent_my_scope: bcd6253b056fff31c18b93ae6f57c2d5, coincide con candidato salvo terminador exterior.
- operation_status: fd5eb609aa52c5f42184efcb79b58b07; pending_recipient_check: 12afee4156524b6d9a83753f9cbbe5dc; pickup_cancel: 11addc85b40170dbb8a2a62a272ef747; pickup_create: b649918222ed28ed9e6ffb96f8d780b2; pickup_my_orders: 1958ad6ebc4a181458f8f66a65a9a4fc. La comparación posterior confirmó igualdad textual al normalizar exclusivamente mayúsculas del guard de sesión y terminador exterior, no equivalencia semántica demostrada por prueba funcional alojada.
- cancel_payment_request: 820c445f167fd01bd515d3bd514d8862; get_payment_request: 587a2fac2325c34f250fe1364b2a7150. Igualdad textual tras normalización acotada de encabezado/terminador y exclusión deliberada de SQLSTATE del candidato. Conservan guard, pero rechazo con P0001 en lugar de 42501. No decidir el cambio solo por la huella.
- App.js raíz no contiene los dos nombres RPC comerciales literales según revisión anterior. No prueba ausencia de consumidores indirectos, externos, otros archivos o versiones del cliente. No modificar contrato comercial ni clasificación histórica sin revisión.

## Dependencias y orden de promoción

1. Conservar las ocho funciones equivalentes y los tres helpers; no ejecutar indiscriminadamente el DDL conjunto ni su reversión completa.
2. Revisar el ensayo diferencial de tres RPC: scripts/proposals/run-session-remaining-three.manual.sh, cuatro archivos SQL fijados. Requiere autorización y entorno PG17 aislado; no ejecutado. Historial mantiene clasificación comercial histórica, sin backfill.
3. Mantener corrección de vencimiento de cuatro RPC de retiro y una de conversión como unidades independientes, con sus guardas y reversiones. Las reversiones históricas están limitadas al fixture; no son scripts de restauración alojada.
4. Revisar cobertura RLS de lecturas/escrituras directas y catálogo como cambios independientes, sin ampliar privilegios ni modificar roles gestionados. No reemplazar el helper original.
5. Antes de promover cualquier cambio: recuperar respaldo privado completo y vigente, comprobar restauración independiente, actualizar preflight exacto inmediatamente antes de la ventana autorizada, aprobar alcance y reversión específicos. No asumir que la copia histórica cubre la transferencia física posterior del 10/12. Conservar originales y copias cifradas. Véase DEMO-RECOVERY-RUNBOOK-20261202.md.
6. Sin recuperación y autorización, STOP. Sin liquidación comercial conciliada ni contrato de errores, mantener ese bloque diferido. No habilitar dinero real.

Esta actualización reconcilia evidencia existente; no se ejecutaron nuevas pruebas, consultas alojadas, migraciones, cambios de permisos ni compilaciones. Main y APK permanecen intactos.
