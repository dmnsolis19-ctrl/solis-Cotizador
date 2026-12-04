# SOLIS Cotizador v3.10.0 — seguimiento, duplicar, vistas guardadas y contactos inactivos

## Qué cambia

**Seguimiento de ofertas enviadas.** En el panel de Operación aparece **Seguimientos sugeridos**: cotizaciones en estado *Enviada* sin novedades hace 7 días o más (desde la emisión o desde el último seguimiento marcado). Cada una tiene **Abrir**. Dentro de la cotización, **Marcar seguimiento realizado** deja un evento en el historial y reinicia la cuenta de días.

**Mensajes dirigidos a la persona elegida.** El mensaje de seguimiento, el correo y el WhatsApp usan la persona de contacto elegida en la cotización (nombre, correo y teléfono), en lugar del contacto principal de la empresa. La entrega de documentos también propone ese destinatario.

**Duplicar una cotización.** El botón **Duplicar** abre una cotización nueva con las partidas, listas de materiales y condiciones de la anterior, sin cliente (se elige otro) y con el proyecto marcado «(copia)».

**Vistas guardadas de cotizaciones.** Sobre los filtros hay vistas listas (*Por vencer*, *Vencidas*, *Borradores*) y puede guardar sus propias combinaciones con nombre (hasta 12, en este dispositivo).

**Historial de solicitudes a proveedores.** En el panel de materiales puede indicar el nombre del proveedor; al copiar, descargar o enviar la lista queda un evento en el historial de la cotización.

**Comparar ofertas recibidas.** En el mismo panel, **Comparar ofertas recibidas** muestra una tabla con los artículos de la lista y una columna por proveedor (hasta 6). Anote el precio neto por unidad y el despacho: se calcula el total de cada oferta, se resalta el precio más bajo de cada artículo y se señala la mejor oferta. Una oferta con precios faltantes se marca como incompleta y no se elige como mejor, porque siempre parecería la más barata. **Registrar comparación en el historial** deja un resumen en la cotización. Los precios quedan como borrador en este dispositivo (por cotización), así que puede retomarlos otro día; no hay conversión de monedas. **Copiar pedido a la mejor oferta** prepara el texto del pedido al proveedor ganador, para revisarlo y enviarlo. Para compras con aprobación sigue existiendo el comparador de *Inventario y compras*.

**Contactos inactivos.** Cada persona de contacto tiene la casilla «Sigue trabajando allí». Si la desmarca, deja de ofrecerse en cotizaciones nuevas, pero no se borra y las cotizaciones antiguas conservan su nombre.

**Código más ordenado.** `app/cotizador-app.tsx` bajó de unas 4.700 a unas 1.150 líneas. Se movió a: `components/app-bits.tsx` (componentes menores), `lib/app-types.ts` (tipos), `lib/app-helpers.ts` (utilidades), `components/admin-panels.tsx` (usuarios y auditoría), `components/record-tables.tsx` (tablas), `components/order-panels.tsx` (ejecución en terreno, firma y orden de trabajo), `components/finance-panels.tsx` (cobranza, rentabilidad, documentos e inventario) y `components/record-dialogs.tsx` (resumen y diálogos de cliente, biblioteca, cola y flujo de cotización) y `components/quote-dialog.tsx` (editor de cotización). No cambia el comportamiento.

## Limitaciones conocidas

- Los precios de la comparación se guardan solo en el dispositivo donde se escriben y no se convierten entre monedas; al historial va solo el resumen.
- En `app/cotizador-app.tsx` quedan la carga de datos y la orquestación general.

## Actualizar

1. Respalde el código y la base D1; sincronice los cambios offline pendientes.
2. Copie el contenido a la raíz conservando su configuración de Cloudflare.
3. Confirme en la rama vinculada a Cloudflare. La versión del paquete es **3.10.0** (caché `v3100`).

**No hay migraciones nuevas.** Verifique los archivos con `node scripts/verify-distribution.mjs`.

## Verificación

`npm run check`. Pruebas nuevas en `tests/contacts-templates.test.mjs` (seguimientos, vistas guardadas, contactos inactivos, comparación de ofertas). Además se recorrió en un navegador contra una base local: vistas guardadas, comparación y registro en el historial, marcar seguimiento, duplicar, las diez secciones del menú y la comparación a 375 px sin desborde..
