# Validación diferencial de conexión financiera — 14 diciembre 2026

Estado: seis casos sintéticos aprobados; candidata financiera aún desactivada, sin promoción.

## Evidencia verificada
- [GitHub Actions 49412390275](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/49412390275), job 152090898704, completed/success.
- Revisión exacta de fuentes: 6a6fca4283d3d78232d337baac65ff6e536c01ee. Workflow: 1aef71c916c8446df2fa70080da5d028be8be6e1. Ejecutor: 6ff42c26c8cab65919de29645ec0d961217e4d57.
- Node 22, imagen sha256:a9d1a8d55c021ed343f07bf360b214da01a663c00e1ea1ab925e64b296611a31. 31 blobs fijados; imagen obtenida antes de ejecutar contenedor sin red, solo lectura, sin credenciales alojadas. Logs: 6 pruebas, 6 aprobadas, 0 fallos, 0 cancelaciones, 0 omisiones, 0 TODO.

| Caso | Resultado |
| --- | --- |
| Gateway ausente, inseguro o directo a base: formulario no solicita credenciales | PASS |
| Sesión sintética inmutable y vinculada; doble envío ignorado | PASS |
| Integración cliente/gateway en ambos idiomas y servicios soportados | PASS |
| Rechazo de otros dominios Supabase y orígenes no canónicos antes del transporte | PASS |
| Staging desechable crea paquete independiente sin gateway activo | PASS |
| Desviación del manifiesto o candidata habilitada se rechaza antes de sobreescribir App | PASS |

La revisión estática previa de nueve inventarios/executores registró 118 referencias coincidentes en 43 archivos distintos; el ejecutor focal añadió 31 referencias verificadas. No confundir referencias con pruebas funcionales.

## Límites y salida
La autorización cubrió estas seis pruebas únicamente. No se ejecutaron ensayos previos, compilación Android, SDK real, instalación física, llamadas a Supabase, DNS/TLS públicos ni cambios alojados. No se verificó autenticación única entre DEMO y LAB. Los paquetes aprobados anteriormente conservan sus revisiones originales; no incorporar esta corrección por inferencia ni fusionarla a main.

Conservar la rama independiente. No recompilar la candidata desactivada por rutina: considerar incorporación de la corrección cuando exista un destino financiero HTTPS aprobado y autorización para configurar/validar la entrega. Mantener sin dinero real. Ruta crítica DEMO: recuperación privada integral vigente y aceptación física diferencial autorizada, conforme a la matriz de cierre del 10/12. No repetir los seis casos sin modificación material.

## Integración del criterio de origen HTTPS en el servidor (pendiente de validación)

Revisión d9a9d4b19bf4874d5ca7c27af8c61a35918504b7: el listener reutiliza isGatewayOrigin del cliente ya validado, conservando su rechazo adicional de IP y sufijos DNS reservados/locales. Se amplió el caso sintético para raíces y proyectos alternativos Supabase, puerto/ruta no canónicos, punto final, nombres internos y dirección IPv6. La validación funcional del listener modificado sigue pendiente; las seis pruebas anteriores mantienen su alcance original. No se ejecutó ningún caso nuevo.

Comparación estática del árbol Git: 17/17 referencias del ejecutor del listener y 31/31 del ejecutor focal anterior coinciden. De los 16 archivos de runtime del empaquetado histórico 48698970617, 14 conservan la huella y dos tienen revisiones nuevas: cliente 42a756298c9143866ef5c25ad005fa8604b11637 (validación sintética aprobada) y listener 4cd87f91e6e1fba449b6026ccc043b300d902042 (pendiente). La dependencia compartida ya forma parte del inventario de entrega; no se agregó un archivo de runtime ni se cambió la candidata Android. El paquete histórico no contiene estas correcciones. No editar retroactivamente el workflow histórico, empaquetar, desplegar ni conectar el servicio antes de la validación y autorización correspondientes. La recuperación privada y las acciones físicas quedan reservadas para una fase posterior con el titular.

## Bloque integrado bilingüe y TLS — preparado, sin ejecutar

Revisión de código dbbf9b165fd2b59cec5485cacb3a4cb565dd3834: el cliente valida exactamente la respuesta de navegación en el idioma declarado por el servidor (es/en), incluyendo etiquetas, estados, orden y permisos; solo después reconstruye la presentación en el idioma local. Sin cambio de derechos, historial general deshabilitado, operaciones monetarias deshabilitadas. Cliente 2b85f1824bc478db0a734e809c20f90f567b10b9; pruebas 57d8db67cbd3c9aa04b7bbb23d877c51b3472552. Auditoría estática de 149 referencias en 43 archivos sin discrepancias en aquella revisión; no implica aprobación funcional.

Ejecutor integrado [run-gateway-origin-focused.manual.sh](../scripts/proposals/run-gateway-origin-focused.manual.sh), revisión d55ea21ae989518c00840cdcc6b3318f8faadbc7, blob f3e3f9942ec02ed17ad342da91fca3736e1125db. Sustituye la preparación focal vigente, sin alterar la revisión histórica ni workflow del run 49412390275. 33 blobs verificados contra el árbol Git y siete nombres exactos de pruebas comprobados estáticamente. Contenedor de solo lectura sin red externa, certificados sintéticos locales, imagen Node 22 previamente disponible; nuevo argumento de autorización explícita --authorize-integrated-gateway-differential. No ejecutar con la autorización histórica de seis casos.

Alcance de validación futura: dos nuevos casos de idioma y permisos; integración cliente/gateway en ambos idiomas sobre el cliente modificado; rechazo de orígenes y configuración TLS; consulta local TLS tras refactor de listener; staging desactivado tras cambio de pin del cliente. Siete casos en tres suites, una sola invocación. Repetir solo los controles afectados por cambios materiales; no relanzar las suites completas. Ninguna ejecución, compilación, despliegue, configuración de dominio, lectura de credenciales ni modificación alojada en esta intervención.

## Resultado de las siete pruebas integradas autorizadas — 14 diciembre 2026

[CI 49420519017](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/49420519017), job 152119403787, completed/success. Workflow 8cadd557069354539fb8055931a1ebd7278e1d9c; checkout exacto 2c4a86bed250c636de02589244c08d81ae98e976; ejecutor 0e6288deae4767dd5af587389899e4b0f5053131; imagen Node 22 sha256:a9d1a8d55c021ed343f07bf360b214da01a663c00e1ea1ab925e64b296611a31. 33 entradas fijadas, contenedor sin red externa y de solo lectura, TLS local con certificados sintéticos. Logs: 7 pruebas, 7 aprobadas, 0 fallos, 0 canceladas, 0 omitidas, 0 TODO; la puerta TAP exacta aprobó.

Casos aprobados: integración de servicios y ambos idiomas; idioma opuesto sin cambiar permisos; rechazo de etiquetas o permisos alterados; configuración e identidad TLS local; rechazo de raíces y proyectos Supabase y orígenes no permitidos; handshake TLS y lectura de billetera; preparación de candidata desactivada independiente. Cuatro escenarios del bloque de siete son nuevos respecto de la ejecución anterior de seis; no sumar ambas ejecuciones como trece escenarios distintos ni atribuir la aprobación histórica al nuevo binario. Se verificó que las diferencias entre checkout y rama actual se limitan a la propuesta de identidad única y los dos archivos de preparación/activación CI; sin cambios de runtime posteriores a la revisión ensayada.

La corrección de origen y presentación bilingüe queda aprobada en el alcance sintético diferencial de esta revisión. No se ha generado un nuevo APK ni paquete de servidor; las entregas previas conservan sus revisiones. No acredita DNS/TLS públicos, SDK real, identidad única, autorización para despliegue, recuperación privada ni aceptación física. Sin modificaciones a Supabase, main, saldos o aplicación instalada. Congelar estos cambios y no repetir las siete pruebas sin modificación material. Mantener candidata desactivada y dinero real deshabilitado.

## Entrega interna integrada del servidor — 14 diciembre 2026

[CI 49420800518](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/49420800518), job 152120388024, completed/success. Workflow d7c8dd4b42a559d5f9c23145a73cfac103cde33d, fuentes 2c4a86bed250c636de02589244c08d81ae98e976, misma revisión del ensayo de siete casos aprobado. Dieciséis módulos fijados; catorce sin cambio frente a entrega histórica y dos actualizados (cliente 2b85f1824bc478db0a734e809c20f90f567b10b9 y listener 4cd87f91e6e1fba449b6026ccc043b300d902042). Logs de empaquetado: 19 verificaciones SHA256 OK y 20 archivos totales incluyendo SHA256SUMS. Artefacto [16823322116](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/49420800518/artifacts/16823322116), ZIP 33426 bytes, SHA-256 4b01a20ad69159756a710a9d099bf7886fbb9a0308dfc35c795bfb759a547933, caducidad 2026-12-28T23:35:16Z. Digest y tamaño coinciden en logs y metadatos de Actions; ZIP no descargado ni verificado localmente en esta intervención.

Entrega inerte, plantilla deliberadamente inválida, sin credenciales, certificados privados, cuentas, APK ni despliegue. No se ejecutó el runtime ni se repitieron pruebas funcionales. Sustituye el paquete interno anterior para futura evaluación del gateway, no la aplicación DEMO. Mantener separado, sin configurar ni exponer hasta aprobación de infraestructura y TLS y demás puertas de operación. No recompilar candidata Android desactivada por rutina. Sin modificaciones de Supabase, main, saldos o APK instalado.
