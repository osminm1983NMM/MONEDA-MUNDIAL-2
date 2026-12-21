# Trazabilidad financiera de la candidata Android SDK58 V3

Fecha: 2026-12-21. Revisión documental por comparación de blobs Git, no ejecución nueva de pruebas.

- Fuente de las 60 pruebas históricas: 54e8bfe4953022024da5f2345dfd8714b3200aa4.
- Fuente exacta del código de aplicación usado en build V3: 99544f75f5f33186ddeb20d37ca0f7575b8a8789.
- Evidencia de ejecución histórica: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/50853335099.
- Compilación V3 en curso al registrar esta comparación: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/50916140791.

Los siguientes siete archivos declarados en scripts/proposals/run-candidate-60-isolated-manual.sh se comprobaron mediante lectura GitHub del commit exacto de aplicación V3. Todos coinciden con el manifiesto de la fuente histórica.

| Archivo | Blob Git coincidente |
|---|---|
| App.js | d812dbf5cda15534be034ce7501f1e4eab0fdc52 |
| candidate-financial-guards.js | 9a5b5a28f08989aeafb282665f8d41d452c4e858 |
| candidate-receipt-reader.js | a687d02f8bf83ffc47d50645d31b8f0db3c6084b |
| scripts/proposals/candidate-financial-guards.manual.test.cjs | ba75e0bc5affad1a88ae6946bd23cf1ae126c4ac |
| scripts/proposals/candidate-receipt-reader.manual.test.cjs | 874d469370a3408ef6b6d743af81c12fb2efdfff |
| scripts/proposals/candidate-account-refresh.manual.test.cjs | 688508f163bc8bd4b7f69f351996ea5fe5da62c9 |
| scripts/proposals/candidate-operation-recovery.manual.test.cjs | f7b3237424a13eeb115d8def780a73d4a338bc19 |

Conclusión limitada: la lógica y los casos del manifiesto histórico no cambiaron a nivel de contenido Git. No demuestra que las dependencias SDK58, el entorno Android o la APK ejecuten correctamente esa lógica. Las 60 pruebas y los 12 controles contables siguen siendo resultados históricos. No se ha repetido ninguna prueba en este bloque ni se ha validado el servidor financiero conectado.

Antes de aprobar entrega: verificar resultado real de V3, hash de APK y certificado, evidencia de arranque aislado, y evaluar regresión de la revisión y dependencias finales con autorización correspondiente. No tocar main, Supabase, saldos ni la aplicación instalada. No aprobar entrega física por esta comparación.
