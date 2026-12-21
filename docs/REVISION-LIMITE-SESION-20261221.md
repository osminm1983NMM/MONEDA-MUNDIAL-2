# Revisión estática: límite de sesión en actualización de cuenta — 21/12/2026

Revisión examinada: d6ba285c28c0ce6a0537da947409d05ced2f096d (App.js).
Estado: propuesta de corrección, no aplicada ni probada.

## Hallazgo
En refreshAccount (líneas 217–277), las tres lecturas de datos usan readAccountWithDeadline y Promise.allSettled. Sin embargo, la comprobación final auth.getSession() (línea 245) se ejecuta después de salir del lector acotado. Si esa promesa no termina, la función conserva syncing=true y no alcanza catch/finally mientras esa revisión siga vigente. Además, la comprobación ya no consume una plaza del lector. Es un escenario potencial deducido del código, no un fallo reproducido en dispositivo.

## Cambio mínimo propuesto
Tras finalizar las tres lecturas, trasladar la verificación de sesión al interior del mismo callback acotado y devolverla como cuarto resultado. No iniciar esa comprobación si el signal está abortado o la revisión dejó de ser vigente. Mantener las verificaciones posteriores de identidad y revisión antes de publicar los datos.

```diff
-      const [w, h, a] = await readAccountWithDeadline(async signal => {
+      const [w, h, a, auth] = await readAccountWithDeadline(async signal => {
@@
-        return results.map(item => { if (item.status === 'rejected') throw item.reason; return item.value; });
+        const values = results.map(item => { if (item.status === 'rejected') throw item.reason; return item.value; });
+        if (signal.aborted || !current()) throw new Error('READ_TIMEOUT');
+        const auth = await supabase.auth.getSession();
+        return [...values, auth];
@@
-      const auth = await supabase.auth.getSession();
       if (!current()) return false;
```

getSession no acepta el AbortSignal de este lector: el límite devuelve control a la interfaz, pero la plaza debe seguir ocupada hasta que la promesa subyacente termine. No liberarla artificialmente ni lanzar reintentos ilimitados. Si todas las plazas permanecen ocupadas, mostrar READ_BUSY y conservar el saldo como no verificado. El servidor debe verificar identidad y revocación de forma independiente.

## Casos de regresión propuestos (no ejecutados)
1. Tres lecturas válidas y sesión coincidente: publica saldo/historial.
2. getSession pendiente más allá del límite: saldo no verificado y sincronización finalizada.
3. Resolución tardía posterior al límite: no publica el saldo tardío.
4. Cambio A/B durante getSession: no publica datos de A en B.
5. Salir y volver a A durante getSession: rechaza revisión obsoleta.
6. Sesión nula/error: no publica la proyección.
7. Agotamiento de plazas: READ_BUSY sin lecturas ilimitadas; recuperación al finalizar las promesas pendientes.
8. Timeout de datos antes de comprobar sesión: no inicia getSession tardío.

## Otras puertas pendientes
- Las 46 pruebas del 20/12 verifican módulos, no este flujo completo de App.js.
- El fixture histórico documentado carece de reserved_cents: no sustituirlo por cero. Validar el esquema aislado compatible antes de la conexión.
- DEMO_NETWORK_APPROVED y DEMO_RECEIPT_HISTORY_ENABLED permanecen false; el cliente permanece nulo.
- La APK offline del 18/12 corresponde a otra revisión. No confundirla con la candidata del 20/12.

No se cambió código ejecutable, main, Supabase, fondos ni APK. No se iniciaron pruebas ni despliegues. El diff anterior es una propuesta para revisión antes de integrar y validar bajo autorización.
