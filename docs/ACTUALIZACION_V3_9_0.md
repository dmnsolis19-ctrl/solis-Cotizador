# SOLIS Cotizador v3.9.0 — contactos, plantillas y biblioteca desde la cotización

## Qué cambia

**Varias personas de contacto por empresa.** En Clientes, cada empresa conserva su contacto principal y puede agregar otras personas (nombre, cargo, correo y teléfono). Al crear o editar una cotización aparece **Persona de contacto**: por defecto el contacto principal, pero puede elegir a otra persona. Esa elección queda guardada en la cotización y el PDF comercial sale dirigido a esa persona, con su correo y teléfono. Si cambia después los datos del cliente, las cotizaciones ya emitidas no cambian.

**Cantidades que avanzan de 1 en 1.** Las flechas de los campos de cantidad pasaban de 1 a 1,01 porque el mínimo `0,01` era también la base del paso. Ahora van 1, 2, 3… y se siguen aceptando decimales escritos a mano (por ejemplo 2,5 metros). Se corrigió en partidas, listas de materiales, conjuntos, inventario, recepciones, comparador de proveedores y Metalcon.

**Guardar una partida o material manual en la biblioteca.** Cada partida escrita a mano tiene el botón de marcador (*Guardar en la biblioteca*); en las listas de materiales aparece dentro de «Especificación, marca y proveedor». Se propone un código libre `MAN-001`, `MAN-002`…, avisa si ya existe algo parecido y la partida queda enlazada al nuevo ítem. Después puede modificarlo en **Biblioteca de precios**. Funciona sin conexión: queda en la cola y se crea al sincronizar.

**Plantillas de cotización.** Con una cotización armada, **Guardar como plantilla** conserva partidas, listas de materiales, precios y condiciones comerciales, pero no el cliente, el número ni la fecha. En **Cotizaciones** aparece la lista de plantillas con **Nueva cotización** y eliminar; dentro de una cotización nueva también puede elegir **Empezar desde una plantilla guardada**. Cargar una plantilla sobre un borrador con contenido pide confirmación. Guardar o eliminar plantillas requiere conexión. Las plantillas usan la tabla `quote_templates` que ya existía: **no hay migraciones nuevas**.

**Listado simple para el proveedor.** El panel *Solicitar precios a proveedores* (en Gestionar de cada cotización) ahora:
- incluye también las partidas escritas a mano, no solo las listas de materiales; puede desmarcar lo que no corresponda;
- genera un PDF con una tabla compacta: N°, material, descripción, cantidad, unidad y una columna vacía para que el proveedor anote su precio;
- tiene **Copiar lista**, un texto numerado (nombre, cantidad, descripción) listo para pegar en WhatsApp o correo; las listas cortas viajan dentro del mensaje.
Nunca incluye costos internos ni precios de venta.

**Otras mejoras de uso.**
- Al cerrar una cotización con cambios sin guardar (Escape, clic fuera o Cancelar) se pregunta si quiere descartarlos.
- El aviso de guardado incompleto dice qué falta (cliente, proyecto o partidas).
- En teléfono, el diálogo de cotización ya no se desborda: antes medía más que la pantalla y recortaba los textos de la izquierda.

## Actualizar

1. Respalde el código y la base D1; sincronice los cambios offline pendientes.
2. Copie el contenido a la raíz del repositorio conservando su configuración de Cloudflare, bindings y secretos.
3. Confirme en la rama vinculada a Cloudflare y compruebe que el despliegue termine bien. La versión del paquete es **3.9.0**.
4. Abra la PWA con conexión: la nueva caché usa `v390`. No borre datos locales con operaciones pendientes.

**No hay migraciones nuevas.** Los contactos adicionales se guardan dentro del registro existente del cliente y la elección de contacto dentro de la cotización; los clientes y cotizaciones anteriores siguen funcionando sin cambios. Puede verificar los archivos con `node scripts/verify-distribution.mjs`.

## Verificación

`npm run check` (tipos, lint, compilación y pruebas). Las pruebas nuevas están en `tests/contacts-templates.test.mjs` y cubren contactos (conservación al editar desde una operación offline antigua, validaciones), el contacto en el PDF, códigos `MAN-`, plantillas (crear, listar, cargar, renombrar, eliminar, duplicados, permisos, aislamiento por cuenta y filas importadas antiguas), el listado de proveedor sin costos y los pasos de cantidad. Además se recorrió el flujo completo en un navegador contra una base local: contacto → partida manual → guardar en biblioteca → plantilla → PDF dirigido a la persona elegida → listado de proveedor, en escritorio y a 375 px.
