# Cierre independiente: vencimiento de conversiones DEMO

**Propuesta para revisión; no ejecutar como migración ni aplicar en producción.** Se conserva el punto Android congelado y se excluye el módulo comercial. La rama actual no se fusiona.

## Evidencia y alcance

- [Prueba real de bloqueo](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46206487901/job/141170267509): revisión d29b88d81673d8bee8754a0dc9ee6a680ec2d180. La cotización expiró mientras esperaba la fila de política; el cuerpo anterior aceptó y se revirtió; el candidato rechazó sin cambios financieros. El candidato también superó conversión válida y reintento de una ya ejecutada.
- Preflight alojado del 28/11/2026, BEGIN READ ONLY y ROLLBACK: una función privada, SECURITY INVOKER, propietario postgres, search_path vacío, ACL postgres exclusivamente, sin EXECUTE efectivo de anon/authenticated/service_role; un trigger BEFORE INSERT por fila habilitado en demo_conversions; cero rutas DEMO con dinero real habilitado. El cuerpo anterior aún no verifica el vencimiento al insertar.
- Cambio exclusivo: reemplazar el cuerpo de una función existente, preservando firma, propietario, privilegios y trigger. No modifica tablas, saldos, precio, reservas, recibos, APK ni proveedor.

## Orden de aceptación

1. Autorizar de forma separada el entorno DEMO, confirmar proyecto destino y acceso privado del operador. No utilizar el laboratorio financiero alojado ni producción. Verificar respaldo recuperable y procedimiento de restauración en entorno separado, documentar responsable y ventana de mantenimiento. Detener nuevas conversiones durante el cambio con procedimiento autorizado, conservar valores de política y confirmar que no quedan transacciones de conversión en curso; no alterar configuración por inferencia.
2. Usar el mismo candidato exacto del ensayo aprobado. Los controles adicionales que siguen son una propuesta de ensayo que aún requiere validación en una réplica aislada; no constituyen migración desplegada. El bloque termina deliberadamente en ROLLBACK. Si la versión, permisos o estructura no coinciden, abortar; no eliminar los controles.
3. Comparar con el respaldo de definición exacta, confirmar restauración y repetir únicamente controles diferenciales en entorno aislado. Después de aprobación explícita, generar una migración independiente mediante el flujo de migraciones versionado y revisión; no sustituir ROLLBACK por COMMIT improvisadamente.
4. Tras un eventual despliegue autorizado: verificar catálogos, privilegios, barrera DEMO y comportamiento válido/vencido/reintento con cuentas sintéticas, sin fondos reales. Si falla un control, mantener detenido el módulo y revertir por una migración revisada; no borrar datos ni deshacer asientos ya confirmados. El cuerpo anterior vuelve a tener el defecto de vencimiento, por lo que no reabrir automáticamente tras una reversión.

## Ensayo de DDL transaccional (solo réplica aislada)

El marcador de seguridad debe crearse exclusivamente al provisionar el PostgreSQL desechable. Nunca marcar una base compartida como desechable. Esta propuesta comprueba el catálogo observado del DEMO alojado; una réplica reconstruida puede necesitar reproducir explícitamente esa ACL antes de ensayar. No ampliar permisos para hacer pasar el control.

```sql
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';
DO $isolation$
BEGIN
 IF current_database()<>'mwd_demo_isolated'
 OR (SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database())
    IS DISTINCT FROM 'MWD_DISPOSABLE_CONCURRENCY_TEST_ONLY'
 THEN RAISE EXCEPTION 'DISPOSABLE_DATABASE_REQUIRED'; END IF;
END $isolation$;
DO $guard$
DECLARE f pg_proc%ROWTYPE;
BEGIN
 SELECT * INTO STRICT f FROM pg_proc
 WHERE oid='mwd_swap_private.reject_paused_conversion_demo()'::regprocedure;
 IF f.proowner::regrole::text IS DISTINCT FROM 'postgres'
 OR f.prosecdef IS DISTINCT FROM false
 OR f.proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[]
 OR f.proacl::text IS DISTINCT FROM '{postgres=X/postgres}'
 OR f.prolang IS DISTINCT FROM (SELECT oid FROM pg_language WHERE lanname='plpgsql')
 OR f.prorettype IS DISTINCT FROM 'trigger'::regtype::oid
 OR btrim(regexp_replace(f.prosrc, '[[:space:]]+', ' ', 'g')) IS DISTINCT FROM
    btrim(regexp_replace($expected$
declare v_active boolean;
begin
  select r.active into v_active
  from mwd_swap_private.demo_rates r
  where r.id='sandbox_v1' for share;
  if v_active is distinct from true then
    raise exception 'Simulador pausado: no se permiten conversiones ficticias'
      using errcode='55000';
  end if;
  return new;
end;
$expected$, '[[:space:]]+', ' ', 'g'))
 THEN RAISE EXCEPTION 'UNEXPECTED_CONVERSION_GUARD_BASELINE'
 USING DETAIL=format('owner=%s; invoker=%s; config=%s; acl=%s; language=%s; returns=%s',
   f.proowner::regrole::text='postgres', NOT f.prosecdef,
   f.proconfig IS NOT DISTINCT FROM ARRAY['search_path=""']::text[],
   f.proacl::text IS NOT DISTINCT FROM '{postgres=X/postgres}',
   f.prolang=(SELECT oid FROM pg_language WHERE lanname='plpgsql'),
   f.prorettype='trigger'::regtype::oid); END IF;
 IF (SELECT count(*) FROM pg_trigger WHERE tgfoid=f.oid AND NOT tgisinternal)<>1
 OR NOT EXISTS(SELECT 1 FROM pg_trigger t
    WHERE t.tgfoid=f.oid AND NOT t.tgisinternal AND t.tgname='check_demo_conversion_active'
      AND t.tgrelid='mwd_swap_private.demo_conversions'::regclass
      AND t.tgenabled='O' AND t.tgtype=7)
 THEN RAISE EXCEPTION 'UNEXPECTED_CONVERSION_TRIGGER'; END IF;
 IF EXISTS(SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM false)
 THEN RAISE EXCEPTION 'REAL_PAYMENTS_MUST_BE_DISABLED'; END IF;
END $guard$;

CREATE OR REPLACE FUNCTION mwd_swap_private.reject_paused_conversion_demo()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $candidate$
DECLARE v_active boolean; v_expiry timestamptz;
BEGIN
 SELECT r.active INTO v_active FROM mwd_swap_private.demo_rates r WHERE r.id='sandbox_v1' FOR SHARE;
 IF v_active IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Simulador pausado: no se permiten conversiones ficticias' USING ERRCODE='55000';
 END IF;
 SELECT q.expires_at INTO v_expiry FROM mwd_swap_private.demo_quotes q
 WHERE q.id=NEW.quote_id AND q.user_id=NEW.user_id AND q.status='quoted';
 IF v_expiry IS NULL THEN RAISE EXCEPTION 'Cotización no disponible' USING ERRCODE='22023'; END IF;
 IF v_expiry<=clock_timestamp() THEN RAISE EXCEPTION 'Cotización vencida. Solicita otra.' USING ERRCODE='22023'; END IF;
 RETURN NEW;
END $candidate$;

DO $post$
DECLARE f pg_proc%ROWTYPE;
BEGIN
 SELECT * INTO STRICT f FROM pg_proc
 WHERE oid='mwd_swap_private.reject_paused_conversion_demo()'::regprocedure;
 IF f.proowner::regrole::text IS DISTINCT FROM 'postgres'
 OR f.prosecdef IS DISTINCT FROM false
 OR f.proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[]
 OR f.proacl::text IS DISTINCT FROM '{postgres=X/postgres}'
 OR has_function_privilege('anon',f.oid,'EXECUTE')
 OR has_function_privilege('authenticated',f.oid,'EXECUTE')
 OR has_function_privilege('service_role',f.oid,'EXECUTE')
 OR position('q.expires_at' in f.prosrc)=0
 OR (SELECT count(*) FROM pg_trigger WHERE tgfoid=f.oid AND NOT tgisinternal)<>1
 OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgfoid=f.oid AND NOT tgisinternal
   AND tgrelid='mwd_swap_private.demo_conversions'::regclass
   AND tgname='check_demo_conversion_active' AND tgenabled='O' AND tgtype=7)
 OR EXISTS(SELECT 1 FROM mwd_finance_private.demo_fee_routes WHERE real_payments_enabled IS DISTINCT FROM false)
 THEN RAISE EXCEPTION 'CONVERSION_GUARD_POSTCHECK_FAILED'; END IF;
END $post$;
ROLLBACK;
```

## Cierre

No se autoriza despliegue por la sola aprobación de CI. El cambio comercial sigue independiente y bloqueado por conciliación histórica. Pendientes también la aceptación HTTPS autenticada, Android físico y acceso oficial de Thunes. No repetir compilaciones ni pruebas equivalentes sin cambio material.


## Preflight operativo y definición de recuperación — 29 noviembre 2026

Consulta administrativa BEGIN READ ONLY / ROLLBACK en el proyecto DEMO compartido (no LAB financiero). Resultado PostgreSQL 17.11, base postgres, read_only=on. La función existente conserva propietario postgres, SECURITY INVOKER, search_path vacío y ACL {postgres=X/postgres}; anon, authenticated y service_role sin EXECUTE. Un único trigger, coincidente con la definición esperada, activo BEFORE INSERT por fila. 19 rutas de tarifas y cero con dinero real habilitado; una fila sandbox_v1 activa. Cero locks de otras sesiones sobre las tres relaciones de conversión en el instante consultado; **no garantiza ausencia de operaciones posteriores ni sustituye una ventana de mantenimiento**.

Huellas de diagnóstico de catálogo: md5(pg_get_functiondef(oid)) = c089439dc80b23ce9cec06e7bd5e5fd8; md5(prosrc) = 33913eb9479f7951df3ad32729fffcbb. El cuerpo no contiene expires_at. Las huellas sirven para detectar deriva accidental, no para autenticar un respaldo frente a un atacante.

Definición original observada (transcripción legible, no archivo binario de backup):

```sql
CREATE OR REPLACE FUNCTION mwd_swap_private.reject_paused_conversion_demo()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_active boolean;
begin
  select r.active into v_active
  from mwd_swap_private.demo_rates r
  where r.id='sandbox_v1' for share;
  if v_active is distinct from true then
    raise exception 'Simulador pausado: no se permiten conversiones ficticias'
      using errcode='55000';
  end if;
  return new;
end; $function$
```

Trigger observado: CREATE TRIGGER check_demo_conversion_active BEFORE INSERT ON mwd_swap_private.demo_conversions FOR EACH ROW EXECUTE FUNCTION mwd_swap_private.reject_paused_conversion_demo().

### Condiciones de salida del cambio

- [x] Defecto reproducido y candidato exacto probado bajo bloqueo real en PostgreSQL desechable; ensayo transaccional aprobado [46207253298](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46207253298/job/141172676061).
- [x] Línea base de catálogo y barrera DEMO reconsultadas sin escribir.
- [ ] Confirmar un respaldo completo recuperable del DEMO, privado, con fecha, alcance, integridad y restauración probada en entorno aislado. La transcripción de la función no protege el resto de la base ni sustituye este control. Ver [documentación de backups de Supabase](https://supabase.com/docs/guides/platform/backups). Si no hay respaldo gestionado, usar exportación lógica autorizada desde estación privada; no publicar datos ni claves en GitHub.
- [ ] Autorización explícita del titular para una migración limitada a conversiones en DEMO, sin comercios, LAB financiero ni producción; ventana de mantenimiento y procedimiento de pausa/reapertura aprobado.
- [ ] Preparar migración versionada y reversión revisadas; validar en réplica aislada antes de aplicarlas. Preflight dentro de la transacción: comprobar definición y catálogo esperados y barrera de dinero real; abortar ante deriva, locks no obtenidos a tiempo o permisos distintos. No ejecutar el bloque de ensayo anterior en el proyecto compartido.
- [ ] Tras migración: verificar función, ACL, trigger, rutas y prueba diferencial válida/vencida/reintento con cuentas sintéticas. Si falla, mantener módulo pausado; revertir exclusivamente la definición por migración revisada sin borrar operaciones ni restaurar datos a ciegas. La definición anterior tiene el defecto conocido: no reabrir automáticamente. Revalidar huellas y catálogo; la restauración completa es último recurso sujeto a decisión independiente para evitar perder operaciones posteriores al respaldo.

No se ha acreditado acceso a backups, creado una copia completa, probado su restauración ni efectuado cambio de esquema. No se alteraron datos, políticas, saldos, APK o rama principal. El preflight es temporal y deberá repetirse dentro de la ventana autorizada; no repetir hoy pruebas de laboratorio ya aprobadas sin cambios materiales.
