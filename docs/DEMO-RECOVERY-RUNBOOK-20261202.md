# DEMO — procedimiento de respaldo y recuperación (2026-12-02)

Estado reconciliado el 3 de diciembre: **existe evidencia histórica de exportación lógica cifrada y restauración parcial privada del 30 de noviembre**, según [incidencia 81](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/issues/81) y [registro técnico de la rama de auditoría](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/blob/2314d7e5c5654dcda55d1ea77c29a6a8503df413/docs/DEMO-TECHNICAL-EXIT-GATE-20261130.md). Esta rama no ha recibido el archivo ni verificado sus bytes, vigencia o recuperación integral; no afirmar que el respaldo no existe. Organización Supabase verificada en plan gratuito. No activar dinero real ni aplicar cambios hospedados. La candidata APK verificada permanece intacta.

## 0. Prioridad: conservar y verificar el respaldo existente

La evidencia del titular registra archivo custom cifrado, TOC legible, digest coincidente al descifrar, copia en Descargas y restauración parcial PostgreSQL 18.2 con exclusiones de Vault, publicaciones/suscripciones y roles sustitutos. Ambas copias estaban en el mismo Samsung. No repetir la consulta del panel, la exportación ni el ensayo parcial por rutina. Verificar custodia independiente cifrada, compatibilidad con PostgreSQL 17 y extensiones reales, alcance y punto de recuperación; confirmar rotación de credenciales potencialmente expuestas. No pedir ni recibir archivo, hashes privados o secretos en chat. Una nueva exportación solo es necesaria si la antigüedad, alcance, seguridad o ausencia del archivo lo exige. El verificador de roles.sql/schema.sql/data.sql/source.json corresponde a un formato distinto: no tratar el archivo custom histórico como si fuese ese paquete ni renombrarlo para superar el control. No reemplazar el archivo histórico por una copia no comprobada.

### Custodia externa verificada — 3 de diciembre, 09:50 EST

Según capturas del titular, dos cargas de archivo cifrado a Google Drive finalizaron. La primera copia tiene acceso restringido y propietario único. La descarga de retorno finalizó y Termux comparó dos copias locales de 199996 bytes con el original mediante cmp: ambas PASS. [Registro de evidencia](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/pull/162#issuecomment-7382141700). Se cumple el control de custodia externa e igualdad de bytes para la copia comprobada, según evidencia visual del titular. No repetir la comparación por rutina. Comprobar también el acceso de la segunda carga; no publicar nombres, cuentas, enlaces privados, huellas ni contenido. No eliminar archivos. Esta evidencia no acredita vigencia ni restauración integral.

### Custodia independiente del archivo cifrado existente

Se incorpora sin modificar el comparador de copias y su prueba de la rama de auditoría del 30/11 (revisión 2314d7e5c5654dcda55d1ea77c29a6a8503df413). En Termux o estación privada compatible, si ambos archivos son accesibles, ejecutar:

```sh
bash scripts/verify-private-backup-copy.sh "$ORIGINAL_CIFRADO" "$COPIA_CIFRADA_EXTERNA"
```

Copiar (no mover) el archivo .dump.gpg de Descargas a almacenamiento independiente privado ya disponible, conservando los originales. No formatear medios ni adquirir servicios. PASS significa únicamente igualdad binaria de dos archivos distintos; no acredita que sean soportes físicos independientes, cifrado válido, alcance o restauración integral. Si Android no permite acceder a la copia externa desde Termux, verificar posteriormente en estación privada autorizada. No enviar archivos, claves ni hashes por chat o GitHub. El ensayo automatizado utiliza exclusivamente archivos sintéticos.

El verificador de restauración custom anterior permanece disponible en [la revisión de auditoría](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/blob/2314d7e5c5654dcda55d1ea77c29a6a8503df413/scripts/verify-private-demo-backup.sh), con sus SQL asociados; requiere entorno compatible. No usar PostgreSQL estándar como sustituto de las extensiones gestionadas de Supabase ni confundir su PASS limitado con restauración integral.

### Decisión operativa: reutilizar o renovar la exportación del 30/11

No considerar caducado un respaldo solo por su fecha ni asumir que sigue vigente. Antes de autorizar una instalación de refuerzos, registrar localmente, sin publicar datos privados:

| Control | Criterio para reutilizar |
| --- | --- |
| Punto de recuperación | Fecha UTC y origen conocidos; comparar con el momento previsto de instalación y confirmar que cualquier cambio posterior es recuperable o que su pérdida es aceptable para el titular. Sin autorización expresa, no aceptar pérdida de datos. |
| Identidad y alcance | Archivo correspondiente al proyecto DEMO correcto; inventario de objetos, datos, roles, extensiones y dependencias necesarias, incluidas las exclusiones del ensayo anterior. |
| Custodia | Copia cifrada independiente del Samsung, con acceso privado y medio distinto; igualdad de bytes verificada localmente. |
| Recuperabilidad | Descifrado y restauración integral en destino aislado compatible, sin errores ignorados; controles de Auth, permisos y conciliación aprobados. |
| Cambios posteriores | Si hubo escrituras o cambios de esquema/configuración desde la exportación, identificar su cobertura por otro respaldo verificable; de lo contrario renovar antes de instalar. |

Si algún control es desconocido, marcar PENDIENTE, no PASS. Si la copia cifrada original es válida pero carece de custodia independiente, copiarla primero; no generar otro volcado por ese único motivo. Si se acredita falta de alcance, corrupción, pérdida o un punto de recuperación insuficiente, preparar una exportación nueva conforme a la sección 2. No usar el ensayo parcial de noviembre ni los ensayos de CI como sustituto de recuperación integral. La aceptación del APK y la autorización del despliegue son controles separados.

### Revisión de vigencia del respaldo — 3 de diciembre de 2026

Consulta agregada de solo lectura (BEGIN READ ONLY / COMMIT) del DEMO alojado, con corte conservador posterior a la exportación histórica: 2026-12-01 00:00 EST (05:00 UTC). Se comprobaron los nombres y tipos de las columnas antes de consultar.

| Indicador | Filas con fecha igual o posterior al corte |
| --- | ---: |
| Operaciones creadas | 0 |
| Transacciones contables creadas | 0 |
| Conversiones liquidadas | 0 |
| Órdenes de retiro creadas o procesadas | 0 |
| Billeteras creadas | 0 |
| Registros Auth creados, actualizados o marcados para eliminación | 1 |
| Registros Auth con último inicio de sesión posterior al corte | 0 |

No se consultaron identificadores, correos, contraseñas, tokens ni valores de saldo. El registro Auth con fecha posterior es evidencia de actividad posterior a la exportación, no evidencia de cambio de contraseña, cuenta nueva o incidente. Los recuentos no detectan todas las modificaciones, eliminaciones, cambios de esquema ni actividad entre la exportación y el corte. Por tanto, **no aprobar vigencia integral del archivo histórico** sin demostrar cobertura de los cambios posteriores; si no existe un respaldo complementario recuperable, renovar la exportación privada antes de instalar refuerzos. Conservar el archivo anterior y su copia cifrada. No transferir archivos privados a GitHub o al chat. No hubo escrituras ni cambios de configuración.

## 1. Selección de entorno y controles previos

- Identificar el proyecto DEMO exacto cotejando su referencia con la configuración de la candidata y el inventario revisado de 42 tablas; no confundirlo con el laboratorio financiero separado.
- Confirmar disponibilidad de una estación privada con Supabase CLI, Docker y cliente PostgreSQL compatible con la versión del servidor. Revisar `supabase db dump --help` y versiones antes de operar; CLI v3 usa destino local por defecto.
- Configurar acceso PostgreSQL mediante almacén local de credenciales y TLS; los servicios `mwd_demo_source` y `mwd_demo_isolated_restore` deben resolver a destinos inequívocamente distintos. No compartir contraseñas, tokens, cadenas de conexión, volcados ni capturas por chat, repositorio público o artefactos de CI.
- Acordar una ventana sin escrituras en origen para que roles, esquema, datos y captura correspondan al mismo punto de recuperación. Si no puede garantizarse coherencia, detenerse; un nombre de recuperación idéntico no demuestra coherencia.
- Preparar directorio privado cifrado fuera del repositorio, con permisos mínimos, y un destino aislado sin acceso a dinero real, proveedores, correo externo ni credenciales productivas. No crear recursos de pago sin autorización.

### Diagnóstico local previo — sin conexión a la base

En una estación autorizada, desde la rama de recuperación, ejecutar `bash scripts/preflight-demo-recovery.sh 17` únicamente si se ha confirmado que el servidor origen usa PostgreSQL 17; sustituir 17 por su major verificado en caso contrario. Este diagnóstico comprueba presencia de Docker, Supabase CLI, GPG y Node y exige, como política conservadora, la misma versión mayor de psql, pg_dump y pg_restore. No abre conexiones, instala software ni restaura archivos. En Codespaces o GitHub Actions devuelve 3 (solo trabajo sintético); la ausencia de esas variables no certifica que el equipo sea privado. No subir respaldo, secretos ni conexión privada a Codespaces.

Códigos: 0 = herramientas presentes, no autorización de recuperación; 1 = requisitos faltantes o incompatibles; 2 = argumento inválido; 3 = nube detectada. La disponibilidad real de Docker, configuración, extensiones y aislamiento del destino deben comprobarse por separado. Siete casos sintéticos (compatibilidad, incompatibilidad, argumento inválido, Codespaces, Actions, herramienta faltante y versión desconocida) aprobados localmente sobre el código exacto de [3376435](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/33764354dd4c29b083fdb66c2105d51a29cb9ffa); prueba reproducible en [dc55e04](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/dc55e0477b2f4eafc030b6de0762b3922e160a86). No se ha ejecutado el diagnóstico sobre la estación privada del titular ni se ha certificado recuperación real.

## 2. Exportación nueva — solo si resulta necesaria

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

Conservar manifest.json al sellar en una segunda ubicación privada de confianza, independiente del respaldo y con directorio 0700 y archivo 0600 del operador. Verificar la copia recuperada contra ese manifiesto conservado, sin regenerarlo:

```sh
node scripts/verify-demo-backup.cjs verify-trusted "$PRIVATE_DIR" "$TRUSTED_MANIFEST_DIR"
```

El nuevo modo rechaza una ubicación idéntica, un manifiesto diferente y permisos o propietario incorrectos; no certifica que dos ubicaciones estén físicamente separadas. No sustituir el manifiesto de confianza por uno regenerado tras la recuperación. El manifiesto detecta cambios de bytes y archivos ausentes, no autentica el origen ni certifica restauración, cifrado o contenido SQL. No ejecuta SQL ni transfiere archivos. No guardar contraseñas, volcados o manifiestos en Git o CI.

## 3. Restauración aislada — pendiente

### Evidencia complementaria reconciliada de la rama de inventario

La [evidencia de recuperación parcial del 3/12](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/blob/9ba428c814d494caf896b90fc4422a4f0dddf917/docs/DEMO-PARTIAL-RESTORE-EVIDENCE-20261203.md) registra restauración local PostgreSQL 18.2, 42 tablas de aplicación con coincidencia agregada SHA-256 respecto del origen consultado, 5 usuarios, 5 billeteras, 32 operaciones y 23 conversiones. No constituye recuperación transaccional integral: se excluyó Vault, se usaron roles sustitutos y opciones sin propietario ni ACL. No repetir la comparación parcial por rutina.

La [revisión de Vault y acceso](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/blob/9ba428c814d494caf896b90fc4422a4f0dddf917/docs/DEMO-VAULT-ACCESS-REVIEW-20261203.md) registra cero secretos de Vault al consultar; no demuestra equivalencia de la extensión ni de otros servicios. Para la recuperación completa, usar los controles complementarios ya disponibles de [privilegios efectivos](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/blob/9ba428c814d494caf896b90fc4422a4f0dddf917/scripts/audit/demo-restore-effective-privilege-comparison.sql), [metadatos de roles](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/blob/9ba428c814d494caf896b90fc4422a4f0dddf917/scripts/audit/demo-restore-role-metadata-comparison.sql) y [Auth/Storage](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/blob/9ba428c814d494caf896b90fc4422a4f0dddf917/scripts/audit/demo-restore-auth-storage-role-baseline.sql). Son auditorías suplementarias; no están integradas en el contrato v4. Ejecutar solo cuando exista destino compatible autorizado, comparar en privado las capturas de origen y destino del mismo punto de recuperación, exigir todas las categorías esperadas (incluidos los 20 grupos de privilegios) y resolver diferencias. No publicar huellas ni considerar los recuentos y ACL como sustitutos de pruebas funcionales de RLS y Auth.

No fusionar automáticamente las ramas divergentes: conservar referencias inmutables y revisar explícitamente los cambios antes de cualquier integración. La equivalencia de datos de aplicación no elimina el control de vigencia ante la actividad Auth posterior al respaldo.

### Verificación independiente del preflight

Se reconstruyeron las dos versiones exactas del verificador y su prueba a partir del repositorio; las huellas Git de los blobs coincidieron (2fbaf4a82eb075c730bcc011283af285b6f77845 y addd103e790879aeee9f0ddc8d156755f7653c37). Bash validó sintaxis y los siete casos sintéticos se ejecutaron con resultado PASS. No hubo conexiones a base, CI nueva, ni ejecución en el Samsung. El control de nube es un diagnóstico por variables de entorno, no una barrera que impida técnicamente subir un archivo. No usar Codespaces para recuperación privada.



- Preparar un entorno Supabase compatible y desechable, verificar que no sea el proyecto origen ni un proyecto operativo; no restaurar sobre una base activa.
- Restaurar roles, esquema y datos según la guía oficial, verificando extensiones, roles personalizados, políticas y tratamiento de esquemas administrados. Registrar errores y resolverlos antes de comparar. Nunca ignorar errores para obtener un PASS.
- Los respaldos de base de datos no contienen los archivos físicos de Storage; si existen, exportar y verificar esos objetos por separado. Revisar configuración de Auth, URL de retorno, proveedores, Edge Functions y secretos fuera del volcado. Mantener correo externo desactivado en el ensayo. No reutilizar secretos reales.
- Capturar el destino sin escrituras con exactamente la misma revisión del capturador y etiqueta del punto recuperado:

```sh
node scripts/capture-demo-restore.cjs isolated_restore "$RECOVERY_POINT" "$PRIVATE_DIR/restored.json"
node scripts/compare-demo-restore.cjs "$PRIVATE_DIR/source.json" "$PRIVATE_DIR/restored.json"
```

- Exigir comparación aprobada de las 42 tablas, inventario estructural y controles de seguridad, así como verificación independiente de procedencia, funcionamiento de autenticación y conciliación contable. Una coincidencia de digests no demuestra por sí sola restauración funcional. Registrar resultados agregados sin datos personales.

### Comparación suplementaria de permisos, roles y Auth/Storage — integración

Las tres auditorías de la rama de inventario se incorporaron sin cambios en esta rama (blobs verificados contra la revisión 9ba428c). El comparador local `scripts/compare-demo-restore-permissions.py` consume sus CSV y exige los 31 controles: 20 grupos de privilegios, tres grupos de metadatos de roles y ocho controles de Auth/Storage. No se requiere alternar ramas.

Ejecutar únicamente en una estación privada autorizada, con los servicios PostgreSQL ya configurados y verificados de forma independiente. No ejecutar contra la base activa sin la ventana acordada ni subir resultados a GitHub/Codespaces. El siguiente procedimiento usa Bash, Python 3 y psql compatible. Los dos directorios deben estar fuera del repositorio, en almacenamiento privado cifrado; crear ambos con `mkdir -m 700` en un directorio privado preexistente. Mantener congeladas las escrituras durante la captura: las tres consultas son transacciones de solo lectura distintas, no una sola instantánea.

```bash
# Ejecutar desde la raíz de la revisión fijada, en Bash.
# SOURCE_AUDIT_DIR y RESTORED_AUDIT_DIR: directorios privados distintos,
# vacíos y ya existentes, con permisos 0700, fuera de Git.
capture_permissions() (
  set -euo pipefail
  if [[ ${CODESPACES:-} == true || ${GITHUB_ACTIONS:-} == true ]]; then
    echo "Entorno de nube: no usar datos privados" >&2
    exit 3
  fi
  service=$1
  target=$2
  case "$service" in
    mwd_demo_source|mwd_demo_isolated_restore) ;;
    *) exit 2 ;;
  esac
  umask 077
  set -o noclobber
  psql -X -q --csv --no-password -v ON_ERROR_STOP=1 \
    --dbname="service=$service" \
    -f scripts/audit/demo-restore-effective-privilege-comparison.sql \
    > "$target/privileges.csv"
  psql -X -q --csv --no-password -v ON_ERROR_STOP=1 \
    --dbname="service=$service" \
    -f scripts/audit/demo-restore-role-metadata-comparison.sql \
    > "$target/roles.csv"
  psql -X -q --csv --no-password -v ON_ERROR_STOP=1 \
    --dbname="service=$service" \
    -f scripts/audit/demo-restore-auth-storage-role-baseline.sql \
    > "$target/baseline.csv"
)
```

Capturar el origen durante la ventana de respaldo y el destino solo después de restaurarlo de forma aislada, sin escrituras concurrentes. Verificar manualmente la procedencia y el punto de recuperación: el comparador no puede confirmar la identidad de los servidores a partir de los CSV. No reutilizar un directorio incompleto ni regenerar evidencia para ocultar diferencias.

```bash
capture_permissions mwd_demo_source "$SOURCE_AUDIT_DIR"
# Después de restaurar en destino aislado y verificar su identidad:
capture_permissions mwd_demo_isolated_restore "$RESTORED_AUDIT_DIR"
python3 scripts/compare-demo-restore-permissions.py \
  "$SOURCE_AUDIT_DIR" "$RESTORED_AUDIT_DIR"
```

Si cualquiera de los comandos falla, detenerse y revisar localmente. El comparador exige permisos privados y rechazo de archivos incompletos; no mostrar CSV, errores con datos privados ni huellas en el chat. Un resultado sin diferencias no sustituye las pruebas funcionales de Auth/RLS ni la recuperación de extensiones, datos y configuración de servicios. Esta integración conserva las auditorías originales; el procedimiento combinado todavía no se ha ejecutado sobre una restauración compatible real.

## 4. Puertas de cierre

| Puerta | Estado |
| --- | --- |
| APK candidato 68d4fc1 / emulador | Aprobado en CI 46996148465 |
| Captura y comparación, contrato v4, controles sintéticos | [Aprobado en CI 47110898072](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47110898072) |
| SQL de huellas de seguridad sobre PostgreSQL 17 sintético | [Aprobado en CI 47111197212](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47111197212) |
| Exportación y recuperación independiente de fixture PostgreSQL 17 | [Aprobado en CI 47112053621](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47112053621), origen apagado; no incluye las 42 tablas del proyecto alojado ni Auth real |
| Exportación privada | Evidencia histórica del 30/11; custodia externa e igualdad binaria comprobadas el 3/12; alcance integral y vigencia pendientes |
| Restauración aislada con evidencia independiente | Pendiente |
| Aceptación física de APK exacto | Pendiente de autorización del propietario |
| Protección contra contraseñas filtradas | Pendiente de resolución según disponibilidad del plan |
| Instalación de refuerzos en servidor DEMO | Bloqueada por respaldo/restauración |
| Producción y dinero real | No autorizados |

El conector actual no ofrece descarga de respaldo ni acceso PostgreSQL directo; no afirmar que los pasos operativos se ejecutaron. No pedir credenciales en chat. La consulta de Database Backups ya consta en la incidencia 81: plan Free sin respaldo programado incluido. No repetirla sin un cambio material; no restaurar sobre el origen. La [documentación oficial de respaldos](https://supabase.com/docs/guides/platform/backups) recomienda exportaciones externas regulares para proyectos gratuitos. No contratar servicios por defecto.
