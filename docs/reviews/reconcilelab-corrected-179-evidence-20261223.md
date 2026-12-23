# ReconcileLAB — revisión independiente de 179 comprobaciones (2026-12-23)

Estado: evidencias sintéticas verificadas; no autoriza compilación, instalación ni distribución.

Candidata: f11b746f67d5b3b33273df59f6752bf381b10ab6.
Revisor y suite: 8457de1edf470816ca6c808ab315d6f540f909da.

- 167 comprobaciones: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51364823779
- 12 regresiones del revisor: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51364830219
- Artefacto 17676016664, ZIP SHA-256: 5973a9932a7366444ea3f071607fa0bb9fd0c21188778d1eeafbf587294f5d6b.
- Artefacto 17677165559, ZIP SHA-256: 623bf9103762129dcaecd244bc1fab0517e6f3b9c895571b1e678038652adf96.
- RUN-SHA256SUMS: 08921e7eca82ba55a80679530ace06a0277d1c6e424ebbf2edd6390747ff9ac7.
- preflight/SHA256SUMS: f4f973ab3db4a7e5db81bbed81ec6cb7cdd10908b58a44ed257e9a77d09a4dd1.
- preflight/preflight-151/SHA256SUMS: 4ae0056ffcc6991da21295e4a14a0a12344d33a89c437596758c4ce6a3dfca13.
- SHA256SUMS del revisor: 51c450a28ca94df97aad1b76194d9c290dedc3d558a60460ce2a6ddf47ced8aa.

Revisión local independiente: se descargaron ambos ZIP; SHA-256 coincide con los metadatos de GitHub, CRC correcto, sin entradas duplicadas, 39 + 5 archivos. Los nueve manifiestos y sus 42 referencias se verificaron, con cobertura completa salvo los manifiestos raíz. Se revisaron los ámbitos y resultados y se observaron 16 + 14 + 18 + 23 + 12 + 11 + 73 + 12 = 179 comprobaciones exitosas; JavaScript 73 aprobadas, 0 fallidas, 0 omitidas, 0 canceladas, 0 pendientes. Conciliación sintética PostgreSQL completada. El revisor de 12 casos pasó en CI; la revisión local de los ZIP utilizó una comprobación independiente de hashes y lectura de registros.

Puerta siguiente: vincular el procedimiento de compilación a los nuevos identificadores y hashes verificados, conservando la evidencia HTTPS anterior únicamente como línea de base histórica separada. No reutilizar autorización de compilación de la candidata antigua. Requiere autorización explícita para la compilación de esta revisión. No se ha ejecutado una nueva auditoría de dependencias durante esta revisión, ni compilado, firmado o probado la APK, ni validado servicios hospedados. No modificar main, Supabase, saldos o aplicación instalada.
