# SOLIS Cotizador v3.10.0 — seguimiento, duplicar, vistas guardadas y contactos inactivos

## Qué cambia

**Seguimiento de ofertas enviadas.** En el panel de Operación aparece **Seguimientos sugeridos**: cotizaciones en estado *Enviada* sin novedades hace 7 días o más (desde la emisión o desde el último seguimiento marcado). Cada una tiene **Abrir**. Dentro de la cotización, **Marcar seguimiento realizado** deja un evento en el historial y reinicia la cuenta de días.

**Mensajes dirigidos a la persona elegida.** El mensaje de seguimiento, el correo y el WhatsApp usan la persona de contacto elegida en la cotización (nombre, correo y teléfono), en lugar del contacto principal de la empresa. La entrega de documentos también propone ese destinatario.

**Duplicar una cotización.** El botón **Duplicar** abre una cotización nueva con las partidas, listas de materiales y condiciones de la anterior, sin cliente (se elige otro) y con el proyecto marcado «(copia)».

**Vistas guardadas de cotizaciones.** Sobre los filtros hay vistas listas (*Por vencer*, *Vencidas*, *Borradores*) y puede guardar sus propias combinaciones con nombre (hasta 12, en este dispositivo).

**Historial de solicitudes a proveedores.** En el panel de materiales puede indicar el nombre del proveedor; al copiar, descargar o enviar la lista queda un evento en el historial de la cotización.

**Contactos inactivos.** Cada persona de contacto tiene la casilla «Sigue trabajando allí». Si la desmarca, deja de ofrecerse en cotizaciones nuevas, pero no se borra y las cotizaciones antiguas conservan su nombre.

**Código más ordenado.** `app/cotizador-app.tsx` se dividió en parte: componentes menores (`components/app-bits.tsx`), tipos (`lib/app-types.ts`), utilidades (`lib/app-helpers.ts`), paneles de administración (`components/admin-panels.tsx`) y tablas (`components/record-tables.tsx`).

## Limitaciones conocidas

- El historial de solicitudes a proveedores registra qué se envió y a quién, pero **no compara ofertas recibidas**; para eso se sigue usando el comparador de proveedores existente.
- La división del archivo principal es parcial: los formularios y diálogos grandes siguen en `app/cotizador-app.tsx`.

## Actualizar

1. Respalde el código y la base D1; sincronice los cambios offline pendientes.
2. Copie el contenido a la raíz conservando su configuración de Cloudflare.
3. Confirme en la rama vinculada a Cloudflare. La versión del paquete es **3.10.0** (caché `v3100`).

**No hay migraciones nuevas.** Verifique los archivos con `node scripts/verify-distribution.mjs`.

## Verificación

`npm run check`. Pruebas nuevas en `tests/contacts-templates.test.mjs` (seguimientos, vistas guardadas, contactos inactivos).
