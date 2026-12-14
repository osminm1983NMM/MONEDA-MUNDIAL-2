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
