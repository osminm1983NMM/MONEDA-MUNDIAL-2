# DEMO — procedimiento de respaldo y recuperación (2026-12-02)

Estado: preparación operativa; **NO se ha exportado ni restaurado un respaldo real**. Organización Supabase verificada en plan gratuito. No activar dinero real ni aplicar cambios hospedados. La candidata APK verificada permanece intacta.

## 1. Selección de entorno y controles previos

- Identificar el proyecto DEMO exacto cotejando su referencia con la configuración de la candidata y el inventario revisado de 42 tablas; no confundirlo con el laboratorio financiero separado.
- Confirmar disponibilidad de una estación privada con Supabase CLI, Docker y cliente PostgreSQL compatible con la versión del servidor. Revisar `supabase db dump --help` y versiones antes de operar; CLI v3 usa destino local por defecto.
- Configurar acceso PostgreSQL mediante almacén local de credenciales y TLS; los servicios `mwd_demo_source` y `mwd_demo_isolated_restore` deben resolver a destinos inequívocamente distintos. No compartir contraseñas, tokens, cadenas de conexión, volcados ni capturas por chat, repositorio público o artefactos de CI.
- Acordar una ventana sin escrituras en origen para que roles, esquema, datos y captura correspondan al mismo punto de recuperación. Si no puede garantizarse coherencia, detenerse; un nombre de recuperación idéntico no demuestra coherencia.
- Preparar directorio privado cifrado fuera del repositorio, con permisos mínimos, y un destino aislado sin acceso a dinero real, proveedores, correo externo ni credenciales productivas. No crear recursos de pago sin autorización.

## 2. Exportación real — pendiente

Seguir la [guía oficial CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) con conexión origen explícita para exportar roles, esquema y datos mediante los parámetros admitidos por la versión instalada. No sustituir un volcado recuperable por consultas de inventario. Registrar revisión, hora UTC, versiones, códigos de salida, tamaño y SHA-256 de los tres archivos; conservarlos cifrados fuera de Git y verificar una segunda copia privada.

Mientras se mantiene el mismo punto de recuperación, ejecutar desde el checkout revisado:

```sh
node scripts/capture-demo-restore.cjs source "$RECOVERY_POINT" "$PRIVATE_DIR/source.json"
```

Usar el contrato v4 (los archivos v3 anteriores no son compatibles). El capturador rechaza inventarios incompletos antes de guardar. No publicar su salida. Si falla cualquier operación, no declarar un respaldo apto.

### Verificación privada de archivos

En la estación POSIX autorizada, guardar los tres volcados como roles.sql, schema.sql y data.sql junto a source.json, con permisos 0600 y directorio 0700 cifrado fuera de Git. Después de completar la exportación y captura:

```sh
node scripts/verify-demo-backup.cjs seal "$PRIVATE_DIR"
node scripts/verify-demo-backup.cjs verify "$PRIVATE_DIR"
```

Conservar manifest.json en una segunda ubicación privada de confianza y cotejarlo antes de verificar la copia recuperada. El manifiesto detecta cambios de bytes y archivos ausentes, no autentica el origen ni certifica restauración, cifrado o contenido SQL. No ejecuta SQL ni transfiere archivos. No guardar contraseñas, volcados o manifiestos en Git o CI.

## 3. Restauración aislada — pendiente

- Preparar un entorno Supabase compatible y desechable, verificar que no sea el proyecto origen ni un proyecto operativo; no restaurar sobre una base activa.
- Restaurar roles, esquema y datos según la guía oficial, verificando extensiones, roles personalizados, políticas y tratamiento de esquemas administrados. Registrar errores y resolverlos antes de comparar. Nunca ignorar errores para obtener un PASS.
- Los respaldos de base de datos no contienen los archivos físicos de Storage; si existen, exportar y verificar esos objetos por separado. Revisar configuración de Auth, URL de retorno, proveedores, Edge Functions y secretos fuera del volcado. Mantener correo externo desactivado en el ensayo. No reutilizar secretos reales.
- Capturar el destino sin escrituras con exactamente la misma revisión del capturador y etiqueta del punto recuperado:

```sh
node scripts/capture-demo-restore.cjs isolated_restore "$RECOVERY_POINT" "$PRIVATE_DIR/restored.json"
node scripts/compare-demo-restore.cjs "$PRIVATE_DIR/source.json" "$PRIVATE_DIR/restored.json"
```

- Exigir comparación aprobada de las 42 tablas, inventario estructural y controles de seguridad, así como verificación independiente de procedencia, funcionamiento de autenticación y conciliación contable. Una coincidencia de digests no demuestra por sí sola restauración funcional. Registrar resultados agregados sin datos personales.

## 4. Puertas de cierre

| Puerta | Estado |
| --- | --- |
| APK candidato 68d4fc1 / emulador | Aprobado en CI 46996148465 |
| Captura y comparación, contrato v4, controles sintéticos | [Aprobado en CI 47110898072](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47110898072) |
| SQL de huellas de seguridad sobre PostgreSQL 17 sintético | [Aprobado en CI 47111197212](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47111197212) |
| Exportación y recuperación independiente de fixture PostgreSQL 17 | [Aprobado en CI 47112053621](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47112053621), origen apagado; no incluye las 42 tablas del proyecto alojado ni Auth real |
| Exportación privada recuperable | Pendiente |
| Restauración aislada con evidencia independiente | Pendiente |
| Aceptación física de APK exacto | Pendiente de autorización del propietario |
| Protección contra contraseñas filtradas | Pendiente de resolución según disponibilidad del plan |
| Instalación de refuerzos en servidor DEMO | Bloqueada por respaldo/restauración |
| Producción y dinero real | No autorizados |

El conector actual no ofrece descarga de respaldo ni acceso PostgreSQL directo; no afirmar que los pasos operativos se ejecutaron. No pedir credenciales en chat. El propietario puede revisar opciones en [Database Backups](https://supabase.com/dashboard/project/_/database/backups) desde su teléfono; no seleccionar restaurar sobre origen. La [documentación oficial de respaldos](https://supabase.com/docs/guides/platform/backups) recomienda exportaciones externas regulares para proyectos gratuitos. No contratar servicios por defecto.
