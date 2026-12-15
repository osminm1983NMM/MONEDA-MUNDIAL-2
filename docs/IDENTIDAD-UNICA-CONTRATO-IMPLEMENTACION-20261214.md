# Contrato de implementación propuesto — identidad única DEMO/LAB

Estado: borrador de interfaz y persistencia para revisión. No es una implementación, no activa rutas ni selecciona proveedor. Base documental: d4e4fd8238718fd6361e98f03f5de701fcd75c10, [propuesta de identidad](IDENTIDAD-UNICA-PROPUESTA-20261214.md). Conserva las correcciones del gateway aprobadas en 2c4a86bed250c636de02589244c08d81ae98e976.

## A. Fronteras e interfaces internas

Separar cuatro componentes. Los nombres son contratos lógicos, no endpoints publicados:

| Componente | Entrada de confianza | Salida |
| --- | --- | --- |
| IdentityVerifier | Credencial recibida por el adaptador de servidor, política exacta de emisor/audiencia/entorno, contexto de operación | Identidad verificada o rechazo; no devuelve credenciales |
| LinkCoordinator | Contexto autenticado, intención opaca, pruebas vinculadas y consentimiento | Resultado mínimo de vinculación, sin datos contables |
| LinkRepository | Operaciones internas autorizadas y versión esperada | Transacción local, unicidad, resultado durable y evento de auditoría |
| ResourceAuthorizer | Contexto de servicio vigente y recurso solicitado | Permitir o denegar una operación concreta; no depende de la navegación |

El contexto de identidad verificada debe ser construido exclusivamente por el adaptador de servidor. No deserializar un objeto equivalente enviado por la aplicación. Identidad externa = (entorno, emisor exacto configurado, sujeto exacto); contexto adicional: audiencia validada, identificador de sesión interno, vigencia, autenticación reciente y propósito. No considerar una firma válida por sí sola suficiente. Si no se puede comprobar sesión activa según el mecanismo aprobado, cerrar el acceso.

## B. Operaciones propuestas

| Operación | Requisitos | Resultado observable |
| --- | --- | --- |
| beginLink | Sesión iniciadora vigente y reciente; identidad obtenida del servidor; destino permitido; límite de frecuencia | Intención opaca, expiración y acción siguiente |
| attachProof | Intención vigente; callback autenticado del flujo independiente; desafío de un solo uso ligado a intención, destino y sesión iniciadora | Estado de progreso, sin revelar si terceros poseen cuenta |
| consentAndConfirm | Sesión iniciadora vigente; prueba secundaria fresca; consentimiento explícito para el par exacto; versión de intención coincidente | Confirmación idempotente o rechazo |
| cancelLink | Propietario de intención autenticado; intención no terminal | Cancelación; sin efectos contables |
| getLinkState | Autorización del propietario, no mera posesión del identificador | Estado mínimo, sin sujetos externos ni tokens |
| revokeLink | Reautenticación, política de recuperación y derecho explícito | Desvinculación, invalidación de acceso dependiente y auditoría; nunca borrar cuentas |

El cliente no envía raíz, actor verificado, roles, permiso de escritura ni cuenta contable como autoridad. Puede expresar el servicio de destino y la acción solicitada. Los callbacks y credenciales se procesan solo por canales previstos por el proveedor aprobado. Las respuestas no incluyen tokens, claves, sujeto de otra persona, saldo ni razones internas de una colisión. Identificadores opacos no sustituyen autenticación.

## C. Máquina de estados y política de asociaciones

Estados de intención: PENDING_PROOF -> AWAITING_CONSENT -> LINKED. Desde estados no terminales se puede pasar a CANCELLED, EXPIRED o REJECTED. Los terminales no retroceden; una intención nueva exige pruebas nuevas. CONFIRMING, si existe internamente, no se expone como éxito. La vigencia se comprueba en cada transición; un temporizador de interfaz no es garantía.

| Asociación existente de A y B | Acción propuesta |
| --- | --- |
| Ninguna asociada | Crear raíz opaca y ambas asociaciones en una transacción local |
| Solo A asociada | Añadir B a la raíz de A después de ambas pruebas y consentimiento |
| Solo B asociada | Añadir A a la raíz de B después de ambas pruebas y consentimiento |
| Ambas asociadas a la misma raíz | Resultado idempotente, sin nuevas asociaciones ni permisos |
| Raíces distintas | Rechazar; conservar ambas raíces; ninguna fusión automática |

A y B deben ser identidades distintas y pertenecer a los servicios y ambientes autorizados por una política explícita. La vinculación piloto solo admitiría las dos identidades sintéticas DEMO/LAB configuradas; producción queda fuera. La coincidencia de correo, nombre, teléfono, contraseña o texto del sujeto no constituye prueba. Las reglas de asociación son propuestas, no decisiones de migración.

## D. Persistencia y concurrencia

- Registro de identidad raíz: ID opaco, estado y versión.
- Asociación: clave única de identidad externa, raíz, estado, versión y evidencia minimizada. Una identidad externa no puede vincularse simultáneamente a dos raíces.
- Intención: ID aleatorio no enumerable, referencia de iniciador, destino, versión, estado, expiración y referencias internas a pruebas/consentimiento. No persistir bearer, contraseña, códigos de autenticación ni secretos. Guardar desafío de un solo uso de forma protegida; comparar de manera segura y consumirlo.
- Inscripción: raíz + servicio + entorno + recurso autorizado, estado y versión. Ninguna inscripción automática por vinculación.
- Auditoría: ID opaco de operación, clase de evento, resultado, timestamp y referencia interna restringida cuando sea imprescindible. Sin identificadores personales en logs ordinarios. Retención y acceso quedan por aprobar.

Confirmación: revalidar sesiones y pruebas con la autoridad correspondiente; inmediatamente después, dentro de la transacción local, bloquear intención y asociaciones en orden estable, verificar versión, vigencia y unicidad, aplicar la regla C, consumir intención y registrar resultado/auditoría durables. Ante error, rollback total. Una repetición autenticada de la misma operación y contenido puede devolver su resultado mínimo; otro contenido con la misma clave de idempotencia se rechaza. La clave se vincula a iniciador, operación e intención, no a una sesión ajena. Nunca devolver éxito antes del commit.

No se presupone atomicidad distribuida entre proveedores de identidad y la base de asociaciones. Una revocación remota puede competir con la confirmación local: minimizar la ventana con verificación fresca y diseñar invalidación/reconciliación explícita. Cada acceso de servicio comprueba sesión, asociación e inscripción vigentes, independientemente del éxito anterior de vinculación. No prometer revocación global instantánea sin mecanismo real comprobado.

## E. Resultados públicos y cierre seguro

Resultados propuestos: OK, AUTH_REQUIRED, REQUEST_REJECTED, EXPIRED, CONFLICT, UNAVAILABLE. El servicio de identidad solo responde a sujetos autenticados; antes de autenticar, no distinguir identidad inexistente de falta de permisos. No revelar la identidad externa que causó un conflicto. Ante fallo de red o incertidumbre de verificación, usar UNAVAILABLE y negar acceso; nunca sustituir con permisos almacenados. Un estado de enlace confirmado no habilita transacciones.

Al revocar, cerrar sesión, expirar o cambiar cuenta, incrementar generación local, ocultar datos privados y cancelar lecturas. Las respuestas antiguas no se renderizan. El servidor debe invalidar el acceso dependiente de la asociación; la limpieza local no acredita cierre de sesiones remotas. No permitir historial global, escritura ni dinero real mediante esta interfaz.

## F. Orden de entrega y aceptación

1. Aprobar autoridad y flujos oficialmente soportados, política de emisores/audiencias y revocación; fijar límites de frescura, caducidad, frecuencia y retención. No seleccionar proveedor por inferencia.
2. Diseñar adaptadores inyectables y repositorio transaccional desechable, sin tocar aplicación ni servicios alojados. Diseñar pruebas sintéticas derivadas de la matriz de la propuesta, incluyendo las cinco combinaciones de asociaciones de C, idempotencia y revocación concurrente.
3. Autorizar implementación aislada y, por separado, ejecución de pruebas. No considerar esta especificación evidencia de funcionamiento.
4. Acreditar respaldo privado, restauración y rollback antes de migrar identidades reales. Aprobar de forma explícita las reglas de conflicto, recuperación y consentimiento.
5. Integrar móvil y gateway solo con evidencia de autenticación y autorización por recurso, revisión de seguridad y aprobación de configuración; mantener todas las operaciones monetarias bloqueadas.

No cambia código ejecutable, configuración, SQL, workflows activos, APK, saldos ni Supabase. No habilita cuentas ni autoriza nuevas pruebas o gastos.
