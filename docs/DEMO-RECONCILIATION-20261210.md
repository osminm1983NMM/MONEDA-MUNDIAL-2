# Conciliación DEMO y aceptación diferencial — 10 diciembre 2026

## Evidencia verificada
- Captura física del titular: revisión visible `f777a1230c1956cd6abea480422ef819e8865f36`, modo DEMO, historial de transferencia recibida visible. No publicar captura, identificadores de operaciones, cuentas ni saldos individuales.
- Consulta SELECT en el proyecto DEMO identificado por el código de la app: referencia de la operación observada resuelta de forma única; estructura válida, débito y crédito iguales al importe registrado, diferencia cero, una ocurrencia de la solicitud por actor.
- Libro mayor: referencia exacta por operación (`mwd-demo-transfer:<operation_id>`), un asiento transaccional posted en MWD con dos entradas, débito y crédito iguales al importe y propietarios correctos. Control global de 24 transferencias: cero anomalías de este criterio; cero anomalías de la vista de conciliación de transferencias y cero grupos duplicados actor/solicitud.
- Cinco billeteras sin saldo negativo, pero las cinco marcadas por la vista como `opening_balance_not_independently_verified`. No declarar conciliación integral de saldos iniciales ni certificar comisiones de otros productos. Esta transferencia no presenta diferencia entre el débito y el crédito.
- Código cliente conserva referencia persistente de solicitud, consulta estado al reintentar y bloquea nueva operación con saldo no verificado. Revisión estática; no certifica todas las carreras ni reintentos físicos.
- [CI 48585494858](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/48585494858): preflight, apk y smoke completados con success. Artefacto final 16426125321, nombre MonedaMundial-LAB-Physical-verified, no expirado al consultar. No descargar el interno 16424106917. No se recalculó el hash ni el certificado del APK en esta intervención.

## Pendientes diferenciales
- Captura muestra texto del contenido parcialmente cortado junto al encabezado fijo del modo unificado. El root ya usa SafeAreaView y cuerpo flex con overflow hidden; DEMO usa proveedor/vista de área segura internos. No está establecida la causa (desplazamiento normal frente a defecto de composición). Verificar en dispositivo posición inicial y desplazamiento con escala de texto vigente antes de modificar el layout; no requiere transferir.
- Recuperación por correo PKCE, privacidad de cambio de cuentas y modo financiero de solo lectura: preservar evidencia previa, no declarar aprobado sin evidencia específica de la revisión.
- Conciliación independiente de saldo de apertura, revisión de comisiones aplicables a otros flujos y requisitos de producción separados.

## Límites
Solo SELECT, revisión de código y registro documental en rama separada. Sin nuevas pruebas de transferencia, compilaciones solicitadas, cambios ejecutables, modificación de Supabase, credenciales, saldos, fusión a main o dinero real. No sustituye aceptación física integral.
