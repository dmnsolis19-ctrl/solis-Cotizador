# SOLIS Cotizador v3.12.0 — conversión, búsqueda global, historial de cliente y respaldo

## Qué cambia

**Marcar una oferta como perdida, con motivo.** En **Gestionar**, una oferta enviada tiene «Marcar como perdida» con un motivo (precio, plazo, eligió a otro proveedor, sin respuesta, proyecto cancelado o postergado, alcance distinto, otro). Queda en el historial y en la auditoría. «Reabrir oferta» la devuelve a *Enviada* si fue un error. Requiere el permiso de aprobar cotizaciones.

**Panel de conversión (Resumen).** Muestra cuántas ofertas se enviaron, aprobaron, perdieron o siguen en espera, el porcentaje de aprobación y los montos netos por moneda, con selector de período (30 días, 90 días, 12 meses, todo) y un gráfico de *por qué se pierden*. Cuenta solo la última revisión de cada cotización enviada; los borradores no cuentan, y el porcentaje se calcula solo sobre ofertas cerradas (las que siguen en espera no bajan ni suben la tasa).

**Búsqueda global (Ctrl+K).** En la barra superior, siempre visible: busque por número de cotización, cliente, proyecto, RUT, material u orden de trabajo, con flechas y Enter. Ignora tildes y mayúsculas, muestra solo la última revisión de cada cotización y solo lo que su rol puede ver. Funciona sin conexión sobre los datos ya cargados.

**Historial de cliente.** El botón **Historial** en Clientes muestra sus personas de contacto (marcando a quienes ya no trabajan allí), todas sus cotizaciones con estado y monto, cuántas se aprobaron o perdieron y el total aprobado.

**Cargar la oferta del proveedor desde su archivo.** En *Comparar ofertas recibidas*, **Cargar archivo** lee un CSV o Excel con una columna de precio y una de descripción o código, y completa los precios de ese proveedor. Asocia por código exacto, luego por descripción igual y, al final, por descripción contenida (mínimo 5 letras). Informa cuántos precios cargó y cuáles quedaron sin precio; nunca adivina cuando no hay parecido. Entiende números como `$ 1.234,50`.

**Aprobar y crear la orden en un paso.** En Gestionar, una oferta enviada tiene «Aprobar y crear orden». Si la aprobación falla, no intenta crear la orden; si la aprobación resulta y la orden no, lo avisa y la aprobación queda registrada.

**Respaldo de datos.** En **Tu empresa**, «Descargar respaldo (JSON)» entrega clientes, biblioteca, cotizaciones con sus partidas e historial, plantillas, órdenes, proveedores y configuración. Solo administradores. **No incluye** usuarios, contraseñas, sesiones ni la bitácora. Contiene datos comerciales y bancarios: guárdelo en un lugar seguro. Cada descarga queda en la auditoría.

**Resumen diario más completo y con hora elegida.** El correo diario ahora incluye también las órdenes de trabajo atrasadas o que vencen en 3 días, y en **Tu empresa** puede elegir la hora (0–23, hora de Chile; vacío = 8:00). El cron pasó a ejecutarse cada hora y cada cuenta recibe su resumen solo a la hora que eligió.

## Actualizar

1. Respalde el código y la base D1; sincronice los cambios offline pendientes.
2. Copie el contenido a la raíz conservando su configuración de Cloudflare y secretos.
3. Despliegue. La versión del paquete es **3.12.0** (caché `v3120`).
4. **Importante:** el cron cambió de `0 12 * * *` a `0 * * * *` (cada hora). Si configuró el cron a mano en el panel de Cloudflare, actualícelo; con Wrangler se aplica solo. Si no lo cambia, el cron seguirá corriendo una sola vez al día (12:00 UTC) y el correo solo saldrá si esa hora coincide con la elegida en Chile (en horario de invierno son las 8:00 y en verano las 9:00), así que podría dejar de llegar.
5. Opcional: en **Tu empresa** elija la hora del resumen diario.

**No hay migraciones nuevas.** Verifique los archivos con `node scripts/verify-distribution.mjs`.

## Limitaciones

- «Aprobar y crear orden» crea la orden; los materiales de la orden se siguen gestionando desde la orden.
- La carga de archivos del proveedor lee la primera hoja y hasta 500 filas; no evalúa fórmulas (pegue como valores).
- Los precios de la comparación siguen guardándose solo en el dispositivo; al historial va solo el resumen.
- El respaldo es una exportación: aún no hay una función para restaurarlo desde la aplicación.
- Lo que no se incluyó en esta versión: aceptación en línea por el cliente, orden de compra desde la oferta ganadora, cotización en UF/dólar con conversión, secciones con subtotales y margen por tipo de servicio.

## Verificación

`npm run check`. Pruebas nuevas en `tests/contacts-templates.test.mjs`: conversión, marcar perdida y reabrir (motivo, estados, cuentas aisladas, permisos), búsqueda global, respaldo (permiso, aislamiento, sin credenciales), carga de archivos del proveedor, hora elegida del resumen y órdenes en el resumen. Además se recorrió en un navegador contra una base local: Ctrl+K, marcar perdida y reabrir, panel de conversión, historial de cliente, descarga del respaldo y carga del archivo del proveedor.
