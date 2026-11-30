# Cierre técnico DEMO/LAB — 30 de noviembre de 2026

Estado: candidato validado en CI; NO instalado ni autorizado para dinero real.
Este documento no concede autorización para desplegar, fusionar ramas, restaurar una base activa ni generar costes.

## Evidencia congelada
- PR 156, head ee291ddf8669c381ffe79782f9539fcd738c8b29: ensayo conjunto de 13 funciones y seis políticas, restauración transaccional y posterior a commit. CI 46434102048 y 46434101906 aprobadas.
- PR 157, head e942cda15208ecba84bbfabd2a66a665621a6e2a: privacidad de actualización de cuenta y recuperación. CI 46434870356, 46434870539, 46434870780 y 46434870311 aprobadas.
- PR 158, head e2b33f8aa9ab36eb2fb31730a312563c9bc59600, merge de prueba ea1bfa393628c41be2a37a9d4296a66e10002847: compilación 46435362066. Preflight aprobado; APK y emulador pendientes al registrar esta evidencia. Nunca distribuir el artefacto interno.
- PR 159: preflight de tablas, seis relaciones y diez políticas originales; comprobación de solo lectura 6/6. Independiente de la rama de compilación.

## Secuencia de cierre (bloquear si falla cualquier condición)
1. Confirmar que existe copia integral DEMO y documentar fecha, alcance, procedimiento y destino de recuperación. Consultar Database > Backups en el panel; no pulsar Restore en la base activa. Obtener autorización explícita antes de cualquier coste o restauración. Verificar restauración en destino independiente con acceso privado; comprobar integridad y aislamiento. La restauración de funciones en fixture no equivale a esta prueba.
2. Confirmar preflight de funciones (scripts/proposals/demo-session-install-preflight.sql, 14/14) y de tablas (scripts/proposals/demo-session-install-table-preflight.sql, 6/6, diez políticas). Comprobar que la candidata y los controles originales siguen coincidiendo. Ante diferencias, detenerse y revisar.
3. Preparar una migración revisada para el destino autorizado, con transacción, precondiciones y reversión exacta. Las propuestas existentes están bloqueadas al fixture: no retirar sus guardias ni ejecutarlas directamente sobre DEMO. Validar en recuperación independiente, y obtener autorización explícita antes de modificar DEMO alojada. No tocar main ni producción.
4. Confirmar compilación 46435362066: preflight, apk, smoke aprobados; verificar revisión exacta, firma y SHA256. Usar solamente el artefacto MonedaMundial-LAB-Privacidad-verified. El emulador comprueba arranque y navegación, no transacciones autenticadas.
5. Aceptación física del artefacto exacto: cuenta A, actualización de saldo e historial; fallo controlado de lectura y recuperación; cuenta B sin datos de A; LAB selección de remesa y mensajes correctos. Probar revocación y acceso autorizado a las funciones y tablas tras instalación autorizada. No repetir operaciones ya acreditadas salvo necesidad justificada. Documentar evidencia sin contraseñas ni tokens.
6. Comprobar estado de protección de contraseñas filtradas de LAB, pendiente según auditoría anterior; documentar resolución o decisión explícita de riesgo en demo. Revisar cambios y comprobar conciliación de saldos y reservas. Registrar decisión de aceptación final por el propietario.

## Fuera del cierre de demo
Dinero real, integración de proveedores financieros autorizados, cumplimiento legal y publicación comercial requieren fases y autorizaciones separadas. No se declaran finalizados con la aceptación DEMO.

## Regla de eficiencia
No abrir variantes adicionales ni ejecutar suites redundantes sin un hallazgo concreto o cambio de código. Los pendientes de copia integral y compilación no se resuelven por repetir consultas de estado. Mantener datos, aplicación instalada y ramas protegidas intactos.
