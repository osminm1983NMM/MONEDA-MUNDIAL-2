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

1. Congelar las correcciones actuales del gateway; aprobar primero las siete validaciones diferenciales preparadas (no ejecutadas).
2. Aprobar autoridad, emisores, audiencias y procedimiento de migración; mantener el alcance DEMO intacto.
3. Diseñar prueba aislada de identidad y vinculación con datos sintéticos: sujeto cruzado, emisor/audiencia incorrectos, sesión revocada, conflicto de asociación, respuestas tardías, aislamiento de ambientes. No ejecutar sin autorización.
4. Revisar recuperación integral privada antes de cualquier migración alojada; plan de reversión sin pérdida de cuentas ni datos.
5. Solo tras revisión y autorización: implementar en entorno aislado, verificar autenticación real y autorización por recurso, y promover diferencialmente.

Esta propuesta no modifica ningún ejecutable, SQL, workflow activo, APK, Supabase, saldo o cuenta. No autoriza pruebas, compra de infraestructura, conexión financiera ni dinero real. Las acciones privadas del titular quedan aplazadas.
