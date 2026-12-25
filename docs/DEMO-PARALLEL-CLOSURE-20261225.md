# Cierre paralelo DEMO — 25 diciembre 2026

Este registro complementa el runbook del 2 de diciembre; no sustituye evidencia de ejecución.

## A. Recuperación y seguridad
- Evidencia parcial: 42 tablas con equivalencia SHA-256 de filas, documentada en DEMO-PARTIAL-RESTORE-EVIDENCE-20261203.md.
- Comparar en destino compatible los inventarios de estructura, seguridad, atributos de roles y permisos efectivos mediante scripts/audit/demo-restore-*.sql. No publicar huellas ni datos.
- Pendientes: restauración completa con Vault, propietarios y ACL originales, autenticación funcional y configuración de servicios. No aplicar refuerzos hospedados antes de cerrar esta puerta.

## B. Android
- Revisión ejecutable 68d4fc1650a706aa9bc225041505b178577109dd aprobada anteriormente en CI 46996148465.
- La fecha de vencimiento documentada del artefacto (9 diciembre) ya pasó. No presentar el enlace como descarga vigente. Comprobar disponibilidad de artefacto o preparar compilación protegida de la revisión aprobada bajo autorización.
- Aceptación física diferencial: procedencia, instalación sin borrar datos, apertura, aislamiento de cuentas y fallo de sesión. No repetir flujos aprobados salvo regresión justificada.
- Recuperación por correo del LAB permanece deshabilitada.

## C. Producto financiero
- Prioridad: remesas DEMO EE. UU.–Honduras; mantener monedas digitales y Coin Wins como líneas paralelas sin renombrar código ni habilitar dinero real.
- Reutilizar evidencia contable anterior; distinguir simulación de liquidación real y no declarar disponibilidad comercial.

## Límites
No se ejecutaron nuevas pruebas funcionales ni compilaciones en esta intervención. No se modificaron Supabase, saldos, permisos, main ni APK instalado. No contratar infraestructura. Las tres líneas pueden avanzar independientemente en preparación, pero producción queda bloqueada por recuperación, aceptación y requisitos legales.
