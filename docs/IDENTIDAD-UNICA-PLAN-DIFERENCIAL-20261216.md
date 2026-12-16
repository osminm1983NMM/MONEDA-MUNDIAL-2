# Identidad única DEMO/LAB — diseño diferencial de implementación aislada (16/12/2026)

Estado: especificación técnica no ejecutable. Complementa [contrato](IDENTIDAD-UNICA-CONTRATO-IMPLEMENTACION-20261214.md) y [propuesta](IDENTIDAD-UNICA-PROPUESTA-20261214.md). No selecciona proveedor, no cambia runtime, no autoriza pruebas, migración, conexión ni despliegue. Mantener DEMO y LAB segregados.

## 1. Base congelada y dependencias
- Gateway aprobado en fuentes 2c4a86bed250c636de02589244c08d81ae98e976; job 152119403787 de [CI 49420519017](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/49420519017) consultado nuevamente: completed/success. No se repite.
- Paquete interno [16823322116](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/49420800518/artifacts/16823322116): metadatos vigentes, 33426 bytes, SHA-256 4b01a20ad69159756a710a9d099bf7886fbb9a0308dfc35c795bfb759a547933; expira 2026-12-28 23:35:16 UTC. No descargado ni verificado localmente.
- La rama candidata está divergida de main; no fusionar en bloque. Cada futura promoción debe enumerar archivos y revisión exacta.
- El diseño siguiente no incorpora ni modifica la candidata Android ni el paquete histórico.

## 2. División de componentes y orden de implementación futura
| Bloque | Dependencia | Entregable aislado propuesto |
|---|---|---|
| I1 — Contexto de confianza | Política sintética inyectada | Verificador/adapter que produzca contexto interno opaco, tipado y no construible por el cliente |
| I2 — Intenciones y persistencia | I1 | Repositorio desechable, reloj controlado, máquina de estados, unicidad y control de versión |
| I3 — Coordinación y autorización | I1/I2 | Transacción de confirmación, resultados idempotentes, verificación fresca, inscripción de servicio independiente |
| I4 — Integración de sesión móvil | I3 y aprobación de integración | Adaptador de presentación que preserve la barrera de generación y oculte datos al cambiar de sesión |

I1/I2 pueden diseñarse en paralelo con interfaces explícitas; I3 depende de ambos y I4 no debe cambiar el host existente antes de aprobación. Una futura implementación sintética debe vivir fuera de rutas de producción, con adaptadores inyectados, sin credenciales, sockets externos, base alojada ni registro automático de workflows.

## 3. Contrato transaccional de confirmación
Entradas internas: contexto iniciador verificado, intención opaca, versión esperada, prueba secundaria obtenida de callback confiable, consentimiento exacto y clave idempotente. Nunca confiar en root_id, rol, cuenta, claims o permiso suministrados por cliente.
1. Verificar identidad iniciadora y prueba secundaria vigentes y recientes, emisor/audiencia/entorno/destino exactos. Fallo o incertidumbre: negar.
2. Vincular consentimiento a la intención, las dos identidades verificadas y el destino; no autorizar vinculación a una identidad sustituida.
3. Iniciar transacción local; bloquear intención y asociaciones en orden determinista. La ausencia de fila requiere restricción única y mecanismo de serialización/reintento, no solo bloqueo de filas existentes.
4. Comprobar expiración con reloj del servidor, estado, versión, propiedad y prueba vinculada. Comprobar si la clave de idempotencia ya tiene resultado durable para ese actor/intención/operación y mismo contenido. Un reintento auténtico de una operación comprometida puede recuperar el resultado mínimo aunque la intención ya sea terminal, sin reactivar permisos. Otra carga con la misma clave se rechaza. No devolver éxito de una nueva operación terminal.
5. Aplicar las cinco combinaciones de asociaciones del contrato: crear, extender, confirmar idempotentemente o rechazar raíces incompatibles. Consumir prueba/intención, actualizar versiones y persistir resultado/auditoría en la misma transacción. Ningún acceso contable se concede aquí.
6. Responder solo tras commit. Si commit es incierto, no afirmar éxito ni crear otra asociación; reconciliar por la clave durable con una nueva solicitud autenticada.
7. Cada lectura futura revalida sesión, vínculo activo, inscripción y propiedad de recurso; revocación concurrente requiere estrategia explícita de invalidación y reconciliación. El éxito histórico del vínculo no es autorización vigente.

No prometer atomicidad distribuida. Los límites de frescura, expiración, retención y método real de revocación siguen sin aprobación. En el prototipo futuro deben ser parámetros explícitos de fixtures sintéticos y nunca valores productivos por defecto.

## 4. Casos diferenciales de aceptación propuestos (no ejecutados)
Cada fila define un grupo de escenarios; no equivale a una cantidad de pruebas aprobadas.
| ID | Fixture/estímulo | Criterio observable |
|---|---|---|
| ID-01 | Emisor, audiencia, entorno, propósito, sesión o sujeto incorrectos; contexto forjado por cliente | Rechazo antes de crear intención; ninguna lectura privada |
| ID-02 | Misma cadena de sujeto o correo en dos emisores | Sin vínculo por coincidencia; exigir prueba independiente |
| ID-03 | Desafío incorrecto, repetido, expirado o aplicado a otra intención/destino/sesión | No avanzar a consentimiento; sin asociación |
| ID-04 | Consentimiento ausente o para otro par, y revocación antes de confirmar | Rechazo; ninguna asociación nueva |
| ID-05 | Ninguna identidad vinculada; solo A; solo B; misma raíz; raíces distintas | Una raíz según contrato o conflicto; jamás fusionar raíces |
| ID-06 | Dos confirmaciones concurrentes con identidad externa compartida; misma clave con contenido distinto | Unicidad durable; no asociación parcial; conflicto seguro |
| ID-07 | Fallo al persistir auditoría/resultado o antes del commit; respuesta perdida después del commit | Rollback total o recuperación idempotente del resultado comprometido |
| ID-08 | Identidad vinculada sin inscripción; inscripción para otro recurso/entorno | Denegación de lectura; ningún permiso monetario |
| ID-09 | Revocación, expiración o cambio de cuenta durante lectura | Invalidar generación; no presentar respuesta tardía; servidor deniega acceso dependiente |
| ID-10 | Desvincular y volver a vincular; recuperar solo una identidad | Sin borrar cuentas ni saldos; exigir pruebas nuevas, sin reactivar permiso antiguo |
| ID-11 | Error del verificador o repositorio, red no disponible, estado ambiguo | Cierre seguro; respuesta mínima; sin credenciales en logs |
| ID-12 | Inspección de persistencia y eventos antes/después de cada caso | Solo referencias minimizadas; ninguna escritura contable ni token persistido |

## 5. Invariantes y criterios de detención
- Identidad externa activa asignada como máximo a una raíz; transición terminal nunca revierte a pendiente.
- Ningún vínculo concede inscripción ni permiso por sí mismo; DEMO/LAB/producción no comparten saldos.
- Resultado durable y asociación se comprometen juntos; rollback no deja residuos.
- La idempotencia no sustituye autenticación y no restaura permisos revocados.
- No almacenar contraseñas, bearer o desafíos en claro ni registrar sujetos externos en logs ordinarios.
- No repetir casos del gateway congelado sin cambio material. Detener promoción si faltan recuperación privada, aceptación física diferencial o aprobación de infraestructura/TLS/identidad.
- No usar datos personales, tokens reales, ni Supabase alojado en el futuro ensayo sintético.

## 6. Decisiones pendientes con titular
Autoridad de identidad y protocolo oficialmente soportado; emisores/audiencias por servicio; ventanas de vigencia y frescura, frecuencia y retención; reglas de recuperación/revocación y consentimiento; revisión de respaldos privados y restauración; destino HTTPS y aceptación física Android. Ninguna decisión se toma por inferencia. No ejecutar pruebas ni generar APK aquí.

Resultado de esta intervención: contraste de evidencia GitHub existente y especificación de implementación/aceptación diferencial. Sin cambio de main, Supabase, saldos, APK instalado, configuración, workflows o código ejecutable. No se ha implementado identidad única.
