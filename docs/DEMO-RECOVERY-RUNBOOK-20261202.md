# DEMO — procedimiento de respaldo y recuperación (2026-12-02)

Estado reconciliado el 3 de diciembre: **existe evidencia histórica de exportación lógica cifrada y restauración parcial privada del 30 de noviembre**, según [incidencia 81](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/issues/81) y [registro técnico de la rama de auditoría](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/blob/2314d7e5c5654dcda55d1ea77c29a6a8503df413/docs/DEMO-TECHNICAL-EXIT-GATE-20261130.md). Esta rama no ha recibido el archivo ni verificado sus bytes, vigencia o recuperación integral; no afirmar que el respaldo no existe. Organización Supabase verificada en plan gratuito. No activar dinero real ni aplicar cambios hospedados. La candidata APK verificada permanece intacta.


## Actualización operativa — 8 de diciembre de 2026

El registro de la sesión de trabajo en la computadora indica Ubuntu/WSL y Docker preparados, imagen local `supabase/postgres:17.12.0.006`, servidor temporal PostgreSQL 17.12 y comprobación de disponibilidad de Vault 0.3.1, pg_stat_statements 1.11, pgcrypto 1.3 y uuid-ossp 1.1. No se dispone aquí de acceso directo a esa estación ni se acredita todavía la identidad y preparación de un destino persistente para recuperación integral. No repetir la descarga o instalación por rutina.

**Bloqueo operativo:** el intento de descifrar el archivo histórico fue cancelado porque el titular no recuerda la frase de cifrado. No certificar su recuperabilidad actual. Conservar el original y sus copias cifradas; no intentar adivinar ni pedir la frase en chat. Preparar una exportación actualizada con frase nueva, exclusiva y conservada por el titular en un gestor privado. La renovación no vuelve recuperables las copias antiguas.

### Preparación local sin atajos de teclado (Windows + Ubuntu/WSL)

El registro de la sesión de computadora indica que se localizaron dos archivos cifrados de aproximadamente 196 KB y quedó pendiente copiar el segundo al directorio privado. No se ha confirmado que la copia terminara. El siguiente comando abre el destino desde Ubuntu, sin mostrar credenciales, descifrar ni modificar los originales:

```bash
mkdir -p "$HOME/mwd-private-backups" && chmod 700 "$HOME/mwd-private-backups" && cd "$HOME/mwd-private-backups" && explorer.exe .
```

Usar dos ventanas del Explorador: en la de origen, clic derecho sobre el archivo cifrado y seleccionar Copiar; en la ventana del destino, clic derecho en un espacio vacío y seleccionar Pegar. No elegir Reemplazar si ya existe un archivo con el mismo nombre; conservar ambos originales. No trasladar archivos descifrados a Descargas ni a una carpeta sincronizada. En Ubuntu, comprobar privadamente el archivo copiado con el comparador existente y confirmar acceso restringido; igualdad binaria no acredita descifrado ni restauración. BitLocker reportado activo no sustituye GPG ni verificación de custodia. La ubicación WSL sigue siendo local al equipo, no una copia físicamente independiente.

No declarar pérdida definitiva de la frase histórica: únicamente consta que el titular no la recuerda y no se acreditó el descifrado actual. Si no se puede recuperar de su gestor privado, crear un respaldo actualizado antes de cualquier cambio alojado. No solicitar frases, archivos ni capturas con datos privados en el chat.

### Reanudación coordinada en computadora privada

1. Usar el procedimiento de la sección 1 para confirmar origen DEMO y destino independiente; no reutilizar un contenedor temporal eliminado ni confundir disponibilidad de extensiones con restauración. Revisar los servicios locales `mwd_demo_source` y `mwd_demo_isolated_restore` sin revelar credenciales. El diagnóstico `scripts/check-demo-recovery-destination.py` exige clústeres distintos, versión 17, extensiones compatibles y destino vacío.
2. Acordar una ventana coherente sin escrituras, y generar el nuevo paquete privado de roles, esquema, datos y captura de origen según la sección 2; conservar cifrado fuera de Git. No sobrescribir el respaldo histórico. Verificar descifrado del nuevo paquete en un entorno privado y una copia independiente. No iniciar este procedimiento en Codespaces o CI.
3. Restaurar exclusivamente en el destino compatible verificado y aplicar las comparaciones de datos, estructura, permisos y servicios ya preparadas. La aceptación funcional de Auth y Storage requiere un entorno de servicios compatible, no solamente el servidor PostgreSQL.
4. Mantener separadas las propuestas financieras de la rama de revisión. No integrar ni instalar refuerzos hospedados hasta disponer de evidencia de recuperación y autorización.

No se ha ejecutado una exportación, descifrado, restauración ni prueba en esta actualización de GitHub. El estado sigue PENDIENTE de la estación privada. El próximo bloque operativo comienza por preparar el respaldo actualizado, no por repetir la instalación de Ubuntu o Docker.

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

En una estación autorizada, desde la rama de recuperación, ejecutar `bash scripts/preflight-demo-recovery.sh 17` únicamente si se ha confirmado que el servidor origen usa PostgreSQL 17; sustituir 17 por su major verificado en caso contrario. Este diagnóstico comprueba presencia de Docker, Supabase CLI, GPG y Node, exige Python 3.9 o posterior para la captura suplementaria y, como política conservadora, la misma versión mayor de psql, pg_dump y pg_restore. No abre conexiones, instala software ni restaura archivos. En Codespaces o GitHub Actions devuelve 3 (solo trabajo sintético); la ausencia de esas variables no certifica que el equipo sea privado. No subir respaldo, secretos ni conexión privada a Codespaces.

Códigos: 0 = herramientas presentes, no autorización de recuperación; 1 = requisitos faltantes o incompatibles; 2 = argumento inválido; 3 = nube detectada. La disponibilidad real de Docker, configuración, extensiones y aislamiento del destino deben comprobarse por separado. Actualización del diagnóstico: [5027f34](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/5027f34d2c7dd84d53e50600c47edb9581af9c31). Se comprobaron los dos blobs exactos del repositorio con Git hash-object, sintaxis Bash y 10/10 escenarios con herramientas simuladas; ninguno requiere red ni datos privados. No acredita ejecución en el Samsung ni disponibilidad real de un destino compatible. El rechazo de nube ocurre antes de invocar herramientas. Siete casos sintéticos (compatibilidad, incompatibilidad, argumento inválido, Codespaces, Actions, herramienta faltante y versión desconocida) aprobados localmente sobre el código exacto de [3376435](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/33764354dd4c29b083fdb66c2105d51a29cb9ffa); prueba reproducible en [dc55e04](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/dc55e0477b2f4eafc030b6de0762b3922e160a86). No se ha ejecutado el diagnóstico sobre la estación privada del titular ni se ha certificado recuperación real.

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

### Comparación suplementaria de permisos, roles y Auth/Storage — captura unificada

Las tres auditorías revisadas se encuentran en esta rama. La captura unificada consulta los 31 controles en una transacción PostgreSQL REPEATABLE READ READ ONLY por entorno y valida los resultados antes de escribirlos. El manifiesto capture.json se crea al final, con SHA-256 de cada CSV, SQL ejecutado, etiqueta de recuperación y entorno declarado. El comparador rechaza capturas sin manifiesto, archivos alterados, entornos invertidos, puntos de recuperación diferentes o revisiones SQL diferentes. No reutilizar capturas anteriores sin este contrato.

Ejecutar exclusivamente desde la misma revisión en una estación privada autorizada. Verificar de forma independiente los servicios PostgreSQL configurados y mantener la ventana sin escrituras durante respaldo y captura del origen. El directorio padre debe existir, estar fuera del repositorio, cifrado y tener permisos 0700; los directorios de captura deben ser nuevos e inexistentes. Usar una etiqueta no sensible de recuperación de 1 a 128 caracteres ASCII alfanuméricos, punto, guion o guion bajo. No subir archivos, manifiestos o secretos a GitHub o Codespaces.

```bash
python3 scripts/capture-demo-restore-permissions.py source "$SOURCE_AUDIT_DIR" "$RECOVERY_POINT"
# Solo después de restaurar y verificar la identidad del destino aislado:
python3 scripts/capture-demo-restore-permissions.py isolated_restore "$RESTORED_AUDIT_DIR" "$RECOVERY_POINT"
python3 scripts/compare-demo-restore-permissions.py "$SOURCE_AUDIT_DIR" "$RESTORED_AUDIT_DIR"
```

Si un comando falla, detenerse y conservar los originales sin reutilizar el directorio incompleto. Un manifiesto local comprueba consistencia interna, no es una firma de autenticidad ni acredita la identidad de los servidores o un punto de recuperación común. No sustituye las pruebas funcionales de Auth/RLS, la recuperación de extensiones y servicios ni el comparador v4. El contrato nuevo está guardado en GitHub; falta verificar su ejecución completa sobre un entorno PostgreSQL compatible y con respaldo privado autorizado. No desplegar todavía.

### Evidencia de validación del contrato de captura suplementaria

La [ejecución 47224341177](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47224341177) terminó con success para la revisión b6da66f6f4311f45430ed7b0bf54d8523d64475d. Se aprobaron los 12 casos de regresión del manifiesto y la captura con archivos sintéticos y psql simulado; no se ejecutaron consultas al servidor alojado. La comparación de esa revisión con la candidata Android congelada 68d4fc1650a706aa9bc225041505b178577109dd registra 39 commits por delante, ninguno por detrás y 23 archivos exclusivamente de auditoría, CI, documentación y pruebas. No recompilar Android ni repetir pruebas aprobadas por esta actualización. El control de restauración integral continúa bloqueado por la necesidad de un destino privado compatible con extensiones y una exportación recuperable vigente. El manifiesto no autentica la procedencia ni certifica Auth/RLS funcional.

### Inventario del entorno de destino — comprobación de 3 de diciembre

Se consultó únicamente metadatos del proyecto DEMO en Supabase, sin ejecutar RPC, leer datos personales ni modificar configuración. El motor alojado es PostgreSQL 17 (17.11.0.003). Extensiones instaladas: plpgsql 1.0 (pg_catalog), supabase_vault 0.3.1 (vault), pg_stat_statements 1.11, pgcrypto 1.3 y uuid-ossp 1.1 (estas tres en extensions). La lista de Edge Functions del proyecto estaba vacía. Solo aparece la rama principal del proyecto DEMO; no se dispone de una rama de recuperación independiente. Existe un proyecto distinto de laboratorio financiero en PostgreSQL 17.12, que no es un destino autorizado para restaurar el DEMO. No se creó, pausó ni reutilizó ningún proyecto o rama.

Por tanto, la restauración local parcial de PostgreSQL 18.2 no satisface la política de compatibilidad revisada. Para cerrar esta puerta, conseguir acceso autorizado a una estación privada con una pila Supabase aislada compatible con PostgreSQL 17 y las extensiones inventariadas, o aprobar por separado un destino gestionado dedicado y sus condiciones de coste y privacidad. Verificar también configuración Auth/Storage y credenciales de servicio sin publicar valores. No tratar la lista vacía de Edge Functions como certificación de toda la configuración externa. El conector disponible permite inspeccionar metadatos y ejecutar SQL, pero no transferir el archivo cifrado privado desde el teléfono ni realizar un pg_restore. No crear recursos de pago ni reutilizar el laboratorio financiero sin autorización. Los controles sintéticos ya aprobados no deben convertirse en nuevas rondas de pruebas sin un cambio de alcance.

### Validación SQL suplementaria aprobada — 3 de diciembre

La [ejecución 47225167207](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47225167207), revisión e602c53a2be1a43165a1e800a36cd83966333f00, terminó con success. El trabajo isolated-postgres ejecutó las tres consultas suplementarias en PostgreSQL 17 desechable, con 31 resultados, y verificó detección de cambio de privilegios, atributos de roles y sesión huérfana, además de igualdad tras revertir los cambios. Los contenedores se detuvieron correctamente. Esta evidencia complementa los 12 casos de manifiesto y captura simulada previamente aprobados, pero no demuestra restauración de Supabase ni autenticación funcional. No ejecutar de nuevo estas pruebas sin cambio de alcance. Para la recuperación real aún falta un destino privado compatible y un respaldo vigente y completo. No autorizar instalación hospedada hasta cumplir los controles operativos.

### Alternativa de recuperación sin Docker — investigación del 3 de diciembre

La [documentación oficial de runtimes](https://supabase.com/docs/guides/local-development/docker-and-native-runtimes) describe un runtime nativo experimental, sin Docker, para Linux amd64/arm64 con glibc >= 2.35 y macOS Apple silicon. Android/Termux no aparece como plataforma soportada. El [proyecto PRoot-Distro](https://github.com/termux/proot-distro) permite un entorno Linux de usuario en Android, pero no proporciona aislamiento de red/procesos equivalente a Docker. La compatibilidad de la pila Supabase completa dentro de PRoot en el Samsung no está acreditada.

Posible vía sin coste adicional: evaluar primero un Linux privado compatible con el runtime nativo, o una distribución Linux dentro del teléfono únicamente como ensayo sintético experimental. No relajar el preflight de recuperación vigente, no usar root del teléfono, no copiar respaldos ni credenciales a dicho entorno antes de verificar versión exacta del servidor, extensiones, servicios, permisos, almacenamiento privado, aislamiento de red y funcionamiento de Auth/Storage. La preparación debe usar un proyecto local nuevo, sin vincular al DEMO remoto, sin datos privados y sin acceso externo de los servicios. Si falla un requisito, detenerse; no repetir el ensayo parcial de PostgreSQL 18.2 como prueba integral.

La [clonación gestionada](https://supabase.com/docs/guides/platform/clone-project) exige plan de pago con respaldos físicos y genera coste adicional; la restauración binaria también puede iniciar jobs externos automáticamente. No es una alternativa gratuita demostrada ni autorizada. La [restauración lógica oficial](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) sigue siendo alternativa con destino separado previamente autorizado, tratamiento de roles, extensiones, Auth, Storage y secretos. No reutilizar el LAB financiero.

Resultado: ruta nativa identificada, pendiente de comprobar su viabilidad real; no se instaló software, creó un proyecto, transfirió información ni contrató un servicio. La puerta de recuperación integral sigue BLOQUEADA. Se conserva el respaldo cifrado y la APK actual.

### Diagnóstico nativo sin conexión — validación del 3 de diciembre

El archivo [preflight-demo-native-lab.sh](../scripts/preflight-demo-native-lab.sh), revisión e9bf8791f434652f47a46e3670ac83ceeb25932b, blob f528f9b7462f47dc265ee619f2a8a22d86ac6a4b, se reconstruyó localmente y se verificó la huella Git exacta. Bash aprobó la sintaxis; diez escenarios con comandos simulados aprobaron la detección ARM64/glibc compatible, indicadores Android, glibc insuficiente y desconocida, PostgreSQL incompatible y versión desconocida, Supabase ausente, Codespaces, Actions y argumento inválido. No se conectó a una base ni se usaron datos privados. Código 4 indica diagnóstico informativo, nunca autorización de recuperación; 3 indica nube detectada; 2 argumentos inválidos. No se verificó ejecución en Samsung ni compatibilidad del runtime. No repetir validaciones sintéticas sin cambios materiales. Próximo paso operativo: ejecutar diagnóstico en el entorno privado del titular y evaluar un destino compatible, sin acceder al respaldo ni instalar servicios hasta verificar requisitos. Mantener bloqueada la promoción.

### Protección de captura privada frente a entornos de nube — validación del 3/12

[CI 47250970170](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47250970170), revisión `b67a77cee41b272d23cd3740b344be7628f31962`, trabajos 144766281163 y 144766281555 completed/success. La captura principal ahora rechaza los indicadores CODESPACES=true y GITHUB_ACTIONS=true antes de comprobar rutas privadas o conectar por psql, tanto para origen como para destino. Logs: 19 controles de captura, 32 de comparación, 7 del manifiesto, 9 de copias cifradas y 5 de aislamiento LAB aprobados (72 controles sintéticos); además, SQL y pg_dump/pg_restore de fixture en dos clústeres PostgreSQL 17 distintos con origen detenido, aprobados. El rechazo por variables no certifica privacidad del equipo. No se comprobó identidad de servidores privados reales, no se recuperó el respaldo del titular ni se usaron datos privados. Mantener bloqueo de promoción y no repetir estas validaciones sin cambios materiales.

### Identidad independiente de clústeres — control preventivo

Antes de cualquier restauración lógica, en el entorno privado autorizado y con los servicios PostgreSQL `mwd_demo_source` y `mwd_demo_isolated_restore` previamente configurados y verificados por el operador, ejecutar `python3 scripts/check-demo-recovery-identity.py`. El diagnóstico consulta `pg_control_system()` en transacciones de solo lectura; exige identificadores de clúster distintos y PostgreSQL 17 en ambos extremos. No imprime identificadores ni credenciales. Si no hay permisos para la consulta, falla la conexión, hay discrepancias o no se puede confirmar el destino, detenerse; no ampliar permisos del origen automáticamente. Un PASS es un control adicional, no una autorización: verificar por separado proyecto, host, destino vacío, aislamiento, extensiones y servicios, y comprobar de nuevo la configuración efectiva inmediatamente antes de restaurar. No usar el LAB financiero. La herramienta no ejecuta pg_restore ni impide por sí sola una restauración manual.

Validación [CI 47251419205](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47251419205), revisión `6b657aa23a1be26f0828e9a6dc09c7120c86ecca`, job 144767819431: completed/success, 7/7 pruebas con psql simulado. No acredita acceso a pg_control_system() en el DEMO alojado ni identidad de servidores reales. No se consultó el respaldo privado. No repetir sin cambios materiales.

### Disponibilidad del diagnóstico de identidad en origen alojado — 3/12

Consulta agregada BEGIN READ ONLY / COMMIT en DEMO mediante conector SQL: current_user=postgres, major=17, EXECUTE de pg_catalog.pg_control_system() disponible. La llamada efectiva devolvió identity_read_ok=true, read_only=true, expected_major=true sin devolver el identificador. Los roles anon y authenticated también tienen EXECUTE de esta función de catálogo; este dato no acredita exposición mediante Data API y no justifica modificar permisos de catálogo del sistema. No se consultaron filas de clientes, credenciales ni identificadores de clúster. No se comprobó conexión mediante psql desde el equipo privado, identidad del destino o igualdad/diferencia entre servidores reales. No ampliar permisos ni repetir la consulta sin cambios materiales. La recuperación integral sigue bloqueada.

## 4. Puertas de cierre

| Puerta | Estado |
| --- | --- |
| APK candidato aad5a6d / emulador | Aprobado en [CI 47258272917](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47258272917); integridad y compatibilidad de firmas documentadas el 4/12 |
| Captura y comparación, contrato v4, controles sintéticos | [Aprobado en CI 47110898072](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47110898072) |
| SQL de huellas de seguridad sobre PostgreSQL 17 sintético | [Aprobado en CI 47111197212](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47111197212) |
| Exportación y recuperación independiente de fixture PostgreSQL 17 | [Aprobado en CI 47112053621](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47112053621), origen apagado; no incluye las 42 tablas del proyecto alojado ni Auth real |
| Exportación privada | Evidencia histórica del 30/11; custodia externa e igualdad binaria comprobadas el 3/12; alcance integral y vigencia pendientes |
| Restauración aislada con evidencia independiente | Pendiente |
| Aceptación física de APK exacto | 68d4fc1 parcial; aad5a6d pendiente de autorización y aceptación diferencial según [registro vigente](ANDROID-LAB-ACCEPTANCE.md) |
| Protección contra contraseñas filtradas | Pendiente de resolución según disponibilidad del plan |
| Instalación de refuerzos en servidor DEMO | Bloqueada por respaldo/restauración |
| Producción y dinero real | No autorizados |

El conector actual no ofrece descarga de respaldo ni acceso PostgreSQL directo; no afirmar que los pasos operativos se ejecutaron. No pedir credenciales en chat. La consulta de Database Backups ya consta en la incidencia 81: plan Free sin respaldo programado incluido. No repetirla sin un cambio material; no restaurar sobre el origen. La [documentación oficial de respaldos](https://supabase.com/docs/guides/platform/backups) recomienda exportaciones externas regulares para proyectos gratuitos. No contratar servicios por defecto.

### Validación del protocolo de identidad con PostgreSQL 17 real — 3/12

Revisión 00e0ff359b1d9fc74ad9a1e9e9abc1b360c4d746: se separa la comparación de dos observaciones de la entrada operativa, sin debilitar la prohibición de ejecución privada en CI. [CI 47259073662](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47259073662) aprobó las siete regresiones simuladas después de esa refactorización. Nuevo ensayo [47259073810](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47259073810): completed/success; cuatro casos reales aprobados (job 144793735135). Dos servicios PostgreSQL 17 desechables y perfiles psql temporales exclusivos de loopback, sin respaldo ni credenciales privados. Comprueba observaciones de clúster distintos, alias del mismo clúster, fallo de autenticación y rechazo de la entrada operativa en CI. No imprime identificadores, no restaura archivos y no acredita identidad del origen/destino real. No usar servicios de CI para restauración privada. Continúa pendiente una estación privada compatible y verificación integral de recuperación.

### Captura suplementaria v2 con identidad del clúster en la misma transacción

Revisión af6d8d2f28577694a5fda0f4787daecebef7d3d3: las capturas suplementarias de 31 controles incorporan una huella SHA-256 de identidad del clúster y validación de major 17 dentro de la misma transacción de lectura. El comparador exige manifest version 2 y huellas de clúster distintas, además de punto de recuperación, SQL y archivos válidos. Rechaza manifiestos v1; conservar los anteriores y efectuar una nueva captura suplementaria de ambos entornos únicamente al disponer del punto de recuperación y destino autorizado. No modificar respaldos existentes, no regenerar manifiestos para eludir el control. El contrato v4 de captura principal no cambia. Mantener huellas privadas; no publicar identificadores o digests. La huella no autentica por sí sola el origen, la ubicación, el instante común ni la integridad frente a manipulación deliberada. [CI 47259345773](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47259345773): 15/15 pruebas sintéticas aprobadas. [CI 47259346053](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47259346053): success, identidad y 31 controles SQL comprobados en PG17 desechable. No se consultó ni modificó Supabase alojado; recuperación real pendiente.


### Protección de entrada del comparador principal — 4 de diciembre

[Revisión 432c3e8](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/432c3e8fd310f11e51a2131e975c3d2aa00c405e): el comparador operativo v4 rechaza Codespaces y GitHub Actions antes de abrir capturas, exige directorios privados 0700 fuera del repositorio y archivos regulares 0600 del operador, sin enlaces finales simbólicos o duros. Limita la lectura a 1 MiB, comprueba cambios de tamaño y tiempos durante la lectura, exige UTF-8 válido y rechaza el mismo inode de origen y destino. Los errores de entrada se informan sin rutas o contenido privado. La función pura compare y el modo --self-test conservan su contrato. Los archivos válidos v4 no requieren recaptura por este cambio. No confundir igualdad de archivos con identidad independiente de clúster ni con una restauración completa. La revisión se guardó en la rama de recuperación; validación diferencial pendiente, sin nueva ejecución CI ni pruebas físicas. No modificar main, servidor DEMO ni APK por este cambio de herramienta.


### Protección coordinada del comparador y manifiestos — 4 de diciembre

[16e3374](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/16e3374da297831ec5047d7214beb2bbeb068515) añade 15 controles de entrada privada al comparador. [CI 47355342459](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47355342459), trabajos synthetic y postgres-security success, registra 47 controles del comparador (32 anteriores + 15 nuevos), 19 de captura, 7 de manifiestos, 9 de copias cifradas y 5 de aislamiento LAB, sin fallos. [4c212ff](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/4c212ff02fe1126d0eef864d18358970144f0785) bloquea el CLI de manifiestos en nube antes de abrir archivos, rechaza UTF-8 inválido y limita las lecturas al tamaño original. [69cfb00](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/69cfb00e4ce7efc226f57f9db0d5a68f32519539) añade regresiones para esos controles. [CI de revisión final 47355495686](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47355495686): Ambos trabajos (145118783413 synthetic y 145118784125 postgres-security) completados con success. Logs de la revisión exacta: 19 controles de captura, 47 de comparación, 9 de manifiestos, 9 de copias cifradas y 5 de aislamiento LAB; total 89 controles sintéticos, cero fallos. El trabajo SQL confirma detección de sustituciones con igual recuento, huérfanos, almacenamiento vacío e igualdad determinista, además de pg_dump/pg_restore sintético entre clústeres distintos con origen detenido. No acredita recuperación integral del proyecto privado. La API de módulos sigue disponible para fixtures sintéticos; no es una barrera absoluta frente a uso deliberado. No cambia el formato de respaldos ni los contratos v4/v2. No se hicieron nuevas pruebas físicas, escrituras en Supabase, compilaciones Android ni fusión de main. Restauración privada integral pendiente; conservar el bloqueo de despliegue.


### Puerta de destino fresco y extensiones — 4 de diciembre

[Revisión 5ebe60e](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/5ebe60ef99c0a04ce9e11ac69e30db982eb3d521): antes de restaurar en un destino privado previamente autorizado, ejecutar localmente `python3 scripts/check-demo-recovery-destination.py` con los mismos dos servicios psql del control de identidad. Consulta en transacciones de solo lectura, con RLS desactivado para fallar si la cuenta no puede observar todas las filas. Exige clústeres distintos PostgreSQL 17, inventario de 42 tablas de origen y cinco extensiones con versiones y esquemas revisados. Bloquea destino con esquemas mwd_, objetos públicos propios, usuarios, identidades, sesiones, buckets, objetos de Storage o secretos de Vault; también bloquea cambios del inventario de origen o Vault no vacío. Solo comunica PASS/BLOCKED y no devuelve valores privados ni identificadores. No crea recursos, no escribe SQL, no instala extensiones ni restaura archivos. No acredita aislamiento de red, configuración de servicios, igualdad de todos los objetos administrados, vigencia del respaldo ni autorización; las extensiones adicionales en destino deben revisarse antes de restaurar. La comprobación de destino es anterior al restore, no se exige que el destino restaurado permanezca vacío. Si falla, no relajar el control ni borrar datos; revisar diferencias en privado. No usar el LAB financiero. [CI de regresiones sintéticas](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/92e6a3f99bc2e3d925fc79266be91bfc4642b80f) preparada; ejecución real del SQL en entorno privado pendiente. [CI 47357475177](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47357475177), job 145125742506, success: 26 controles sintéticos aprobados sin conexión. Se añadió una validación separada de la consulta exacta en PostgreSQL 17 desechable ([5587fb3](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/5587fb3e8153abcc7b276662f3fe0d9bfecc79bb)), con tablas de prueba para verificar inventario vacío, poblado, retorno a línea base y rechazo ante esquema o extensiones faltantes. No simula funcionalidad Supabase/Vault ni utiliza datos reales. [CI 47360970296](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/47360970296), job 145138052395, completed/success: cinco controles reales sobre PostgreSQL 17 desechable aprobados (entrada privada bloqueada en CI, SQL exacto y rechazo de extensiones ausentes, detección de inventario poblado, retorno determinista a línea base y rechazo de esquema incompleto). No demuestra que exista un destino Supabase compatible ni prueba restauración privada. Sin cambios de APK, servidor o respaldos existentes.


## 5. Secuencia de cierre operativo — 4/12 (vigente)

La validación de herramientas queda congelada en las revisiones aprobadas citadas arriba. No repetir CI ni ampliar controles sin un defecto material o cambio de alcance. Se separan dos vías independientes:

| Paso | Acción pendiente | Evidencia de salida |
| --- | --- | --- |
| A1 | Autorizar comprobación física diferencial de aad5a6d en Samsung; mantener datos y versión previa si Android rechaza actualización. | Compilación visible, acceso a ambas cuentas existentes, aislamiento, LAB financiero y ocultación de datos ante fallo de verificación. |
| B1 | Elegir estación privada compatible o destino dedicado autorizado; no usar Codespaces, CI ni LAB financiero. | PostgreSQL 17, extensiones revisadas, servicios aislados, acceso privado y coste autorizado si aplica. |
| B2 | Confirmar respaldo vigente; conservar el cifrado anterior. | Punto de recuperación común, alcance y custodia independiente; nueva exportación privada si no hay cobertura de cambios posteriores. |
| B3 | Ejecutar preflight, identidad y destino fresco antes del restore. | PASS de controles; verificación independiente de destino y configuración de servicios. |
| B4 | Restaurar en destino aislado y comparar capturas v4 y suplementarias v2. | Igualdad de inventarios, permisos y datos; Auth/Storage funcional y conciliación sin errores. |
| B5 | Revisar instalación de refuerzos de servidor y reversión ya ensayada; solicitar autorización de instalación. | Revisión explícita de migraciones, respaldo recuperable, permisos y rollback. |

La aceptación física A1 no autoriza B5; B4 tampoco autoriza dinero real. Las evidencias de respaldo parcial, CI, APK y emulador se conservan. La estación privada y los archivos cifrados no son accesibles desde el conector GitHub. No fabricar una restauración integral ni contratar servicios por defecto. El bloqueo operativo no se resuelve creando más pruebas sintéticas.
