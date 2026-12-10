# Cierre integrado DEMO — 10 diciembre 2026

Estado a partir de la revisión `4ac81d97578599f44b53cf9cc0536b7c22ecb787`.
Base de revisión: `1842d49c98dd7ae9ace22d69d0551b4bcf3245b6` (docs/demo-reconciliation-20261210).
La comparación confirmó 17 commits y nueve archivos modificados/añadidos, sin divergencia respecto a esa base. No usar main como destino de una fusión indiscriminada. Esta hoja no es una aprobación de release.

## Evidencia anterior conservada

- Transferencia DEMO observada en dispositivo: conciliación de esa operación y revisión de 24 transferencias sin anomalías de los criterios revisados. Cinco aperturas no verificadas independientemente. Fuente: [registro de conciliación](DEMO-RECONCILIATION-20261210.md).
- Candidata Android LAB: [run 48602668178](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48602668178), revisión de compilación 146152d37eb422485de3f7f39ce5da413f8a6f15; compilación, emulador de entrada y selector aprobados, ZIP y APK comprobados. [Artefacto final](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48602668178/artifacts/16433801654), expiración registrada 17 diciembre 2026 17:28:39 UTC. Firma de desarrollo, no producción. No sustituir por artefacto interno.
- La candidata no contiene la nueva propuesta de arranque ni los cambios posteriores de auditoría. No presentar resultados de CI antiguos como resultados de estas revisiones.
- [Revisión de dependencias y respaldo](DEMO-HOSTED-DEPENDENCY-REVIEW-20261210.md): sin autorización de migración y sin evidencia de restauración alojada.

## Orden de aceptación diferencial

| Paso | Evidencia exigida | Estado |
| --- | --- | --- |
| 1. Ensayo sintético integrado | Resultado de ambos bloques del runner fijado, sin conexión alojada | Preparado, no ejecutado |
| 2. Recuperación Android | Verificar la revisión exacta a probar; si se adopta la propuesta nueva, nueva candidata y validación diferencial de arranque, no reutilizar APK antigua como prueba | Pendiente |
| 3. Compatibilidad física | Preflight de firma y versión desde Ubuntu, un único teléfono autorizado; no desinstalar ni borrar | Pendiente |
| 4. Privacidad física | Recuperación por correo, interrupción y segundo usuario; LAB de solo lectura; observar disposición de pantalla. No repetir transferencia aprobada sin necesidad | Pendiente |
| 5. Contabilidad alojada | Auditoría agregada de solo lectura y evidencia independiente de aperturas, no solo coincidencia con importe predeterminado | Pendiente |
| 6. Respaldo recuperable | Copia autorizada y restaurada en otro entorno; comparaciones de datos, estructura y permisos, más aceptación funcional y procedencia | Pendiente |
| 7. Aprobación | Revisar diferencias, requisitos de seguridad y autorización del titular antes de integración/despliegue | Pendiente |

### Una intervención técnica cuando se autorice

En estación local confiable, con Node 22, Python 3.9+, Docker local y una imagen oficial postgres:17 ya disponible, desde la revisión que contiene el runner:
```bash
bash scripts/audit/run-demo-integrated-differential.sh --authorized-disposable-only
```
El runner comprueba ocho blobs, ejecuta el ensayo de arranque con dependencias simuladas y los casos contables sintéticos en contenedor sin red. No ejecutarlo por el mero hecho de leer este documento. No prueba React, orden real de eventos, privacidad física, definición real de vistas contables, restauración o autorización del servidor.

### Respaldo independiente

Una vez existan las capturas privadas de los entornos de origen y restauración, con el mismo punto de recuperación declarado:
```bash
python3 -I scripts/audit/compare-demo-restore-integrated.py /ruta/privada/origen /ruta/privada/restauracion
```
No publicar ni copiar capturas al repositorio. El comparador exige coincidencia de controles y distingue los clusters según la evidencia de permisos; las etiquetas no autentican procedencia y las capturas de datos/permisos son separadas. Requiere comprobación operativa de que ambas proceden del entorno y punto de recuperación declarados. No crea ni restaura un respaldo. No ejecutar contra la base activa. La restauración funcional y las comprobaciones de Storage y Auth siguen separadas.

## Decisión de cierre

Mantener la rama aislada y la APK anterior como candidata de desarrollo. No solicitar una nueva compilación hasta que se decida si la propuesta de arranque se incorpora y se ejecute la validación correspondiente. La propuesta de arranque todavía no cubre un evento PASSWORD_RECOVERY independiente sin intercambio validado, ni limita una operación de intercambio ya en curso. No afirmar que estos casos se hayan resuelto. Cualquier fallo detiene el avance hacia liberación; conservar resultados aprobados que no se vean afectados.

No se realizaron pruebas nuevas, cambios en Supabase, instalaciones, operaciones de dinero real ni fusión a main en esta revisión. Sin acceso al teléfono por ADB ni al respaldo recuperable; se necesita aceptación y evidencia específicas. No presentar la aplicación como terminada.
