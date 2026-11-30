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

## Siguiente condición obligatoria, no satisfecha

El conector disponible no ofrece una acción para listar/descargar backups o restaurarlos en otra base; restore_project no acredita restauración de datos. No crear proyectos o ramas de pago sin autorización. No restaurar sobre la base DEMO compartida. El propietario debe verificar la disponibilidad de un backup en el panel privado de Supabase, o disponer de una exportación lógica privada autorizada. No solicitar contraseñas, tokens, cadenas de conexión ni archivos con datos por chat o GitHub.

Registrar privadamente fecha UTC del respaldo, alcance (esquemas y datos, Auth, roles y configuración aplicable), mecanismo de restauración, comprobación de integridad y resultado de restauración en instancia aislada. Registrar aquí solo estado y evidencia no sensible. La captura de catálogo y los fixtures sintéticos no equivalen a un respaldo completo.

## Orden de cierre

1. Respaldo recuperable y restauración separada; comprobar compatibilidad de esquema real.
2. Decisión del propietario sobre históricos no verificados y autorización específica de instalación DEMO. No activar fondos reales. Mantener bloqueados cambios de producción.
3. Preparar migración versionada desde los candidatos exactos revisados y ventana de mantenimiento. El cambio de conversiones conserva su independencia; no sobrescribir el historial comercial con el paquete de sesión anterior. Revalidar deriva solo durante la ventana o ante cambios materiales.
4. Validación diferencial alojada con las dos cuentas sintéticas existentes, sin repetir aceptación física previa; verificar únicamente los cambios necesarios. No publicar credenciales ni JWT.
5. Nueva candidata Android si se activa historial v2, sin sustituir APK congelada hasta aceptación. Mantener pendientes explícitos de seguridad Auth y acceso oficial de proveedores. No confundir cierre DEMO con licencia, integración financiera real o lanzamiento de producción.

Estado: preparación técnica avanzada; promoción bloqueada por recuperación y autorización. No fusionar PR 160 ni modificar main.
