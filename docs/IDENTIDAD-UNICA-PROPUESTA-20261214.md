# Propuesta de arquitectura de identidad única — Moneda Mundial 2.0

Estado: diseño técnico para revisión, no aprobado para implementación ni despliegue.
Base inspeccionada: 5065876ed35e91abba52412b31767e634e855bbd.

## 1. Contrato existente que se conserva

- App.js (blob 4d8043e551c54502130e6b94d9d4b9a01e4c5998) utiliza autenticación DEMO propia.
- financial-sandbox/mobile/customer-lab-auth-adapter.cjs (144150da650beb63e64ce785be30db17ff6ed31b) inicia sesión exclusivamente en LAB, sin persistencia ni renovación automática. Su cierre local no demuestra revocación del servidor.
- financial-sandbox/sql/mwd_lab_session_identity.sql (53fb1e1648686fdae2a2c7f23c27bc7f8adcc7b3) acredita identidad LAB vigente, binding activo y guardia sandbox, no propiedad de cualquier billetera.
- scripts/proposals/customer-hosted-lab-navigation.manual.cjs (3892d02c5fd4259a234a04bf5654078372b55fd4) exige verificación de servidor e inscripción autorizada; sus permisos son de presentación, no autorización de escritura.
- scripts/proposals/customer-hosted-lab-read-session.manual.cjs (6cadbdf77f076c3532f19143adc9e2f73e2eae56) aísla lecturas por generación de sesión y descarta resultados antiguos.

Dos identidades locales verificables no equivalen a una cuenta única. La DEMO sigue independiente del laboratorio; no compartir saldo ni bearer.

## 2. Opciones y dirección propuesta

| Opción | Ventaja | Restricción |
| --- | --- | --- |
| Mantener autenticaciones separadas | Conserva aislamiento y compatibilidad actual | No satisface inicio único definitivo |
| Autoridad de identidad común con servicios segregados | Una identidad principal y autorización propia por servicio | Requiere diseño de emisor/audiencia, migración, recuperación y revisión independientes |
| Federación con intermediario confiable | Permite transición sin consolidación inmediata de cuentas | Complejidad adicional de intercambio, revocación y prevención de vinculación indebida |

Dirección propuesta para el producto futuro: una autoridad de identidad común con credenciales de alcance específico por servicio y segregación de datos y permisos. No seleccionar proveedor, mover usuarios, reutilizar JWT de otro proyecto ni cambiar configuraciones hasta revisar la viabilidad y aprobar la arquitectura. Si se requiere transición federada, utilizar solo mecanismos oficialmente soportados y verificados en el momento de implementación. No inventar tokens Supabase ni utilizar service_role para suplantar clientes.

## 3. Contrato mínimo de integración futura

- Identidad raíz interna opaca; asociación de identidades externas por par emisor/sujeto verificado, con unicidad. Nunca asociar por correo, teléfono, nombre o coincidencia de saldo.
- Vinculación de cuentas preexistentes únicamente mediante prueba independiente de control de ambas identidades, consentimiento explícito, revisión de conflictos, registro de auditoría y mecanismo de revocación. Un conflicto queda bloqueado; ninguna fusión automática.
- El servidor valida firma, emisor, audiencia, vigencia, sesión, ambiente y derecho específico; no aceptar claims decodificados por el cliente como prueba. La sesión de presentación no sustituye autorización de cada lectura.
- Identidad, inscripción, cuenta contable y permiso de servicio son conceptos distintos. Mantener referencias y políticas por ambiente; no transferir balances DEMO a LAB ni a producción.
- Al cerrar sesión, cambiar cuenta, revocar o expirar: ocultar datos, invalidar generaciones, cancelar operaciones y comprobar revocación conforme al mecanismo real. No reutilizar respuestas de una sesión anterior.
- Historial transversal y acciones monetarias permanecen deshabilitados hasta disponer de contratos propios. Los datos de identidad y tokens no se escriben en registros de diagnóstico.

## 4. Puertas de implementación

1. Congelar las correcciones actuales del gateway. Las siete validaciones diferenciales de la revisión `2c4a86bed250c636de02589244c08d81ae98e976` ya constan aprobadas en [CI 49420519017](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/49420519017). No acreditan identidad única ni deben repetirse sin modificación material.
2. Aprobar autoridad, emisores, audiencias y procedimiento de migración; mantener el alcance DEMO intacto.
3. Diseñar prueba aislada de identidad y vinculación con datos sintéticos: sujeto cruzado, emisor/audiencia incorrectos, sesión revocada, conflicto de asociación, respuestas tardías, aislamiento de ambientes. No ejecutar sin autorización.
4. Revisar recuperación integral privada antes de cualquier migración alojada; plan de reversión sin pérdida de cuentas ni datos.
5. Solo tras revisión y autorización: implementar en entorno aislado, verificar autenticación real y autorización por recurso, y promover diferencialmente.

Esta propuesta no modifica ningún ejecutable, SQL, workflow activo, APK, Supabase, saldo o cuenta. No autoriza pruebas, compra de infraestructura, conexión financiera ni dinero real. Las acciones privadas del titular quedan aplazadas.

## 5. Contrato de vinculación y autorización — borrador, 14/12/2026

Revisión estática del adaptador LAB, verificador de identidad, RPC de sesión y controladores de navegación/lectura. El verificador actual fija un emisor y un endpoint LAB, exige inscripción del actor y consulta al servidor; no ampliar esa frontera para aceptar credenciales DEMO. La limpieza local del SDK no equivale a revocación remota. Las generaciones y cancelación de lecturas ya existentes se conservan.

### Modelo conceptual (sin DDL ni proveedor elegido)

| Entidad | Identificador y restricciones |
| --- | --- |
| Identidad raíz | UUID opaco generado por servidor; sin saldo, correo ni privilegio implícito |
| Identidad externa | Clave única (entorno, emisor exacto, sujeto exacto); vinculación activa a una única raíz; no reasignar silenciosamente |
| Intención de vinculación | Identificador aleatorio de un solo uso, raíz y dos identidades esperadas, sesión iniciadora, vencimiento, consentimiento y estado |
| Inscripción de servicio | Raíz, entorno, servicio, cuenta de recurso explícita y estado; la inscripción no concede derechos por sí sola |
| Sesión por servicio | Emisor, audiencia, sujeto, entorno, sesión vigente y alcance; nunca exportar un bearer entre proyectos |

No crear cuentas contables al vincular identidades. El mismo sujeto textual con emisores distintos no identifica a la misma persona. Una raíz común no convierte dos saldos en uno ni autoriza movimientos. El alcance del historial general permanece cerrado.

### Estados y transiciones futuras

- Inicio: crear intención efímera solo tras autenticación reciente de la identidad iniciadora. No aceptar un actor indicado por el cliente como identidad verificada.
- Prueba: autenticar la segunda identidad mediante su propio flujo, con protección contra CSRF, sustitución de sesión y repetición; vincular ambas pruebas a la intención y a su vencimiento. No guardar credenciales ni bearer en la intención.
- Confirmación: mostrar explícitamente los servicios que se vinculan y exigir consentimiento. Revalidar ambas sesiones y permisos en servidor, dentro de la operación de confirmación.
- Activación: transacción atómica, unicidad de identidad externa y consumo de intención de un solo uso. Si existe una asociación incompatible, devolver conflicto sin trasladar datos ni fusionar raíces. Confirmaciones simultáneas no deben producir duplicados.
- Cancelación, vencimiento, conflicto o revocación: bloquear la intención, invalidar presentación y lecturas pendientes. Revocar la asociación o sesiones conforme al mecanismo aprobado; conservar auditoría minimizada sin tokens ni identificadores de personas en logs ordinarios.
- Recuperación: recuperación de una identidad no demuestra control de la otra. La desvinculación no borra cuentas, saldos ni historial; una nueva vinculación exige nuevamente ambas pruebas y consentimiento.

### Matriz de aceptación futura (no ejecutada)

| Control | Resultado exigido |
| --- | --- |
| Dos pruebas válidas y consentimiento | Una asociación única; ninguna mutación contable |
| Emisor/audiencia/entorno erróneos o token caducado | Rechazo previo al acceso a recursos |
| Sujeto cruzado o correo coincidente | Sin vínculo ni fuga de identidad |
| Intención vencida, reutilizada o sustituida | Rechazo; sin asociación parcial |
| Conflicto y confirmaciones simultáneas | Unicidad atómica; no fusión automática |
| Revocación entre prueba y confirmación | Rechazo y cierre de proyecciones |
| Cambio de cuenta durante lectura | Cancelación y descarte del resultado obsoleto |
| Identidad vinculada sin inscripción de recurso | Sin acceso a billetera, historial ni órdenes ajenas |
| Fallo de almacenamiento durante confirmación | Reversión completa y reintento seguro |
| Desvinculación y recuperación | Sin pérdida de cuentas, sin restaurar permisos antiguos |

Son escenarios de diseño, no pruebas preparadas ni ejecutadas. Antes de implementar deben decidirse autoridad común, protocolo soportado, emisores/audiencias por servicio, tiempos máximos de intención y autenticación reciente, revocación efectiva, migración y rollback. No inventar intercambio de tokens ni seleccionar infraestructura por inferencia. Mantener la candidata y las entregas ya verificadas congeladas. Ningún cambio de código, SQL, APK, Supabase, saldo o entorno de producción.
