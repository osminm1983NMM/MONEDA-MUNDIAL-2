# Validación de la candidata financiera aislada — 16 de diciembre de 2026

Estado: **preparada, no ejecutada**. Rama: `draft/identity-link-domain-20261216`. Corte de código revisado: `9039b2f582ba2374e5662d5c7e8cc876a22f7888`.

## Alcance y límites
- Laboratorio sintético: cuatro consultas independientes (Digital, Coin, remesas y recibos terminales).
- No ejecutar contra Supabase, cuentas reales, servidores externos ni la aplicación instalada.
- No integrar el servidor sintético en Metro, App.js o una APK. La futura aplicación debe usar un transporte autorizado y una autoridad de servidor independiente.
- No ejecutar pruebas, instalar dependencias ni generar APK sin autorización específica.
- Esta rama divergió de main; no fusionar la rama completa. Revisar un diferencial mínimo antes de promover código.

## Ejecución manual posterior a autorización
En una copia descartable del corte exacto, con Node.js 22, verificar primero que HEAD corresponda al SHA anterior y que el árbol esté limpio. No usar secretos, archivos .env reales ni credenciales del proyecto. Registrar versión de Node y SHA.

1. Núcleo financiero: `node scripts/proposals/identity-financial-integrated.manual.cjs` (12 comprobaciones preparadas).
2. Pantalla simulada: `node scripts/proposals/identity-financial-android-screen.manual.cjs` (6 comprobaciones preparadas). Requiere React y react-test-renderer 19.1.0 en un entorno descartable; no modificar package.json ni lockfile de la aplicación.
3. Registrar código de salida y resultados individuales, sin identificadores de clientes o secretos. Detener promoción ante cualquier fallo.
4. La validación anterior no prueba dispositivo Android, APK, transporte HTTPS, sesiones de proveedor ni contabilidad real.

## Revisiones pendientes antes de promoción
- Añadir casos negativos específicos de invalidación temporal que retorna false o lanza una excepción.
- Confirmar que la interfaz elimina proyecciones al revocar una asociación o vencer una concesión, sin confundirlo con caducidad de sesión.
- Revisar ciclo de vida, Strict Mode, montaje concurrente y eliminación efectiva de vistas al desechar la candidata.
- Definir un transporte cliente-servidor que no exponga repositorio, contexto de confianza, fixtures ni secretos de servidor al APK.
- Revisar dependencias y configuración de compilación Android sobre la rama candidata mínima.
- Validar posteriormente en dispositivo físico y generar APK de pruebas solo con autorización independiente.

## Criterio de cierre
Las 18 comprobaciones deben ejecutarse y documentarse; los casos adicionales de seguridad, integración real del transporte y validación Android deben tener evidencia propia. No considerar terminada la aplicación por el solo hecho de guardar archivos o pasar pruebas sintéticas. No habilitar operaciones con dinero real.
