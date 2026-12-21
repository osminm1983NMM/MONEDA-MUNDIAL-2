# Candidata Android independiente — cierre técnico 21 diciembre 2026

Estado: **BLOQUEADA PARA ENTREGA**. Registro de revisión técnica; no sustituye evidencia de ejecución.

## Evidencia histórica y límites
- [Ejecución integrada 50853335099](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/50853335099): 60/60 casos JavaScript y 12 controles contables con datos sintéticos, según docs/candidate-integrated-evidence-20261221.md. Fuente JavaScript 54e8bfe4953022024da5f2345dfd8714b3200aa4; checkout 3a03038e695189315ac5bd06d2b8015d41bb7048. No extrapolar a dependencias nuevas, RPC, RLS, concurrencia ni servidor conectado.
- [Ejecución 50868340715](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/50868340715): compilación nativa SDK58 exitosa, firma rechazada por el verificador; emulador omitido.
- [Ejecución 50911231639](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/50911231639): auditoría posterior detectó 11 hallazgos altos de la cadena plist y bloqueó la compilación. No se resolvió todavía el rechazo de firma.
- Paquete Android esperado: com.monedamundial.app.reconcilelab. La conexión DEMO y el historial RPC permanecen desactivados; supabase es null.
- Base del build experimental SDK58: 99544f75f5f33186ddeb20d37ca0f7575b8a8789; lock original Git blob 1d56d406edaeeceb1d948d3977ced2103f5eb45d. Propuesta SDK58 anterior: artefacto 17465882968; SHA-256 68d32567d155c4d87a82112921af2894b3516b009e510f14728516de182c4bea. No se considera vigente su auditoría anterior.

## Camino crítico (dos experimentos independientes, en paralelo si se autorizan)
| Bloque | Código fijado | Estado | Criterio de aceptación |
|---|---|---|---|
| Dependencias | 5f3e05850e8ae965ca909daa65adb07cf5cdee01 | Preparado, no ejecutado | Instalación reproducible; cero hallazgos de auditoría; API y compatibilidad Expo; lock íntegro |
| Firma sintética | ef769ec2ef9ab21edf49b9eb9ffc7f1eb6958429 | Preparado, no ejecutado | Certificado esperado único; rechazo de certificado incorrecto, duplicado o ausente; sustitución de firma confirmada |
| Integración de ambos resultados | Sin revisión aprobada | Bloqueado | Revisar logs, artefactos, procedencia, compatibilidad y nueva auditoría; corregir únicamente lo demostrado |
| Compilación y firma de la candidata | Sin revisión aprobada | Bloqueado | Build reproducible de revisión exacta; pruebas aisladas requeridas; firma y SHA-256 verificados |
| Emulador y entrega física | Sin APK aprobado | Bloqueado | Arranque desconectado del mismo APK; expediente completo; autorización física independiente |

### Autorización pendiente
No crear los siguientes archivos hasta contar con autorización explícita del propietario para ambos experimentos. Una sola autorización puede cubrir los dos, pero se conservarán evidencias independientes.
- docs/authorizations/sdk58-plist-remediation-20261221.txt: exactamente dos líneas, MWD_ISOLATED_DEPENDENCY_REMEDIATION_AUTHORIZED y 5f3e05850e8ae965ca909daa65adb07cf5cdee01.
- docs/authorizations/sdk58-signer-fixture-20261221.txt: exactamente dos líneas, MWD_SYNTHETIC_SIGNER_DIAGNOSTIC_AUTHORIZED y ef769ec2ef9ab21edf49b9eb9ffc7f1eb6958429.

Los workflows aislados se activan por el cambio de su archivo de autorización en la rama validation/reconcilelab-android-20261221. La autorización no abarca una nueva compilación, instalación, publicación ni acceso financiero. El segundo experimento solo firma un APK sintético desechable. Si falla cualquiera, conservar evidencia y no avanzar al build. No agregar marcadores ni activar pruebas por el mero cambio de este documento.

## Intervención posterior
Seguir docs/candidate-samsung-delivery-20261221.md solo después de aprobar el APK. No fusionar main, modificar Supabase, saldos ni aplicación instalada. No habilitar red o pagos reales. No sustituir una firma esperada por una observada para eludir el rechazo. No aprobar una candidata basándose únicamente en la auditoría o en pruebas históricas.
