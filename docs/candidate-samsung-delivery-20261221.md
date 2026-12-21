# Entrega segura Samsung — candidata ReconcileLAB (21 diciembre 2026)

Estado: **NO AUTORIZADA PARA INSTALACIÓN NI ENTREGA**. Esta guía no constituye evidencia de pruebas ejecutadas.

## Expediente obligatorio antes de entregar
- Revisión Git exacta del build y enlace verificable a su ejecución.
- Resultado nuevo de 60/60 pruebas JavaScript, sin omisiones, sobre los blobs correspondientes a esa revisión.
- Evidencia de conciliación, replay y rechazo de duplicados en PostgreSQL desechable; no equivale a validación del servidor conectado.
- Auditoría de dependencias, hash del lock, versiones de herramientas y resultado de compilación.
- APK SHA-256 y certificado SHA-256 de laboratorio aprobado por canal independiente; no aceptar valores autodeclarados por el archivo descargado.
- Verificación binaria de paquete com.monedamundial.app.reconcilelab, permisos, firma, backup, arquitectura y modo no depurable.
- Evidencia de arranque en emulador aislado del mismo hash APK y revisión, más aceptación explícita de entrega.

## Intervención física posterior (manual)
1. Identificar la aplicación existente y conservarla. No desinstalar, borrar datos, restaurar copias ni sustituir su firma.
2. En Ubuntu, verificar el hash y la firma del APK contra el expediente aprobado. Si no coincide, detenerse.
3. Confirmar que el paquete independiente no está instalado en el Samsung. Si existe, detenerse para revisar identidad y estrategia de actualización; no forzar reemplazo.
4. Solo con autorización física, instalar la candidata independiente de una fuente verificada. Mantener protecciones Android activas; si el sistema rechaza la instalación, conservar el mensaje y revisar la causa sin eludirlo.
5. Abrir sin conexión y comprobar MONEDA MUNDIAL, CONEXIÓN DESACTIVADA y el aviso de que no se ejecutarán operaciones financieras. No iniciar sesión, introducir credenciales o probar transferencias.
6. Registrar modelo, versión Android, revisión, hash del APK, resultado de arranque y errores sin incluir cuentas, tokens o datos personales.

## Recuperación y criterio de parada
Si falla el arranque, firma, paquete o seguridad, cerrar la candidata y preservar la aplicación anterior. No borrar sus datos ni modificar saldos. Cualquier desinstalación de la candidata independiente requiere autorización explícita. Reproducir primero en emulador aislado y corregir en una nueva revisión, sin reutilizar resultados de otra APK.

El procedimiento actual no habilita las funciones conectadas. La prueba física solo evalúa esta candidata desconectada, no transferencias, conversión, autenticación o infraestructura real.
