# Evidencia de validación aislada — 16 de diciembre de 2026

## Resultado confirmado

Corte exacto ejecutado: `ab27747e04bd94bbe5ce63065baca74603738eca`.
Rama: `validation/identity-financial-20261216`.
[GitHub Actions, ejecución 49854586473](https://github.com/osminm1983NMM/MONEDA-MUNDIAL-2/actions/runs/49854586473).
Tres trabajos completados con success; registros de cada trabajo revisados.

| Trabajo | ID | Comprobaciones aprobadas |
|---|---:|---:|
| Núcleo financiero sintético | 153622750822 | 12 |
| TLS local con runtime simulado | 153622750128 | 7 |
| React con componentes nativos simulados (6 síncronas, 7 asíncronas) | 153622750648 | 13 |
| Total de casos distintos | | 32/32 |

No sumar las 25 comprobaciones del corte anterior: están incluidas en las 32 actuales.
No se probó una APK, un dispositivo real, dinero real, sesiones de proveedor ni transferencias reales. Las consultas sintéticas son de solo lectura. No se modificó Supabase ni se fusionó main.

## Decisión de promoción

Comparación realizada contra main `061400167e629440a5b8647d685ab21fea72503c`: rama divergente, 1447 commits por delante y 4 por detrás. La API devuelve un máximo parcial de 300 archivos. No fusionar en bloque.
App.js de la rama validada tiene blob `4d8043e551c54502130e6b94d9d4b9a01e4c5998`; en main, `0230beedc1220301ab0d79907ff23533ae38fbf0`. La APK original no incorpora el módulo asíncrono validado.

## Cierre de la candidata Android

1. Usar una rama nueva desde main vigente, no desde la rama divergente, para cambios de entrega.
2. Revisar el diferencial mínimo y conservar el flujo DEMO aceptado, incluida recuperación de cuenta.
3. La pantalla asíncrona y el host sólo admiten fixtures. El cliente TLS usa un origen .invalid, por diseño. No sustituirlo por un servicio real sin un contrato de autenticación y endpoint LAB explícitamente aprobados. El runtime, repositorio, certificados y fixtures de servidor deben quedar fuera del bundle.
4. Verificar resolución de módulos, configuración Expo/Metro y dependencias en una compilación aislada antes de generar APK. El app.json existente utiliza com.monedamundial.app; una APK experimental independiente debe tener otro identificador si se pretende coexistencia sin reemplazar la instalada.
5. Generar una APK de prueba sólo después de autorizar esa compilación y definir si corresponde a DEMO existente o a una candidata LAB aislada. Registrar hash, commit y resultado.
6. Validar instalación física, autenticación, consultas, transferencia ficticia, conciliación e historial del flujo que efectivamente se incorpore. No afirmar soporte operativo de transferencias/conversiones basándose en comprobaciones de consulta.

Estado: evidencia de 32 casos aprobados, no certificación de entrega. Próxima prioridad: consolidar sobre una base de entrega mínima y verificar compilación sin despliegue.
