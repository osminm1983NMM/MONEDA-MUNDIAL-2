# ReconcileLAB — revisión de evidencias del 23 de diciembre de 2026

Estado: validaciones sintéticas aprobadas; compilación interna NO autorizada por este documento. No es certificación para distribución ni para operaciones financieras reales.

## Ejecuciones verificadas
- 167 comprobaciones: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51355768078
- 8 HTTPS: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51355773930
- Revisión exacta de la candidata Android: `a3cbd346f1d029d2f4cd71d398ff735c6d615114`.
- Fuente HTTPS: `936851c9de52fc63434ec2e481cd539717e7c49c`; ejecutor corregido: `d82d81448d52a1dc95b92ce38a46a3f8de012630`.

## Integridad de las descargas
Se descargaron los dos ZIP de GitHub Actions. Se comparó SHA-256 de los ZIP con los valores publicados por la API, se verificaron las entradas CRC de los ZIP y se recalcularon las referencias de los nueve manifiestos internos. Todos coincidieron; no se encontraron archivos sin cobertura de los manifiestos.

| Evidencia | SHA-256 |
|---|---|
| ZIP 17671238347 | 20b2aed2de35fcab74146020aaf83e8765ad1eb00588a046551f775dc9cfbac9 |
| ZIP 17671672993 | 825bc506e1302f24b078646da6efc1d07430e5fc8c3b83f027d34f949d8dc90f |
| RUN-SHA256SUMS | db97a5e6966c1078b379b09e227ea7ae6e4f024715dc347c6a92fa00b8f32bd6 |
| preflight/SHA256SUMS (167) | 34764682bc542572fb42a61ce57c4ac58a40f2328e9a20b6b012ef5c74c72c8f |
| preflight/preflight-151/SHA256SUMS | 36f97beeb5ba9551fe91e8d7660eae6d5251b9772376cc878804f90c63ac7bb6 |
| preflight/preflight-151/integrated/SHA256SUMS (137) | 890e9e8b8674474e091173482530bf062afb77396f529a7db6aaa9174a17762e |
| preflight/preflight-151/integrated/financial/SHA256SUMS | f05004771ce73d15a3831bfc5a84b98b396d3d65a35e70ef725d7a5ff77e939a |
| HTTPS SHA256SUMS | 9a27f7b57ca7707979a5760f79d3aaa128357d21a14aca5d7a56e95e41f04388 |

## Resultado
64 métodos de análisis Android, 73 pruebas JavaScript (73 aprobadas, 0 fallos, 0 omitidas), 14 regresiones de evidencias, 16 regresiones del compilador protegido y 8 comprobaciones HTTPS locales. Ensayo contable sintético PostgreSQL completado. No se probó la autenticación hospedada, la APK ni el servidor conectado.

## Puerta de compilación
Los ocho archivos de entrada fijados por el compilador coinciden con los blobs de la candidata revisada:
- `App.js`: `d812dbf5cda15534be034ce7501f1e4eab0fdc52`
- `app.json`: `6c698661419ff56f55fb4b6f4852766eabf759a0`
- `package-lock.json`: `1d56d406edaeeceb1d948d3977ced2103f5eb45d`
- `package.json`: `94970755e6e13ac9e7ed965e7f1543dbc7e17019`
- `PartnerRegistryScreen.js`: `c5fb5bc30550b835a9fb87bc2afdb3e49342687a`
- `auth-storage.js`: `56c08654c79860615322084e3f6e64af11684263`
- `candidate-financial-guards.js`: `fc311951064c2335a117a5c86e985296f3e3568b`
- `candidate-receipt-reader.js`: `a687d02f8bf83ffc47d50645d31b8f0db3c6084b`

Para una compilación interna autorizada por separado, conservar ambos ZIP y extraer en un directorio privado fuera del repositorio. Usar la revisión exacta anterior, no la punta actual de la rama. El ejecutor existente `scripts/proposals/build-after-151.manual.py` acepta el directorio `preflight/preflight-151` y el digest 151 de la tabla. Conservar también la evidencia completa 167 y HTTPS; la aprobación de compilación no equivale a aprobar distribución. Se requiere entorno desechable, Node 22, JDK 17, Android SDK, dependencias auditadas y sin credenciales de producción. La descarga de dependencias requiere red; la aplicación demo debe permanecer desconectada. Detenerse si falla cualquier control. No instalar, publicar ni modificar Supabase o saldos. Inspección del binario y firma, emulador y dispositivo quedan pendientes. Los resultados del análisis estático no garantizan éxito del build.

Este registro no es un marcador de autorización ni activa workflows.
