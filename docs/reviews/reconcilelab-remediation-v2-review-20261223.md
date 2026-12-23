# ReconcileLAB — revisión de dependencias corregidas (23-12-2026)

Estado: propuesta de dependencias verificada, no APK aprobada. Este documento no activa una compilación ni autoriza distribución.

## Evidencias
- Candidata original: a3cbd346f1d029d2f4cd71d398ff735c6d615114.
- Auditoría original: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51357066697 (12 altas, 1 baja).
- Corrección v2: https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/51358068431 (0 detectadas en npm audit --package-lock-only --omit=dev --audit-level=low).
- ZIP 17672268073: SHA-256 fdec4e3d1dcee8dce58307fcb51971bafab835c263fbf5e485c31a2e62f8ecf1.
- SHA256SUMS del ZIP: 39df04f93fb72b8e0bd388f02a9a494686d4f38464a251c7260296db68a2d0f3.
- Revisión independiente: SHA-256 del ZIP coincide con GitHub; CRC correcto; las 14 entradas del manifiesto coinciden y cubren todos los archivos salvo el propio manifiesto.
- package.json corregido: SHA-256 11d2e25b72e9093959d93502b9ff5ff9c455a3097f9624bfcec676fdbfd351f2; blob Git 7bc12777e85d0c6bc94c6d223715faf7d092c865.
- package-lock.json corregido: SHA-256 8e0a63d582d673daf85ef3d0411af5c538c9031ef0178edd26c102d4f6362d08; blob Git 4f5077ce746b0f042e7ce88b85d9212f0b81bb9b.

## Revisión de cambios
Los archivos originales incluidos en el artefacto coinciden con los blobs originales 94970755e6e13ac9e7ed965e7f1543dbc7e17019 y 1d56d406edaeeceb1d948d3977ced2103f5eb45d. El objeto de dependencias directas es idéntico. La comparación de las entradas packages del lock identifica exactamente tres cambios:
- node_modules/cross-spawn: 7.1.0 -> 7.1.1.
- node_modules/minimatch: 11.0.9 -> 11.0.10.
- node_modules/plist: 3.1.1 -> 5.0.1.

Se verificó la compatibilidad básica plist/simple-plist/xcode, la instalación aislada con scripts deshabilitados y Expo install --check. Expo sigue en la familia SDK 54 y React Native en 0.81.5. No implica ausencia universal de vulnerabilidades; permanecen advertencias de obsolescencia de otros paquetes.

## Puerta siguiente
La compilación original exige los hashes del lock anterior y no se debe saltar ese control. Crear una candidata aislada vinculada a los dos archivos corregidos y a la revisión original de aplicación, revisar los cambios del ejecutor, revalidar la evidencia con el alcance de la nueva candidata y repetir npm ci y auditoría estricta antes de Expo export, prebuild y Gradle. No ejecutar nuevas pruebas ni nueva compilación sin autorización del propietario. Conservar las 175 pruebas originales y el ZIP corregido: las pruebas originales son evidencia del código anterior, no certificación de la APK modificada. No instalar, distribuir, cambiar main, Supabase ni saldos. Firma e inspección de APK, emulador y validación en teléfono siguen pendientes.
