# Procedimiento privado de aceptación del respaldo DEMO

Estado actualizado: exportación lógica cifrada y restauración local parcial verificadas por evidencia del titular. Recuperación integral y custodia independiente pendientes. Complementa DEMO-TECHNICAL-EXIT-GATE-20261130.md.

## 1. Intervención mínima del titular — prioridad Android

La consulta de Backups ya se efectuó: plan Free sin respaldo programado incluido. No repetir consulta, exportación ni ensayo parcial por rutina. No cambiar plan.

- Conservar el archivo cifrado .dump.gpg original y su copia en Descargas. Ambas copias están en el mismo Samsung; todavía no son custodia independiente.
- Opción preferida: usar una memoria USB-C existente o una memoria USB con adaptador OTG compatible. En Mis archivos > Descargas, seleccionar exclusivamente el respaldo cifrado, elegir Copiar (no Mover) y pegar en una carpeta privada de la memoria. No formatear la memoria ni borrar originales. Expulsar de forma segura y custodiar separadamente.
- Verificar privadamente la coincidencia binaria con el original mediante cmp o SHA-256 cuando el medio permita acceso desde Termux. Si Android no permite el acceso directo, verificar en una estación privada compatible; el tamaño coincidente por sí solo no demuestra identidad.
- Alternativa si no existe memoria: almacenamiento privado independiente ya disponible, con acceso restringido, MFA y únicamente el archivo cifrado. Antes de transferir fuera del teléfono confirmar que la frase de cifrado no estuvo expuesta; si hay duda, reemplazar el cifrado en privado con frase nueva y verificar integridad. No compartir enlaces, archivo, hashes o secretos por chat o GitHub. No adquirir servicios sin autorización.
- Conservar la frase de cifrado separada del archivo. Confirmar privadamente rotación de cualquier credencial de base de datos expuesta. Nunca pedir contraseñas.
- Una computadora no es requisito para la copia externa. Para el ensayo integral se debe identificar primero un ambiente aislado compatible con extensiones y roles, sea Android u otra estación privada. No declarar que Android soporta Vault sin comprobarlo. No utilizar CI con el respaldo real ni restaurar sobre la base de origen.

## 2. Restauración y comprobaciones
- Registrar privadamente alcance, hora de corte, versión PostgreSQL, compatibilidad de extensiones y roles, integridad del archivo si aplica y objetivo de pérdida admisible. Proteger la copia en almacenamiento cifrado con acceso restringido.
- En una estación Linux privada con Docker local y postgres:17 previamente disponible, para un archivo custom confiable y compatible: `bash scripts/verify-private-demo-backup.sh /ruta/privada/respaldo.dump`. No ejecutar contra una base alojada. El script restaura en contenedor sin red y revisa 25 referencias, seis huellas y rutas DEMO deshabilitadas. Un fallo o incompatibilidad NO equivale a prueba de pérdida de datos: exige investigar y repetir solo el control afectado en un ambiente compatible.
- Verificar por separado que el respaldo representa el corte correcto y contiene todos los esquemas y datos de negocio necesarios; cotejar conteos y conciliaciones agregadas contra evidencia privada del mismo corte, sin divulgar filas. Confirmar saldos, reservas, movimientos y referencias históricas. No aceptar conteos de fechas distintas como prueba de igualdad.
- Verificar Auth, roles globales, extensiones, configuración de proyecto y funciones externas según el alcance. El backup de base no contiene los objetos de Storage: si el proyecto los usa, verificar su copia y recuperación separadas. No habilitar integraciones salientes, correos ni pagos en la réplica. No guardar secretos en la bitácora pública.
- No aplicar los candidatos al origen mientras no haya evidencia de restauración completa compatible y autorización específica. La prueba sintética CI no reemplaza este paso.

## 3. Registro de aceptación (solo estado no sensible)
| Control | Estado inicial |
|---|---|
| Disponibilidad y fecha UTC verificadas | PENDIENTE |
| Destino aislado y costos autorizados si aplican | PENDIENTE |
| Restauración íntegra compatible | PENDIENTE |
| Catálogo y permisos coincidentes | PENDIENTE |
| Datos, corte y conciliación comprobados | PENDIENTE |
| Auth, Storage y dependencias revisados | PENDIENTE |
| Rutas reales deshabilitadas | PENDIENTE |
| Autorización específica de instalación DEMO | PENDIENTE |

Cualquier control pendiente mantiene bloqueada la promoción. No registrar hashes del respaldo, nombres de cuentas, datos personales, tokens ni archivos en este repositorio público. Mantener main y APK congelados. No repetir los cuatro casos sintéticos ya aprobados sin cambios materiales.

Referencias oficiales consultadas 30/11/2026:
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/clone-project
