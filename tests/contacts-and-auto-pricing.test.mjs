import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import test, { after } from "node:test";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const vite = await createServer({ appType: "custom", configFile: false, root, resolve: { alias: { "@": root } }, server: { middlewareMode: true } });
after(async () => { await vite.close(); });

test("lists the main contact first and then the additional contacts of a client", async () => {
  const { contactOptions } = await vite.ssrLoadModule("/lib/client-contacts.ts");
  const options = contactOptions({ contactName: "Ana", email: "ana@x.cl", phone: "1", contacts: [{ id: "c2", name: "Luis", role: "Compras", email: "luis@x.cl", phone: "2" }] });
  assert.deepEqual(options.map((item) => item.id), ["main", "c2"]);
  assert.equal(options[1].role, "Compras");
  assert.deepEqual(contactOptions({ contacts: [] }), []);
});

test("reads contacts and the chosen quote contact defensively from stored JSON", async () => {
  const { parseClientContacts, readQuoteContact } = await vite.ssrLoadModule("/lib/client-contacts.ts");
  assert.deepEqual(parseClientContacts("no es json"), []);
  assert.deepEqual(parseClientContacts("{}"), []);
  assert.equal(parseClientContacts(JSON.stringify({ contacts: [{ id: "a", name: "Eva" }] }))[0].name, "Eva");
  assert.equal(readQuoteContact("{}"), undefined);
  assert.equal(readQuoteContact(JSON.stringify({ contact: { id: "a", name: "Eva", email: "e@x.cl" } })).email, "e@x.cl");
});

test("calculates the sale price from cost with one quote-wide percentage", async () => {
  const { priceFromCost } = await vite.ssrLoadModule("/lib/pricing.ts");
  assert.equal(priceFromCost(1000, "markup", 25), 1250);
  assert.equal(priceFromCost(0, "markup", 25), 0);
  assert.equal(priceFromCost(750, "margin", 25), 1000);
  assert.equal(priceFromCost(1000, "margin", 100), 0);
  // El margen considera gastos generales y contingencia, igual que las listas.
  assert.equal(priceFromCost(1000, "margin", 25, { overheadPercent: 10, contingencyPercent: 5, discountPercent: 0 }), 1533.33);
});

test("the supplier price request lists materials without per-item price or lead time lines", async () => {
  const { buildSupplierInquiryPdf } = await vite.ssrLoadModule("/lib/pdf-documents.ts");
  const bytes = buildSupplierInquiryPdf({ company: {}, number: "SP-1", project: "Obra", issueDate: "2026-01-01", rows: [{ code: "A", description: "Cable", specification: "", brand: "", quantity: 2, unit: "m", lists: ["L1"] }] });
  const text = Buffer.from(bytes).toString("latin1");
  assert.ok(!text.includes("Precio unitario: ___"));
});

test("flags sent quotes that have been waiting for a reply for a week or more", async () => {
  const { awaitingResponseDays } = await vite.ssrLoadModule("/lib/commercial-overview.ts");
  assert.equal(awaitingResponseDays({ status: "Enviada", updatedAt: "2026-01-01T10:00:00.000Z" }, "2026-01-09"), 8);
  assert.equal(awaitingResponseDays({ status: "Enviada", updatedAt: "2026-01-05T10:00:00.000Z" }, "2026-01-09"), null);
  assert.equal(awaitingResponseDays({ status: "Aprobada", updatedAt: "2025-01-01T10:00:00.000Z" }, "2026-01-09"), null);
});

test("quote templates preload commercial terms and empty material lists, and low margin is detected", async () => {
  const { QUOTE_TEMPLATES, applyQuoteTemplate, belowTargetMargin } = await vite.ssrLoadModule("/lib/quote-templates.ts");
  assert.equal(QUOTE_TEMPLATES.length, 5);
  const applied = applyQuoteTemplate("solar");
  assert.equal(applied.groups.length, 4);
  assert.ok(applied.template.paymentTerms.includes("anticipo"));
  assert.equal(applyQuoteTemplate("inexistente"), undefined);
  assert.equal(belowTargetMargin(18, 25, 1000), true);
  assert.equal(belowTargetMargin(25, 25, 1000), false);
  assert.equal(belowTargetMargin(0, 25, 0), false);
});

test("previews a client import: validates RUT and email, flags duplicates", async () => {
  const { previewClientImport } = await vite.ssrLoadModule("/lib/client-import.ts");
  const table = [["Nombre", "RUT", "Contacto", "Correo", "Teléfono", "Dirección"],
    ["Empresa Uno", "12.345.678-5", "Ana", "ana@uno.cl", "1", ""],
    ["Empresa Dos", "12.345.678-9", "", "malo", "", ""],
    ["Empresa Tres", "6.076.986-9", "", "", "", ""],
    ["Empresa Tres bis", "6.076.986-9", "", "", "", ""],
    ["", "", "", "", "", ""]];
  const rows = previewClientImport(table, [{ taxId: "12.345.678-5", name: "Empresa Uno" }]);
  assert.equal(rows[0].duplicate, true);
  assert.equal(rows[1].errors.length, 2);
  assert.equal(rows[2].errors.length, 0);
  assert.equal(rows[3].duplicate, true);
  assert.ok(rows[4].errors.length >= 1);
  assert.throws(() => previewClientImport([["foo"], ["x"]], []));
});

test("wires the new features into the quote screens", async () => {
  const { readFile } = await import("node:fs/promises");
  const [app, workspace] = await Promise.all([readFile(new URL("../app/cotizador-app.tsx", import.meta.url), "utf8"), readFile(new URL("../components/quote-workspace.tsx", import.meta.url), "utf8")]);
  assert.match(app, /Contacto para esta cotización/);
  assert.match(app, /Aplicar a todas las listas/);
  assert.match(app, /Margen bajo el objetivo/);
  assert.match(app, /ClientImportDialog/);
  assert.match(app, /onDuplicate=/);
  assert.match(workspace, /Sin respuesta hace/);
});
