# Integración Android offline — puerta de preparación
Estado: propuesta sin ejecución. Base de remesas preservada: 595deffa05677cbc29cebcb8d090fa4f50ecf0e8. Revisión de preparación Android: 18270a0cb04a2e24502eb2ad9533d40211e04314.
La lista de preparación ahora exige mwd-remittance-fixture-snapshot.manual.cjs, dependencia transitiva de los cinco módulos contables. No se modificó App.js ni app.json del repositorio, ni se ejecutó la preparación.
 
## Secuencia de aceptación pendiente
1. Validar primero los 97 casos sintéticos sobre la revisión congelada de remesas, con autorización expresa.
2. Revisar la nueva revisión Android y ejecutar, con autorización específica, los 12 casos existentes del adaptador offline (check-mwd-offline-financial-demo.manual.cjs). El resultado anterior no se transfiere automáticamente a esta revisión.
3. Preparar y exportar en un checkout desechable autorizado, sin credenciales financieras. El workflow histórico mwd-offline-export.yml fija una revisión antigua; no reutilizarlo como evidencia de esta nueva integración.
4. Identidad separada: com.monedamundial.app.offlinedemo. No confundir con com.monedamundial.app.reconcilelab ni reutilizar su inspector de pantalla de seguridad. Revisar el manifiesto real, permisos, firma, ABI y hash antes de instalación.
5. En emulador desechable con KVM verificado y red aislada, comprobar las tres secciones informativas, advertencia DEMO, ausencia de operaciones reales y relanzamiento. Requiere compilación y aceptación autorizadas por separado.
 
Sin cambios a main, Supabase, saldos ni aplicación instalada. La interfaz es una vista sintética, no una app de remesas conectada ni un sistema de emisión de moneda.
