# Procedimiento privado de aceptación del respaldo DEMO

Estado inicial: PENDIENTE. Este documento no registra un respaldo existente ni autoriza restauración o instalación. Complementa DEMO-TECHNICAL-EXIT-GATE-20261130.md y el verificador sintético aprobado en CI 46455600311.

## 1. Intervención mínima del titular
- En una computadora privada, abrir https://supabase.com/dashboard, seleccionar exclusivamente el proyecto DEMO y entrar a Database > Backups. Revisar fecha y tipo del respaldo disponible, sin pulsar Restore, activar PITR, cambiar plan ni crear proyectos.
- Si no hay copia disponible, registrar «no disponible». Si existe, registrar solamente fecha UTC y tipo (físico, lógico o PITR). No enviar capturas con identificadores, claves, usuarios, URLs de conexión ni archivos.
- Las copias físicas gestionadas no son archivos pg_dump. Para ellas, utilizar únicamente el procedimiento oficial de restauración en un destino nuevo aislado, previa autorización de costo. Nunca restaurar sobre el proyecto de origen.
- Una exportación lógica privada requiere autorización y estación segura; no usar CI ni subirla a GitHub. El formato personalizado de pg_dump es el único admitido por el verificador existente. No intentar pasar un SQL plano o respaldo físico a ese script.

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
