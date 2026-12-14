# Android DEMO: integración de recuperación

Borrador independiente derivado de `3d37a2853e99173e1e187fe346fca4e1e92b22f3`.

Contiene la materialización de las propuestas de cuarentena, inicio protegido, callbacks financieros, permisos administrativos, persistencia de referencias y conciliación de conversiones. Se comprobaron exclusivamente los límites de sustitución durante la generación del código. No se ejecutaron pruebas, compilaciones, migraciones ni llamadas financieras. No es una APK aprobada.

Antes de integrar: revisar el diff, adaptar pruebas existentes al contrato de conciliación y ejecutar aceptación aislada autorizada; comprobar el contrato alojado sin escrituras y probar Android físico cuando corresponda. Mantener dinero real deshabilitado. No fusionar automáticamente.

## Preparación de validación (sin ejecución)

Se adaptaron los tres archivos de pruebas de conversiones y retiros al contrato de conciliación y a la nueva barrera de identidad. Se añadieron casos de respuesta perdida, rechazo sin conciliación, importe inconsistente, contradicción y señal de dinero real. Queda pendiente ejecutar y revisar estas pruebas, además de adaptar los demás ensayos de autenticación y transferencias. Ningún resultado de aprobación se declara en este commit.

## Preparación de autenticación y transferencias

Se actualizaron los dos ensayos existentes para usar la cuarentena persistente, salida confirmada, nueva barrera de identidad y almacenamiento local con ausencia explícita. Se añadieron casos de salida fallida, evento de recuperación no solicitado, referencia corrupta y pérdida de verificación antes del envío. No ejecutados. Revisar el resto de las pruebas y los flujos de CI antes de aprobar la candidata.

## Preparación de compilación y staging

La candidata materializada usa App.js (blob `8ee2c12b04728f2fdff1f2be79eedd586ca62d86`) y recovery-quarantine.js (blob `195a64bffb8d55e1ce3888068841766da930c864`). El procedimiento anterior demo-recovery-candidate-apk-20261210.yml está fijado a una versión anterior y **no debe reutilizarse para esta candidata**. Se adaptó el staging y sus ensayos manuales para usar el código materializado, exigir el módulo de cuarentena, preservar redirección y paquete LAB, y no cambiar el módulo financiero alojado. Queda pendiente revisar el resto de regresiones, autorizar y ejecutar validación aislada, y preparar el flujo de compilación exacto con hashes actualizados y aprobación explícita. No se disparó ningún workflow ni se compiló APK.

## Plantilla de compilación interna (inactiva)

`scripts/proposals/android-integrated-recovery-build.manual.yml` conserva el procedimiento Android anterior de dependencias, firma de desarrollo, manifiesto, arquitecturas, emulador e integridad, pero utiliza el código integrado en vez de regenerar la propuesta anterior. Exige autorización manual, SHA exacto de la revisión, hashes de ocho archivos de entrada y regresiones aisladas antes de empaquetar. Está fuera de `.github/workflows` deliberadamente: no es un workflow ejecutable ni se ha verificado su funcionamiento. La activación deberá revisar los controles restantes, actualizar los hashes si cambia el código y resolver la disponibilidad de workflow_dispatch en la rama por defecto sin publicar la candidata. No se modifica main. No se ha generado APK ni se declara aprobación de CI. El LAB financiero no recibe cambios de código.

## Regresiones adicionales preparadas

Adaptados diez archivos de controles de cuenta, reservas, transferencias, retiros, cierre de sesión, confirmaciones y almacenamiento al código integrado. Casos adicionales: inicio bloqueado hasta verificar enlace y cuarentena, diálogo de confirmación con privacidad invalidada, referencia conflictiva no sustituible y verificación de referencia idéntica. Son cambios de pruebas sin ejecución. Pendiente revisar los controles restantes y ejecutar una única validación aislada autorizada antes de compilar.

## Cierre del control de integridad de fuentes

Se actualizaron exclusivamente las huellas de App.js y staging y se añadió recovery-quarantine.js al inventario estricto de raíz y a los casos de rechazo de alteraciones. Se compararon estáticamente los inventarios y los hashes de Git de los archivos de raíz, módulos móviles unificados y artefactos financieros alojados con la revisión `a4630b0caf288afcdfad44b29ccd803d029ae08f`; coinciden con el inventario propuesto. No se ejecutó el ensayo ni CI. No se repinaron artefactos financieros ni se aprobó un APK. Siguiente condición de salida: autorización y ejecución de la validación aislada de la candidata; no confundir la comparación de inventario con pruebas funcionales.

## Cierre de privacidad en consultas de reservas

La lectura de reservas ahora exige privacidad verificada y conserva la identidad del objeto de privacidad durante cada consulta y durante la conciliación de saldo/listado. Un bloqueo seguido por una nueva verificación no reactiva una respuesta antigua. Se añadió un caso de regresión sin ejecutarlo. Huellas de App.js (4d8043e551c54502130e6b94d9d4b9a01e4c5998) y reservation-reader.js (a3523d7fee687bed591e0c146ef4a281ee87bedf) actualizadas únicamente para la candidata. La plantilla de compilación sigue inactiva. Se contrastaron los seis nombres RPC del adaptador propietario con PartnerRegistryScreen.js: coinciden; no se ampliaron permisos. No hay validación funcional nueva.

## Punto de control antes de validar

Se corrigió el ensayo manual de cuarentena para importar el módulo real de la candidata, no la copia de propuesta. A partir de este punto no se deben acumular nuevas propuestas sin evidencia de su necesidad. La primera validación debe ejecutarse por autorización expresa, en un checkout desechable de una revisión fija y limpia, sin credenciales, instalaciones en el teléfono, cambios alojados ni APK. Ejecutar las regresiones de Node de la candidata y el ensayo de staging de la plantilla manual antes de cualquier compilación; registrar SHA, comandos, errores y salida, corregir únicamente hallazgos concretos y repetir las pruebas afectadas. La autorización de esta validación no autoriza compilar, desplegar ni operar dinero real. Si el entorno no permite una ejecución aislada verificable, mantener la candidata sin aprobar. La plantilla de APK permanece inactiva. No se ha ejecutado ninguna prueba en esta intervención.

## Reconciliación de evidencia — 14 diciembre 2026

Los estados pendientes de ejecución de las secciones históricas anteriores quedan superados únicamente para la revisión Android interna `b39639f5c8ed9b7c6e3b9dcb47bf0c55599208a1` y los alcances registrados en [aceptación física diferencial](ANDROID-INTEGRATED-PHYSICAL-ACCEPTANCE-20261210.md) y [matriz de cierre técnico](TECHNICAL-CLOSURE-DIFFERENTIAL-20261210.md). La consulta de GitHub Actions del 14/12 confirma fallo de la ejecución 48665973636, éxito de la repetición acotada 48666112544, éxito de la compilación 48666358075 y éxito de la aceptación nativa 48667815195. No presentar el historial como una corrida integral sin fallos. No se ejecutaron nuevamente.

- Las nueve huellas de archivos de entrada de `scripts/proposals/android-integrated-recovery-build.manual.yml` coinciden con los blobs actuales, incluida la fuente App.js, el lector de reservas y los dos módulos de entrada LAB. Esta comprobación es estática; no certifica funcionamiento.
- La comparación de GitHub entre la revisión Android compilada y esta rama, antes de agregar esta nota, devolvió 85 commits posteriores, cero de retraso, y únicamente rutas añadidas en el listado de diferencias. No se identificaron cambios a los archivos preexistentes de la APK en ese listado; no equivale a verificar bytes instalados ni a integrar automáticamente los módulos posteriores. No recompilar por esta nota.
- La candidata financiera desactivada y el paquete HTTPS conservan sus aceptaciones limitadas independientes; no se incorporan por inferencia al Android instalado.
- Prioridad de salida: recuperación privada integral vigente, aceptación física diferencial autorizada (PKCE, segunda cuenta LAB y aislamiento cruzado), decisión de promoción alojada según evidencia y autorización. No repetir ensayos previos salvo cambio material. Mantener sin dinero real, sin despliegue ni modificación de main o APK instalado.

La revisión de esta nota es documental y de solo lectura respecto de fuentes ejecutables, CI y sistemas alojados; no ejecuta pruebas ni activa la plantilla manual.
