# Cierre de laboratorio: vigencia de códigos de retiro DEMO

## Evidencia fijada

- Candidato SQL: blob 302ba7005a7e8a63f6b3f42718886c3969e6494f; cuatro cuerpos y once sustituciones de reloj. No modificar el candidato aprobado sin volver a validar el diferencial.
- [Reloj y concurrencia](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46444154639/job/141936907791): éxito, 42 líneas PASS (incluyen hitos de prueba).
- [Regresión residual](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46444614358/job/141938552300): éxito, 21 líneas PASS (incluyen inventario y resumen). Se reutilizó evidencia de reloj por identidad exacta del blob.
- [Preflight general](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46444614368): éxito. Commit de la regresión residual: edb0b104d708fc9fb91214a3fa54d9a3fd16a7c3.
- PR #160 permanece borrador, no fusionar con candidata Android ni main.

## Alcance y límites

PostgreSQL 17 desechable, esquema mínimo y autorización sintética. Reproducción observada bajo bloqueo del problema de hora de transacción y rechazo correcto con hora efectiva. Casos residuales verificados: intentos incorrectos, bloqueo en cinco, reintento inmutable, identidad previa, consumo único, denegación anónima y no propietario sintético. No es validación JWT real ni certificación del esquema alojado. No se ha aplicado migración, modificado APK ni movido dinero.

## Condiciones obligatorias para promoción DEMO compartida

1. Confirmar autorización específica, destino DEMO correcto (excluir LAB financiero y producción), responsable y ventana. Confirmar copia privada recuperable y restauración demostrada en réplica aislada. No publicar respaldo, datos ni claves.
2. Pausar solo emisión, verificación, consumo y cancelación en ventana autorizada; confirmar drenaje de transacciones. Si no existe pausa fiable, detener la promoción. No alterar estados de órdenes ni borrar históricos para preparar el despliegue.
3. Capturar definiciones exactas y ACL actuales en estación privada. Preflight read-only: comparar las cuatro huellas del candidato, propietario postgres, SECURITY DEFINER, search_path vacío, volatilidad v, ACL efectiva (anon denegado, authenticated permitido), dependencias y guard assert_owner vigente. Confirmar barrera de pagos reales deshabilitados. Cualquier deriva detiene la instalación. Los MD5 detectan cambios accidentales y no son autenticación criptográfica.
4. Preparar una migración versionada exclusiva para las cuatro definiciones verificadas; no ejecutar el script de ensayo alojado ni cambiar su marcador de aislamiento. Validar migración y reversión en réplica de esquema completo antes de instalar. Transacción atómica, timeout acotado de locks y sentencias, comprobar metadatos pre/post y conservar permisos originales. Fallo implica rollback de la transacción, no continuar parcialmente.
5. Después de eventual instalación autorizada: validar catálogo, guard, roles y barrera DEMO. Con cuentas sintéticas y acceso privado, comprobar rechazo de código vencido y un flujo válido mínimo; no repetir comprobaciones equivalentes aprobadas salvo deriva o cambio material. Confirmar ausencia de nuevos consumos tardíos y eventos duplicados. No registrar secretos en logs.
6. Reabrir solo tras aprobación de controles. Si falla después de COMMIT, mantener módulo pausado. Revisar reversión de las cuatro definiciones exclusivamente; no borrar operaciones ni modificar asientos. El cuerpo original presenta defecto de vencimiento conocido: no reabrir automáticamente tras revertir. Si hay impacto en datos, reconciliar de forma independiente antes de cualquier restauración completa.

## Estado

- [x] Corrección candidata exacta probada en fixture mínimo.
- [x] Regresión residual y preflight general aprobados.
- [ ] Respaldo y restauración verificados.
- [ ] Autorización y ventana de instalación.
- [ ] Migración y reversión versionadas ensayadas en réplica completa.
- [ ] Validación diferencial alojada y aceptación JWT real.
- [ ] Cierre de incidentes y actualización de registro de entrega.

La siguiente sección contiene los cuerpos originales reconstruidos del candidato aprobado, mediante sustitución inversa de las once llamadas de reloj. Son una referencia de revisión para reversión, NO un script autorizado de ejecución. Las huellas de catálogo deben coincidir antes de usarla; nunca sustituye un respaldo privado. 

```sql
CREATE OR REPLACE FUNCTION public.mwd_owner_cancel_pickup_code_demo(p_order_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid;v_sample mwd_remittance_demo_private.pickup_code_samples%rowtype;
begin
 v_actor:=mwd_remittance_demo_private.assert_owner();
 if p_order_id is null then raise exception 'Orden requerida' using errcode='22023'; end if;
 select c.* into v_sample from mwd_remittance_demo_private.orders o
 join mwd_remittance_demo_private.payout_assignments a on a.order_id=o.id
 join mwd_remittance_demo_private.pickup_code_samples c on c.assignment_id=a.id
 where o.id=p_order_id for update of c;
 if not found then raise exception 'No hay código de prueba' using errcode='22023'; end if;
 if v_sample.status='cancelled' then
    return jsonb_build_object('status','cancelled','already_processed',true,
     'real_payments_enabled',false,'redeemable',false); end if;
 if v_sample.status='active' and now()>=v_sample.expires_at then
    update mwd_remittance_demo_private.pickup_code_samples
    set status='expired',closed_at=now() where id=v_sample.id;
    insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
    values(v_sample.id,v_actor,'expired');
    return jsonb_build_object('status','expired','accepted',false,
     'real_payments_enabled',false,'redeemable',false);
 end if;
 if v_sample.status<>'active' then
    raise exception 'No se puede cancelar un código cerrado' using errcode='22023'; end if;
 update mwd_remittance_demo_private.pickup_code_samples
 set status='cancelled',closed_at=now() where id=v_sample.id;
 insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
 values(v_sample.id,v_actor,'cancelled');
 return jsonb_build_object('status','cancelled','real_payments_enabled',false,'redeemable',false);
end; $function$;

CREATE OR REPLACE FUNCTION public.mwd_owner_issue_pickup_code_demo(p_order_id uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_actor uuid;
 v_order mwd_remittance_demo_private.orders%rowtype;
 v_assignment mwd_remittance_demo_private.payout_assignments%rowtype;
 v_existing mwd_remittance_demo_private.pickup_code_samples%rowtype;
 v_id uuid;
 v_token text;
begin
 v_actor:=mwd_remittance_demo_private.assert_owner();
 if p_order_id is null or p_request_id is null then
   raise exception 'Parámetros inválidos' using errcode='22023';
 end if;
 select * into v_order from mwd_remittance_demo_private.orders
 where id=p_order_id for update;
 if not found then raise exception 'Remesa ficticia inexistente' using errcode='22023'; end if;
 select * into v_assignment from mwd_remittance_demo_private.payout_assignments
 where order_id=p_order_id for update;
 if not found or v_assignment.status<>'planned' or v_order.status<>'simulated'
 then raise exception 'Se requiere una remesa simulada y sucursal candidata pendiente'
 using errcode='22023'; end if;
 select * into v_existing from mwd_remittance_demo_private.pickup_code_samples
 where assignment_id=v_assignment.id for update;
 if found then
   if v_existing.issue_request_id=p_request_id then
     -- Nunca se vuelve a revelar el secreto al reintentar.
     return jsonb_build_object('id',v_existing.id,'status',v_existing.status,
       'already_processed',true,'code','NOT_REISSUED',
       'real_payments_enabled',false,'redeemable',false);
   end if;
   raise exception 'Ya existe un código de muestra; no puede regenerarse'
     using errcode='22023';
 end if;

 v_token:='DEMO-'||upper(replace(gen_random_uuid()::text,'-',''));
 insert into mwd_remittance_demo_private.pickup_code_samples
   (assignment_id,token_sha256,issue_request_id,created_by,expires_at)
 values (v_assignment.id,
   encode(sha256(convert_to('mwd-pickup-demo-v1:'||v_token,'UTF8')),'hex'),
   p_request_id,v_actor,now()+interval '30 minutes')
 returning id into v_id;
 insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
 values (v_id,v_actor,'issued');
 return jsonb_build_object('id',v_id,'status','active',
   'demo_code_once',v_token,'expires_in_minutes',30,
   'real_payments_enabled',false,'redeemable',false);
end; $function$;

CREATE OR REPLACE FUNCTION public.mwd_owner_mock_beneficiary_check_demo(p_order_id uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_actor uuid;
 v_sample mwd_remittance_demo_private.pickup_code_samples%rowtype;
begin
 v_actor:=mwd_remittance_demo_private.assert_owner();
 if p_order_id is null or p_request_id is null then
   raise exception 'Parámetros inválidos' using errcode='22023'; end if;
 select c.* into v_sample from mwd_remittance_demo_private.orders o
 join mwd_remittance_demo_private.payout_assignments a on a.order_id=o.id
 join mwd_remittance_demo_private.pickup_code_samples c on c.assignment_id=a.id
 where o.id=p_order_id for update of c;
 if not found then raise exception 'Código ficticio inexistente' using errcode='22023'; end if;
 if v_sample.identity_check_request_id=p_request_id
 then return jsonb_build_object('status',case when v_sample.status='active' and now()>=v_sample.expires_at then 'expired' else v_sample.status end,'already_processed',true,
    'identity_real_verified',false,'identity_check_simulated',true,
    'real_payments_enabled',false,'redeemable',false); end if;
 if v_sample.status<>'active' or now()>=v_sample.expires_at then
   raise exception 'Código ficticio vencido o bloqueado' using errcode='22023'; end if;
 if v_sample.identity_check_simulated_at is not null then
   raise exception 'La comprobación ficticia ya se realizó' using errcode='22023'; end if;
 update mwd_remittance_demo_private.pickup_code_samples
 set identity_check_simulated_at=now(),identity_check_request_id=p_request_id
 where id=v_sample.id;
 insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
 values(v_sample.id,v_actor,'mock_identity_checked');
 return jsonb_build_object('status','active','identity_check_simulated',true,
   'identity_real_verified',false,'real_payments_enabled',false,'redeemable',false);
end; $function$;

CREATE OR REPLACE FUNCTION public.mwd_owner_try_pickup_code_demo(p_order_id uuid, p_demo_code text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_actor uuid;
 v_sample mwd_remittance_demo_private.pickup_code_samples%rowtype;
 v_cached jsonb;
 v_cached_fingerprint text;
 v_fingerprint text;
 v_result jsonb;
 v_hash text;
 v_tries integer;
 v_new_status text;
begin
 v_actor:=mwd_remittance_demo_private.assert_owner();
 if p_order_id is null or p_request_id is null or
    (p_demo_code is not null and char_length(p_demo_code)>128) then
   raise exception 'Parámetros inválidos' using errcode='22023'; end if;
 -- Vincula cada UUID a los mismos bytes del código DEMO (sin guardarlos).
 v_fingerprint:=encode(sha256(convert_to(
   'mwd-pickup-demo-request-v2:'||
   case when p_demo_code is null then 'N:' else 'T:'||p_demo_code end,
   'UTF8')),'hex');
 select c.* into v_sample from mwd_remittance_demo_private.orders o
 join mwd_remittance_demo_private.payout_assignments a on a.order_id=o.id
 join mwd_remittance_demo_private.pickup_code_samples c on c.assignment_id=a.id
 where o.id=p_order_id for update of c;
 if not found then raise exception 'No existe código ficticio' using errcode='22023'; end if;
 -- FOR UPDATE serializa intentos concurrentes. Solo se recupera un mismo
 -- UUID si corresponde al mismo código; los intentos legados fallan cerrado.
 select a.result,a.request_fingerprint into v_cached,v_cached_fingerprint
 from mwd_remittance_demo_private.pickup_code_attempts a
 where a.sample_id=v_sample.id and a.request_id=p_request_id;
 if found then
   if v_cached_fingerprint is null or v_cached_fingerprint<>v_fingerprint then
     raise exception 'Clave de reintento reutilizada con datos distintos'
       using errcode='22023';
   end if;
   return v_cached || jsonb_build_object('already_processed',true);
 end if;
 if v_sample.status<>'active' then
   return jsonb_build_object('status',v_sample.status,'accepted',false,
     'real_payments_enabled',false,'redeemable',false);
 end if;
 if now()>=v_sample.expires_at then
   update mwd_remittance_demo_private.pickup_code_samples
   set status='expired',closed_at=now() where id=v_sample.id;
   insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
   values(v_sample.id,v_actor,'expired');
   return jsonb_build_object('status','expired','accepted',false,
     'real_payments_enabled',false,'redeemable',false);
 end if;

 -- Se compara sólo en servidor, sin exponer hash ni código almacenado.
 if p_demo_code is null or p_demo_code !~ '^DEMO-[0-9A-F]{32}$' then
   v_hash:=null;
 else
   v_hash:=encode(sha256(convert_to('mwd-pickup-demo-v1:'||p_demo_code,'UTF8')),'hex');
 end if;
 if v_hash is distinct from v_sample.token_sha256 then
   v_tries:=v_sample.failed_attempts+1;
   v_new_status:=case when v_tries>=5 then 'locked' else 'active' end;
   update mwd_remittance_demo_private.pickup_code_samples
   set failed_attempts=v_tries,status=v_new_status,
       closed_at=case when v_new_status='locked' then now() else null end
   where id=v_sample.id;
   insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
   values(v_sample.id,v_actor,'wrong_code');
   if v_new_status='locked' then
     insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
     values(v_sample.id,v_actor,'locked');
   end if;
   v_result:=jsonb_build_object('status',v_new_status,'accepted',false,
     'remaining_attempts',5-v_tries,'real_payments_enabled',false,'redeemable',false);
   insert into mwd_remittance_demo_private.pickup_code_attempts(sample_id,request_id,result,request_fingerprint)
   values(v_sample.id,p_request_id,v_result,v_fingerprint);
   return v_result;
 end if;
 if v_sample.identity_check_simulated_at is null then
   v_result:=jsonb_build_object('status','identity_demo_pending','accepted',false,
     'identity_real_verified',false,'real_payments_enabled',false,'redeemable',false);
   insert into mwd_remittance_demo_private.pickup_code_attempts(sample_id,request_id,result,request_fingerprint)
   values(v_sample.id,p_request_id,v_result,v_fingerprint);
   return v_result;
 end if;

 update mwd_remittance_demo_private.pickup_code_samples
 set status='consumed',consume_request_id=p_request_id,closed_at=now()
 where id=v_sample.id;
 insert into mwd_remittance_demo_private.pickup_code_events(sample_id,actor_id,action)
 values(v_sample.id,v_actor,'consumed');
 -- La simulación NO cambia el libro contable ni registra pagos de efectivo.
 v_result:=jsonb_build_object('status','consumed','accepted',true,
   'sample_completed',true,'identity_real_verified',false,
   'money_paid',false,'real_payments_enabled',false,'redeemable',false);
 insert into mwd_remittance_demo_private.pickup_code_attempts(sample_id,request_id,result,request_fingerprint)
 values(v_sample.id,p_request_id,v_result,v_fingerprint);
 return v_result;
end; $function$;
```
