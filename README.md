# SOLIS Cotizador PWA

Aplicación empresarial para cotizaciones, órdenes de trabajo, ejecución en terreno, inventario, compras, cobros y rentabilidad. Se ejecuta sobre Cloudflare Workers, usa D1 para datos estructurados y R2 para documentos y evidencias.

La entrega actual es **v3.12.0**: motivo de pérdida y panel de conversión, búsqueda global (Ctrl+K), historial de cliente, carga de ofertas de proveedores desde archivo, aprobar y crear orden en un paso, respaldo exportable y hora elegida para el resumen diario. Consulte [la guía v3.12.0](docs/ACTUALIZACION_V3_12_0.md). No requiere migraciones nuevas, pero el cron del resumen diario pasó a ser horario.

La entrega anterior fue **v3.11.0**: resumen diario de pendientes por correo, importación de clientes desde archivo, precio automático por margen y aviso de margen bajo. Consulte [la guía v3.11.0](docs/ACTUALIZACION_V3_11_0.md). No requiere migraciones nuevas.

La entrega anterior fue **v3.10.0**: seguimiento de ofertas enviadas, duplicar cotizaciones, vistas guardadas de filtros, historial y comparación de ofertas de proveedores, y contactos inactivos. Consulte [la guía v3.10.0](docs/ACTUALIZACION_V3_10_0.md). No requiere migraciones nuevas.

La entrega anterior fue **v3.9.0**: varias personas de contacto por empresa (con elección en la cotización y en el PDF), cantidades que avanzan de 1 en 1, guardar partidas manuales en la biblioteca, plantillas de cotización, listado simple para proveedores y confirmación antes de descartar una cotización. Consulte [la guía v3.9.0](docs/ACTUALIZACION_V3_9_0.md). No requiere migraciones nuevas.

La v3.8.2 corrige  el límite de parámetros de Cloudflare D1 al crear cotizaciones y revisiones con muchas partidas, manteniendo cabecera y partidas en una misma transacción. Consulte [la guía v3.8.2](docs/ACTUALIZACION_V3_8_2.md). No requiere migraciones nuevas.

La v3.8.1 adapta el PDF comercial al formato SOLIS de referencia, con ficha de cliente en recuadros, encabezado azul de partidas, filas alternadas, totales compactos y datos bancarios configurables. Consulte [la guía de actualización v3.8.1](docs/ACTUALIZACION_V3_8_1.md). Las emisiones históricas conservan su diseño; emita una nueva versión documental para aplicar este formato.

Se mantienen las funciones v3.8.0: papelera recuperable, QR/Code 128, escaneo y recepción de inventario por lotes, seguimiento comercial y adaptación a teléfono/tablet. Consulte [la guía de uso v3.8.0](docs/ACTUALIZACION_V3_8_0.md). No requiere migraciones nuevas sobre v3.7.2 o v3.8.0.

La v3.7.1 mejora la importación de precios con tarjetas para teléfono, filtro de errores e informe de revisión CSV, y corrige el arranque de los scripts copiados sin permisos de ejecución. Consulte [la guía de actualización v3.7.1](docs/ACTUALIZACION_V3_7_1.md).

La v3.7.0 agrega una biblioteca de 56 referencias de Metalcon y complementos, con precios propios, vista previa de importación y conjuntos de Construcción. Conserva las correcciones de instalación, formulario, PDF y campos numéricos. Consulte [la guía de actualización y uso](docs/ACTUALIZACION_V3_7_0.md).

Incluye PDF comercial con formato blanco y azul, logo configurable, 196 referencias eléctricas de Chile con fuente y fecha, edición de precios propios, materiales de órdenes en PDF/CSV, expediente de facturación para el contador y copias de lectura/cola offline por usuario. Las listas internas siguen generando una partida global por título comercial. v3.6 agrega importación Excel/CSV con vista previa, conjuntos, nueve referencias públicas de servicios/mano de obra, cálculo propio por cuadrilla y comparador de proveedores con preparación de compra. Requiere la migración aditiva `0015_little_war_machine.sql` sobre una instalación v3.5 completa. No se publica ni despliega al descomprimir este proyecto.

## Prerequisites

- Node.js `>=22.13.0`
- Linux with `flock`, `curl`, and GNU `timeout`

## Arquitectura

- Next.js 16, React 19 y Vinext/Vite.
- Cloudflare Workers con bindings `DB` (D1) y `BUCKET` (R2).
- Drizzle ORM y migraciones SQL versionadas en `drizzle/`.
- PWA instalable y cola offline en IndexedDB.
- Autenticación propia con correo y contraseña, PBKDF2-SHA-256, sesiones seguras y bloqueo de intentos.

## Acceso inicial

Cuando D1 no contiene usuarios, `/login` muestra el formulario para crear la primera cuenta administradora. Después de configurarla, solo permite iniciar sesión. Los administradores crean las demás cuentas y sus contraseñas iniciales desde **Usuarios y roles**.

Las contraseñas nunca se guardan en texto visible. Las sesiones vencen a las ocho horas y se almacenan como hashes; la cookie es `HttpOnly`, `Secure` y `SameSite=Strict`.

## Diagnostic Commands

- `npm run install:ci`: perform the one bounded lockfile install
- `npm run dev`: start the Vite/Vinext development server
- `npm run build`: build the deployable Sites artifact
- `npm run start`: start the built Vinext application
- `npm run typecheck`: validate strict TypeScript types without emitting files
- `npm run lint`: run the Next.js and TypeScript lint rules
- `npm test`: build and run the complete automated test suite
- `npm run check`: run types, lint, production build and tests
- `npm run db:generate`: generate Drizzle migrations after schema changes

Use build commands for targeted diagnosis after a remote failure, not as part of the normal checkpoint path.

The timeout defaults can be overridden for a controlled canary with `SITES_INSTALL_TIMEOUT`, `SITES_INSTALL_KILL_AFTER`, `SITES_BUILD_TIMEOUT`, and `SITES_BUILD_KILL_AFTER`. A timeout fails the command; the helpers never retry an unchanged install or build.

## Learn More

- [vinext Documentation](https://github.com/cloudflare/vinext)
- [Drizzle D1 Guide](https://orm.drizzle.team/docs/get-started/d1-new)

## SOLIS Cotizador PWA v3.0

La v3.0 incorpora rentabilidad real por orden, comparación entre costo presupuestado y ejecutado, cierre con requisitos operativos, congelamiento del resultado económico e informe final PDF interno.

## SOLIS Cotizador PWA v3.1

La v3.1 agrega documentos internos de cobro, anticipos y avances, pagos parciales, vencimientos, saldos por proyecto y flujo de caja separado por moneda. Estos documentos no reemplazan los DTE tributarios del SII.

## SOLIS Cotizador PWA v3.2

La v3.2 prioriza el uso operativo real:

- Crea y vuelve a editar cotizaciones mientras la versión permanezca en borrador.
- Mantiene la revisión controlada: una versión enviada se congela y la siguiente nace como un borrador independiente con sus propias partidas.
- Detecta ediciones concurrentes y evita mezclar la cabecera de una cotización con partidas guardadas desde otro dispositivo.
- Reserva correlativos de cotización, orden de trabajo, compra y cobro mediante una secuencia atómica por cuenta, tipo y año.
- Condiciona movimientos de inventario, cobros y pagos al saldo vigente para rechazar escrituras concurrentes u overpayments.
- Aísla la cola IndexedDB y la copia offline del panel por usuario autenticado.
- Incorpora una pantalla para revisar, reintentar o descartar operaciones offline con error.
- Conserva el shell autenticado para navegación sin red, no almacena respuestas API ni la pantalla de acceso y purga la copia privada al cerrar sesión.
- Usa la fecha operacional de Chile (`America/Santiago`) en vez de derivarla desde UTC.
- Añade la migración `0014_pretty_emma_frost.sql` para `document_sequences`.
- Actualiza Next.js y agrega comprobación estricta de tipos, lint, compilación y pruebas.

Esta aplicación ejecuta la interfaz y sus rutas API en Cloudflare Workers, conserva los datos estructurados en D1 y guarda documentos, evidencias y firmas en R2. Incluye clientes, biblioteca de precios, cálculo económico, migración `solis.cotizador.v1`, revisiones, aprobación, asignación y ejecución de órdenes.

- Emite cotizaciones comerciales y órdenes de trabajo en PDF.
- Conserva un historial documental versionado con huella SHA-256.
- Administra proveedores y prepara órdenes de compra con costos, descuento, impuesto y aprobación independiente.
- Permite recepciones parciales y valoriza inventario por costo promedio ponderado.
- Carga el costo real a la orden solo cuando el material se entrega al trabajo; las devoluciones lo reversan.
- Emite órdenes de compra PDF internas, versionadas y almacenadas en Cloudflare R2.
- Protege cada descarga mediante identidad, cuenta y permiso del rol.
- Excluye costos internos, utilidad, margen y contingencias del PDF comercial.
- Conserva clientes, ítems, cotizaciones y cambios de órdenes en una cola IndexedDB cuando no hay internet.
- Sincroniza automáticamente al recuperar conexión y permite reintento manual.
- Registra en D1 un comprobante por UUID y huella del contenido para impedir duplicados por reintento.
- Usa cuatro roles: administrador, cotizador, supervisor y técnico.
- Verifica cada permiso en las rutas del servidor; ocultar un botón no es el mecanismo de seguridad.
- Registra usuario, rol, acción, entidad, fecha y detalle de los cambios sensibles en `audit_events`.
- El técnico recibe únicamente órdenes operativas y no recibe costos, márgenes, cotizaciones ni biblioteca de precios.
- Supervisor y administrador asignan cada orden a un técnico o supervisor activo, con prioridad y fecha de compromiso.
- El técnico dispone de **Mis trabajos**, indicadores de vencimiento y avisos internos de nuevas asignaciones.
- La pertenencia de la orden se valida en el servidor al consultar, editar, generar o descargar documentos.
- Las respuestas privadas de las API no se guardan en Cache Storage, evitando mezclar datos entre usuarios del mismo dispositivo.
- Cada orden dispone de checklist obligatorio u opcional, avance, horas, materiales, servicios y gastos reales.
- Supervisor y administrador pueden guardar el checklist de una orden como plantilla reutilizable por categoría; aplicarla siempre crea copias independientes y no altera la plantilla original.
- El técnico puede solicitar materiales directamente desde una actividad, indicando cantidad, unidad, urgencia, fecha requerida y justificación.
- Solicitud, aprobación, rechazo y entrega se mantienen separadas del material realmente consumido y de los costos de ejecución.
- Las solicitudes nuevas pueden quedar en la cola offline; aprobación, rechazo y entrega requieren conexión para evitar decisiones duplicadas.
- Administra múltiples bodegas, existencias físicas, reservas, stock disponible y mínimos de reposición.
- Cada entrada, ajuste, reserva, entrega y devolución genera un movimiento inmutable con usuario, fecha, referencia y saldo anterior/posterior.
- La aprobación de una necesidad no descuenta stock: primero se reserva y solo la entrega física rebaja existencias.
- Cuando el stock es parcial o insuficiente, se crea una solicitud de compra vinculada a la orden, actividad y material original.
- La recepción de una compra incrementa existencias y reserva automáticamente el material pendiente para la orden.
- Los técnicos pueden consultar disponibilidad y trazabilidad de sus órdenes, pero no ajustar inventario ni gestionar compras.
- Actividades y registros operativos pueden quedar en la cola IndexedDB; al recuperar conexión se validan nuevamente la identidad y la asignación.
- Fotografías JPG, PNG o WebP de hasta 8 MB se guardan en R2 y solo son visibles para usuarios autorizados sobre la orden.
- La recepción del cliente conserva nombre, cargo, observación, firma PNG, fecha y usuario que la capturó.
- El PDF operativo puede incorporar una página de ejecución con checklist, horas, registros, evidencias y conformidad vigente.
- Una firma dibujada en pantalla se presenta como aceptación operativa, no como firma electrónica avanzada certificada.
- Si existen actividades obligatorias, la orden no puede marcarse como completada mientras alguna continúe pendiente.
- Los nuevos PDF operativos omiten la venta aprobada; los PDF antiguos se marcan como `legacy` y no pueden descargarse con rol técnico.
- La primera identidad autenticada en una instalación vacía se registra como administrador; los usuarios posteriores deben crearse desde **Usuarios y roles**.

Agregar un usuario a D1 no amplía el acceso privado del Worker. El mismo correo también debe estar autorizado en la política de acceso del sitio. Si un rol se desactiva o una orden se reasigna mientras tiene operaciones offline, el servidor rechazará esas operaciones al sincronizar.

Para trasladarla a una cuenta propia de Cloudflare, consulte [docs/CLOUDFLARE.md](docs/CLOUDFLARE.md).


## SOLIS Cotizador PWA v3.4

La v3.4 agrega listas internas de materiales enlazadas a partidas globales comerciales, exportaciones para proveedores y opciones para compartir PDFs. Consulte [la guía de actualización y uso](docs/ACTUALIZACION_V3_4.md).

- Cada lista conserva sus materiales, títulos interno/comercial, especificaciones, marca/modelo, proveedor de referencia y estado del precio dentro de la revisión.
- El servidor deriva una partida global por lista; no confía en totales calculados por el navegador.
- Precio de venta por costo, recargo, margen objetivo o valor manual. El margen considera gastos generales, contingencia y descuento global.
- Se pueden guardar listas con precios pendientes para consultar proveedores. Antes de congelar la oferta deben confirmarse todos los precios.
- PDF y CSV de solicitud de precios con selección de listas y consolidación técnica; no incluyen costos internos ni precios de venta.
- Estructuras iniciales para fotovoltaica, automatización, climatización y electricidad domiciliaria, que deben completarse con materiales y cantidades reales.
- Compartir PDF comercial mediante el dispositivo; abrir WhatsApp y preparar correo; envío directo opcional mediante Cloudflare Email Service.
- El envío directo solo acepta PDFs de perfil comercial y revisión congelada, conserva un comprobante idempotente y registra la aceptación por el servicio. No afirma entrega final ni lectura.
- No requiere nuevas migraciones sobre una instalación v3.3 con sus migraciones existentes aplicadas.
