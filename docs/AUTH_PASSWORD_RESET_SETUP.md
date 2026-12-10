# Recuperación de contraseña — configuración y prueba

## Implementado en la app

- Botón “Olvidé mi contraseña” en el acceso.
- Solicitud por email mediante Supabase Auth, con respuesta genérica para no confirmar si un correo está registrado.
- Enlace profundo `com.monedamundial.app://auth/reset-password`.
- Intercambio PKCE del código por una sesión y formulario con confirmación de la nueva contraseña.
- PKCE requiere abrir el enlace en el mismo dispositivo donde se solicitó el restablecimiento, porque el verificador temporal se guarda localmente.
- Validación de enlace de recuperación, sesión, longitud mínima y coincidencia de contraseñas.

## Configuración pendiente en Supabase

En Supabase Dashboard → Authentication → URL Configuration, agrega esta dirección exacta en **Redirect URLs**:

```text
com.monedamundial.app://auth/reset-password
```

El enlace ya está registrado como esquema en `app.json`. No uses un comodín para producción. Si el proyecto usa una plantilla de email personalizada, confirma que su enlace respete la variable de redirección de Supabase.

## Prueba integrada requerida

Después de permitir la URL y generar una compilación Android con el esquema nuevo:

1. En el mismo teléfono Android donde se usará el enlace, solicita recuperación desde la pantalla de acceso.
2. Abre el correo y toca el enlace con la app cerrada; repite con la app abierta.
3. Verifica que la app muestre el formulario de nueva contraseña, no la billetera.
4. Envía una contraseña corta, contraseñas distintas y un enlace vencido; cada caso debe rechazarse con un mensaje claro.
5. Cambia la contraseña, cierra sesión e inicia sesión con la nueva.
6. Confirma que el enlace de recuperación no permite volver a cambiarla después de consumido.

La compilación CI confirma el bundle JavaScript, pero no comprueba la lista de redirecciones del proyecto ni el comportamiento del enlace en un teléfono. No se modificaron los ajustes de Supabase desde este cambio.

## Variante Android LAB Samsung — 2026-11-25

La compilación LAB usa un esquema distinto al de producción. Agregar también la URL exacta `com.monedamundial.lab.samsung://auth/reset-password` en Redirect URLs del proyecto de demostración. No sustituir la URL de producción ni usar comodines. La APK del run [45736122605](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/45736122605) pasó instalación y apertura en emulador, pero no recuperación por correo. No se requiere recompilar únicamente por agregar la URL permitida del esquema LAB ya incorporado. Verificar primero que la APK instalada corresponde al artefacto auditado. Ejecutar los casos anteriores con una cuenta de prueba cuyo correo sea accesible; no registrar contraseñas, enlaces de recuperación ni tokens en capturas o documentos. La configuración del dashboard y la prueba física permanecen pendientes.

## Refuerzo de seguridad — 26 de noviembre de 2026

Se serializa el intercambio de enlaces con el bloqueo de autenticación, se vincula el formulario a la identidad de recuperación y se descartan respuestas tardías de otra cuenta. Los cambios de identidad y el cierre de sesión limpian las contraseñas introducidas. `node scripts/test-password-recovery.cjs` comprueba nueve escenarios mediante sesiones simuladas. Los nueve escenarios pasaron al ejecutar los cuerpos de las funciones de App.js con un sustituto de URL y Supabase Auth. No sustituye la validación del SDK, el correo real ni la instalación física. La configuración del dashboard continúa pendiente. La actualización de App.js puede activar la compilación automática de LAB.

## LAB Unificado — 10 de diciembre de 2026

- La dirección exacta `com.monedamundial.unifiedlab://auth/reset-password` se añadió al listado de Redirect URLs del proyecto DEMO mediante su dashboard. No se cambió Site URL ni se eliminaron las rutas anteriores. La aplicación debe solicitar explícitamente esta dirección; el envío administrativo desde el dashboard no sustituye el flujo PKCE del dispositivo.
- La revisión `f777a1230c1956cd6abea480422ef819e8865f36` conserva el flujo PKCE del DEMO independiente y adapta el esquema al LAB Unificado, con mensajes genéricos de error. El LAB financiero permanece sin esta función. No se activó ningún flujo de dinero real.
- La APK anterior `91ac4217444222c9bc31ff40c9006ef641159fe7` conserva el bloqueo del envío de recuperación; no usarla para solicitar otro correo.
- La validación automatizada usa transporte simulado, sin envío real de correo. La compilación candidata, la recepción de correo, la apertura del enlace y el cambio de contraseña real de una cuenta ficticia aún requieren aceptación.
- Tras instalar la APK validada sin borrar sus datos, entrar a DEMO, solicitar un enlace nuevo desde el mismo teléfono y abrir únicamente el mensaje reciente. Si aparece el selector al regresar, elegir DEMO, no LAB financiero. Si aparece el sitio antiguo, no compartir la URL ni introducir credenciales allí; detener la prueba y revisar la plantilla de correo y la redirección efectiva. El usuario introduce su nueva contraseña localmente; nunca se registra en el repositorio ni en capturas.
- La ruta de recuperación no debe cambiarse a un comodín, ni debe cambiarse Site URL sin revisar también las otras rutas de autenticación. No repetir movimientos contables para comprobar un cambio de contraseña.
