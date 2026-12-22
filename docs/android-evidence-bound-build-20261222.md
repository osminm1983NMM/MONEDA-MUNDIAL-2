# Puerta integrada de evidencia para APK — 22 diciembre 2026

Cambio de preparación: 1ff747140e636732128f5c3dd4618467a15dea22. No se ejecutaron pruebas, compilación, instalación ni SQL con este cambio.

## Orden de aceptación
1. Congelar el commit candidato definitivo de esta rama y revisar las entradas de compilación fijadas por blob. No fusionar main.
2. Bajo autorización de pruebas vigente para esa revisión exacta, ejecutar el runner integrado sintético con imágenes confiables de Node 22 y PostgreSQL 17 en ambiente desechable. Guardar la evidencia fuera del repositorio.
3. Un revisor debe verificar el resultado y la procedencia del artefacto de una ejecución confiable y comunicar el SHA-256 del archivo SHA256SUMS por un canal independiente. Un hash obtenido únicamente de los archivos locales no constituye aprobación ni prueba de origen.
4. Con autorización de compilación y checkout limpio del mismo commit, usar:
   `bash scripts/proposals/build-reconcilelab-android.manual.sh MWD_ANDROID_BUILD_AUTHORIZED <revision> <nuevo-directorio-salida> <directorio-evidencia> <sha256-manifiesto-aprobado>`
5. La puerta rechaza evidencia ausente, manipulada, ambigua, incompleta o de otra revisión antes de instalar dependencias o compilar. Preserva la evidencia revisada en la salida junto al APK interno.
6. Inspeccionar el APK, firma, paquete, permisos y hash. Validar el mismo binario en emulador desechable offline antes de cualquier entrega. El paquete permanece com.monedamundial.app.reconcilelab.

## Pendientes
- Revisión y pruebas negativas de la nueva puerta (digest incorrecto, archivo alterado, evidencia antigua, manifiesto incompleto y resumen no aprobado).
- Nueva evidencia integrada de la revisión exacta: la corrida del 21/12 no acredita este commit.
- Compilación, revisión binaria y emulador no realizados. La evidencia sintética no acredita servidor conectado, permisos RLS, concurrencia real ni pagos.
- No modificar Supabase, saldos, main ni aplicación física. No habilitar red ni transferencias reales.

## Revisión de entradas durante compilación — 22/12
- En la revisión 25f0556e4e047e34acbb68be0674dea596ffa67c se añade un manifiesto SHA-256 de los archivos JavaScript revisados, configuración Expo y lock; se comprueba antes de instalar dependencias, después de prebuild y después de Gradle.
- Se conserva package.json original y se rechazan cambios en identidad, punto de entrada, declaraciones de dependencias y overrides. Los scripts generados por Expo pueden variar.
- El expediente interno incluye versiones Node/npm/Java, manifiesto de entradas, lock y package.json original, además de la evidencia sintética aprobada.
- Es una protección contra cambios inesperados durante la construcción, no una frontera de seguridad contra herramientas comprometidas.
- No se ejecutaron compilación, pruebas ni instalación en esta revisión. Las 18 comprobaciones preparadas en android-evidence-gate.manual.test.py y la evidencia integrada de la revisión definitiva siguen pendientes. No habilitar pagos ni red.
