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
