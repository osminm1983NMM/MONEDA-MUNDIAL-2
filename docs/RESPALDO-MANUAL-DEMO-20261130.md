# Respaldo manual DEMO — procedimiento controlado

Estado: procedimiento preparado, **no ejecutado**. No sustituye un respaldo ni acredita restauración.
Referencia oficial: https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore

## Preparación
Usar equipo privado con Supabase CLI, Docker y psql. Revisar sus versiones y ayuda. Obtener conexión PostgreSQL por Session pooler desde el panel y configurar credenciales localmente; nunca enviarlas al chat, GitHub, capturas o logs. No usar service_role como contraseña de PostgreSQL. No resetear contraseña sin autorización. Crear carpeta privada fuera del repositorio, con permisos restrictivos, almacenamiento cifrado y espacio suficiente. No subir dumps a Actions, GitHub ni servicios públicos.

Antes de exportar, acordar ventana sin escrituras de aplicación y verificar ausencia de trabajos concurrentes; tres dumps separados no garantizan una instantánea común si hay escrituras. El manifiesto de lectura debe corresponder al mismo estado estable. Si no se puede garantizar, detenerse y definir captura consistente. No deshabilitar servicios ni bloquear usuarios sin autorización.

## Captura
Seguir la guía oficial con los comandos de roles, esquema y datos (incluidos los filtros de Storage indicados por Supabase). Usar únicamente conexión de origen verificada. Conservar archivos de forma privada, verificar que los comandos terminan correctamente, calcular SHA-256 de cada archivo y guardar fecha, versión de herramientas y manifiesto de scripts/audit/demo-backup-restore-manifest.sql. No mostrar contenido de auth ni datos personales. Revisar cambios personalizados de auth/storage, extensiones y migraciones; exportarlos según guía oficial si aplica. Verificar Storage por separado; actualmente no había objetos en la auditoría del 30 nov, pero revalidar antes de exportar.

## Restauración de ensayo
Solo destino nuevo e independiente, autorizado, con costos previamente aceptados si existen. Confirmar que su referencia no es DEMO ni LAB existente. Mantener acceso privado y evitar que se envíen correos o se ejecuten integraciones externas. Seguir la restauración oficial en transacción con ON_ERROR_STOP; no ignorar errores. Revisar roles, políticas, extensiones y objetos personalizados de auth/storage. Las sesiones restauradas no deben permitir acceso no autorizado; gestionar rotación y revocación en destino, no en origen. Revisar funciones Edge, configuración de Auth y secretos por separado; no se copian automáticamente por dump.

## Criterios de aprobación
- Verificar hashes de archivos antes de restaurar y registrar éxito de restauración.
- Comparar manifiestos de origen y destino: 42 tablas de aplicación y cuatro relaciones auth/storage de control; cualquier diferencia se investiga, no se descarta.
- Comparar esquema y permisos, verificar 14 funciones y seis relaciones/10 políticas originales con los controles preexistentes, conciliación de billeteras y reservas, restricciones y referencias. Conteos iguales por sí solos no demuestran igualdad de datos.
- Comprobar autenticación y acceso de prueba en destino aislado, sin mostrar credenciales; verificar que una cuenta no accede a otra.
- Registrar evidencia de integridad y ubicación privada de copia, sin subir datos.
- Mantener bloqueo de instalación DEMO hasta aprobación de recuperación y autorización del propietario.

La APK exacta ya mostró saldo 9911 MWD y reservado 0; no repetir esa prueba física rutinaria.
