# Aceptación física: LAB Cierre Android sin conexión
Estado: pendiente de compilación e inspección binaria. NO instalar antes de que el job autorizado termine en success y exista el artefacto exacto.
Fuente: 59ccedea1eaa3231c225e161d0bd208c4c035389.
Ejecución: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/50426991201

## Verificación antes de entrega
Registrar SHA256 de la APK, firma verificada, nombre de paquete com.monedamundial.labclosure y ausencia de android.permission.INTERNET en el binario. La firma de desarrollo no es una firma de distribución. No usar un artefacto anterior ni sustituir com.monedamundial.app.

## Aceptación manual Samsung (solo después de autorización del usuario)
1. Descargar el ZIP de artefactos de la ejecución exacta. Extraer moneda-mundial-lab-cierre.apk; comprobar hash cuando sea posible con la computadora. No introducir credenciales.
2. Instalar únicamente la candidata separada. Si Android muestra que va a actualizar la aplicación original, cancelar inmediatamente.
3. Abrir en modo avión: debe aparecer Moneda Mundial y el aviso CANDIDATA SIN RED / ACCESO FINANCIERO DESACTIVADO; no debe cerrarse ni quedar indefinidamente cargando.
4. Comprobar que iniciar sesión y crear cuenta están desactivados. No escribir correo ni contraseña.
5. Pasar a segundo plano y volver: debe ocultar la interfaz hasta continuar, sin mostrar datos de cuenta. Continuar debe volver a la pantalla segura.
6. Cerrar completamente y volver a abrir; confirmar arranque sin conexión y que la aplicación original sigue instalada. No borrar almacenamiento ni desinstalar la original.
Registrar dispositivo, versión Android, hash/revisión, cada resultado PASS/FAIL/NO_EVIDENCE y captura sin datos sensibles. No confundir estos seis pasos con pruebas ya ejecutadas.

## Límites y cierre
Esta APK permite aceptar instalación, arranque y barrera de conexión, no operaciones financieras. Todavía se requiere una candidata conectada a un LAB HTTPS autorizado y datos sintéticos, paridad de contratos RPC, validación de corrección de expiración y conciliación, autorización de despliegue y pruebas de integración física. No habilitar dinero real ni declarar el proyecto completo con la aprobación de esta APK.
