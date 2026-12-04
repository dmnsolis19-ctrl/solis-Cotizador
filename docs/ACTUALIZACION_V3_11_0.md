# SOLIS Cotizador v3.11.0 — resumen diario de pendientes, importar clientes y precio automático

## Qué cambia

**Resumen diario de pendientes por correo.** En **Tu empresa** hay un nuevo campo, *Correo para el resumen diario de pendientes*. Si lo completa, cada mañana (alrededor de las 8:00–9:00, hora de Chile) recibe un correo con:
- ofertas enviadas **por vencer** (3 días o menos);
- ofertas **vencidas** recientemente (hasta 14 días, para no repetirlas para siempre);
- **seguimientos sugeridos** (7 días o más sin novedades).

Si no hay pendientes, no se envía nada. Si deja el campo vacío, no recibe correos. Cada cuenta recibe solo sus propias cotizaciones, y cada día se envía como máximo un resumen por cuenta.

**Copiar el resumen para WhatsApp.** En el panel de Operación, **Copiar resumen de pendientes** copia el mismo texto, listo para pegar en WhatsApp o en un correo.

**Importar clientes desde un archivo.** En **Clientes**, el botón **Importar** lee un CSV o Excel (hay plantilla descargable), valida RUT y correo, detecta repetidos (por RUT o nombre, también dentro del mismo archivo) y muestra un resumen antes de crear nada. Máximo 300 filas por archivo. Funciona sin conexión: los clientes quedan en la cola y se crean al sincronizar.

**Precio automático en partidas.** Cuando hay partidas con costo y sin precio, el editor de cotización ofrece **Calcular precios faltantes**: por *margen sobre la venta* (por defecto, con su margen objetivo; incluye gastos generales, contingencia y descuento) o por *recargo simple sobre el costo*. Solo toca las partidas sin precio.

**Aviso de margen bajo.** Si el margen de la cotización queda bajo el margen objetivo, aparece un aviso junto a los totales.

## Para activar el correo diario (una sola vez)

El correo usa el mismo servicio de envío que ya usa la aplicación (`EMAIL_FROM` y el binding `EMAIL` o `RESEND_API_KEY`). Si ya envía cotizaciones por correo, no necesita nada más. El cron `0 12 * * *` (12:00 UTC) quedó en `wrangler.production.jsonc`; al desplegar con Wrangler se registra solo. Si en su hosting los cron se configuran aparte, agregue ese horario en el panel de Cloudflare (Workers → su Worker → Triggers → Cron).

## Actualizar

1. Respalde el código y la base D1; sincronice los cambios offline pendientes.
2. Copie el contenido a la raíz conservando su configuración de Cloudflare y secretos.
3. Despliegue. La versión del paquete es **3.11.0** (caché `v3110`).
4. En **Tu empresa**, escriba el correo del resumen diario y guarde.

**No hay migraciones nuevas.** Verifique los archivos con `node scripts/verify-distribution.mjs`.

## Limitaciones

- El resumen automático es por correo; WhatsApp es manual (copiar y pegar), porque su envío automático requiere un servicio de pago aparte.
- La hora del correo es fija; no se puede elegir desde la aplicación.
- No he podido probar el envío real desde esta sesión: se probó la lógica y el envío con un servicio simulado.

## Verificación

`npm run check`. Pruebas nuevas en `tests/contacts-templates.test.mjs` (resumen, job diario con cuentas aisladas e idempotencia, importación de clientes, precio automático). Además se recorrió en un navegador contra una base local: importar clientes, guardar el correo, precio automático y aviso de margen.
