# Puerta de salida técnica DEMO — 30 noviembre 2026

## Evidencia reutilizable, sin repetir pruebas aprobadas

| Bloque | Evidencia |
|---|---|
| APK congelada, Android y smoke | [46435362066](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46435362066) |
| Integración 20 RPC y seis políticas | [46449235523](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46449235523) |
| Conciliación comercial con transferencia y libro mayor reconstruido | [46451141989](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46451141989) |
| Contrato e integración de historial Android | [46450353956](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46450353956), [46450786792](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46450786792) |
| Composición de 22 RPC | [46452306211](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46452306211) |
| Ensayo transaccional y reversión, 25 referencias y seis relaciones coincidentes | [46454748479](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46454748479) |
| Vencimiento de conversiones, independiente del paquete comercial | [46206487901](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46206487901), [46207253298](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46207253298) |

## Estado de recuperación — 30/11/2026, hora local

- [x] Panel del titular: plan Free sin respaldo programado incluido; no se autorizó upgrade.
- [x] Exportación lógica custom privada cifrada, TOC legible y coincidencia de digest tras descifrado, según terminal del titular.
- [x] Segunda copia cifrada en Descargas y comparación binaria correcta, ambas en el mismo teléfono.
- [x] Restauración transaccional parcial en PostgreSQL 18.2 privado: Vault, publicaciones y suscripciones excluidos, event triggers deshabilitados y roles sustitutos. No equivale a recuperación integral.
- [x] Seis casos sintéticos del contador de registros aprobados en [CI 46558914605](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46558914605); el ensayo diferencial posterior falló por consumo de stdin en el bucle. Corregido en [49c17d5](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/commit/49c17d501b6ceab1379bee8bc994a661fceb84a7); ensayo corregido [CI 46560217407](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/46560217407) aprobado: seis casos del contador, coincidencia de cantidades restauradas y detección de fila faltante (ocho controles con datos sintéticos).
- [ ] Custodia cifrada independiente del teléfono y verificación privada de copia.
- [ ] Confirmar rotación de cualquier credencial expuesta y, si se expuso la frase de cifrado, proteger una nueva copia con una frase distinta.
- [ ] Recuperación integral en estación privada compatible con PostgreSQL 17 y las extensiones reales; cotejo de datos, permisos, roles, Auth, Storage y dependencias. El cotejo de cantidades con el archivo detecta omisiones, no certifica valores ni completitud respecto de la fuente.
- [ ] Autorización específica y ventana de instalación DEMO.

El conector no proporciona exportación o restauración integral de datos. No subir archivos, secretos, hashes privados ni valores al repositorio, ni crear infraestructura de pago. No volver a solicitar consulta de Backups, exportación o restauración parcial por rutina. Mantener el origen intacto. Referencia de estado: [incidencia 81](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/issues/81).

## Orden de cierre

1. Respaldo recuperable y restauración separada; comprobar compatibilidad de esquema real.
2. Decisión del propietario sobre históricos no verificados y autorización específica de instalación DEMO. No activar fondos reales. Mantener bloqueados cambios de producción.
3. Preparar migración versionada desde los candidatos exactos revisados y ventana de mantenimiento. El cambio de conversiones conserva su independencia; no sobrescribir el historial comercial con el paquete de sesión anterior. Revalidar deriva solo durante la ventana o ante cambios materiales.
4. Validación diferencial alojada con las dos cuentas sintéticas existentes, sin repetir aceptación física previa; verificar únicamente los cambios necesarios. No publicar credenciales ni JWT.
5. Nueva candidata Android si se activa historial v2, sin sustituir APK congelada hasta aceptación. Mantener pendientes explícitos de seguridad Auth y acceso oficial de proveedores. No confundir cierre DEMO con licencia, integración financiera real o lanzamiento de producción.

Estado: preparación técnica avanzada; promoción bloqueada por recuperación y autorización. No fusionar PR 160 ni modificar main.
