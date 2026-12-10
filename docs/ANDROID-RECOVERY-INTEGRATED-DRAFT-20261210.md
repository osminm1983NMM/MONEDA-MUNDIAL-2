# Android DEMO: integración de recuperación

Borrador independiente derivado de `3d37a2853e99173e1e187fe346fca4e1e92b22f3`.

Contiene la materialización de las propuestas de cuarentena, inicio protegido, callbacks financieros, permisos administrativos, persistencia de referencias y conciliación de conversiones. Se comprobaron exclusivamente los límites de sustitución durante la generación del código. No se ejecutaron pruebas, compilaciones, migraciones ni llamadas financieras. No es una APK aprobada.

Antes de integrar: revisar el diff, adaptar pruebas existentes al contrato de conciliación y ejecutar aceptación aislada autorizada; comprobar el contrato alojado sin escrituras y probar Android físico cuando corresponda. Mantener dinero real deshabilitado. No fusionar automáticamente.

## Preparación de validación (sin ejecución)

Se adaptaron los tres archivos de pruebas de conversiones y retiros al contrato de conciliación y a la nueva barrera de identidad. Se añadieron casos de respuesta perdida, rechazo sin conciliación, importe inconsistente, contradicción y señal de dinero real. Queda pendiente ejecutar y revisar estas pruebas, además de adaptar los demás ensayos de autenticación y transferencias. Ningún resultado de aprobación se declara en este commit.

## Preparación de autenticación y transferencias

Se actualizaron los dos ensayos existentes para usar la cuarentena persistente, salida confirmada, nueva barrera de identidad y almacenamiento local con ausencia explícita. Se añadieron casos de salida fallida, evento de recuperación no solicitado, referencia corrupta y pérdida de verificación antes del envío. No ejecutados. Revisar el resto de las pruebas y los flujos de CI antes de aprobar la candidata.
