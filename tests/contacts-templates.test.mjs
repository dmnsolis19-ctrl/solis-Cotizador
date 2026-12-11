import assert from "node:assert/strict";
import test, { after } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const sqlite = new DatabaseSync(":memory:");
for (const f of (await readdir(new URL("../drizzle", import.meta.url))).filter((f) => f.endsWith(".sql")).sort()) sqlite.exec(await readFile(new URL(`../drizzle/${f}`, import.meta.url), "utf8"));
const state = globalThis.__solisContactTests = { owner: "owner@solis.test", permissions: ["clients.read", "clients.write", "quotes.read", "quotes.write", "catalog.write", "catalog.read"] };
function statement(sql, values = []) {
  const query = sqlite.prepare(sql);
  const returnsRows = /^\s*select\b|\breturning\b/i.test(sql);
  const result = () => { const results = returnsRows ? query.all(...values) : []; const run = returnsRows ? { changes: 0 } : query.run(...values); return { success: true, results, meta: { changes: Number(run.changes), last_row_id: Number(run.lastInsertRowid || 0) } }; };
  return { bind: (...args) => statement(sql, args), all: async () => result(), run: async () => result(), raw: async () => query.all(...values).map((row) => Object.values(row)), first: async () => query.get(...values), _result: result };
}
state.env = { DB: { prepare: (sql) => statement(sql), batch: async (statements) => { sqlite.exec("BEGIN"); try { const results = statements.map((s) => s._result()); sqlite.exec("COMMIT"); return results; } catch (e) { sqlite.exec("ROLLBACK"); throw e; } } } };
const vite = await createServer({ appType: "custom", configFile: false, root, resolve: { alias: [{ find: "@/lib/auth", replacement: "virtual:contact-auth" }, { find: "@", replacement: root }] }, server: { middlewareMode: true }, plugins: [{ name: "contact-bindings", resolveId(id) { if (["cloudflare:workers", "virtual:contact-auth"].includes(id)) return `\0${id}`; }, load(id) {
  if (id === "\0cloudflare:workers") return "export const env = globalThis.__solisContactTests.env;";
  if (id === "\0virtual:contact-auth") return `export class AuthorizationError extends Error { constructor(message, status) { super(message); this.status=status; } } export const authorizationResponse=e=>e instanceof AuthorizationError?Response.json({error:e.message},{status:e.status}):null; export async function requirePermission(p) { const s=globalThis.__solisContactTests;if(!s.permissions.includes(p)) throw new AuthorizationError('Sin permiso',403);return {ownerEmail:s.owner,user:{publicId:'user-test',name:'Test',email:'test@solis.test',role:'administrator'},permissions:s.permissions}; }`;
} }] });
after(async () => { await vite.close(); sqlite.close(); delete globalThis.__solisContactTests; });
const load = (path) => vite.ssrLoadModule(path);
const clientsRoute = await load("/app/api/clients/route.ts");
const templatesRoute = await load("/app/api/quote-templates/route.ts");
const contacts = await load("/lib/client-contacts.ts");
const library = await load("/lib/library-draft.ts");
const templates = await load("/lib/quote-templates.ts");
const materials = await load("/lib/material-groups.ts");
const req = (body, method = "POST", url = "https://solis.test/api") => new Request(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const ok = async (response, code = 200) => { const body = await response.json(); assert.equal(response.status, code, JSON.stringify(body)); return body; };
const person = (name, extra = {}) => ({ id: crypto.randomUUID(), name, role: "", email: "", phone: "", ...extra });

test("a company keeps several contact people and they survive an edit that does not send them", async () => {
  const publicId = crypto.randomUUID();
  const peopleList = [person("Ana Pérez", { role: "Jefa de mantención", email: "ana@empresa.cl" }), person("Luis Soto", { phone: "+56911112222" })];
  const created = await ok(await clientsRoute.POST(req({ publicId, name: "Empresa X", contactName: "María Gómez", email: "maria@empresa.cl", contacts: peopleList })), 201);
  assert.equal(created.client.contactName, "María Gómez");
  assert.deepEqual(contacts.readClientContacts(created.client.payloadJson).map((c) => c.name), ["Ana Pérez", "Luis Soto"]);
  // An older offline operation has no `contacts`: it must not erase the people.
  const updated = await ok(await clientsRoute.PATCH(req({ publicId, name: "Empresa X SpA", contactName: "María Gómez", expectedUpdatedAt: created.client.updatedAt }, "PATCH")));
  assert.equal(updated.client.name, "Empresa X SpA");
  assert.equal(contacts.readClientContacts(updated.client.payloadJson).length, 2);
  // Sending an explicit list replaces it, including emptying it.
  const emptied = await ok(await clientsRoute.PATCH(req({ publicId, name: "Empresa X SpA", contacts: [], expectedUpdatedAt: updated.client.updatedAt }, "PATCH")));
  assert.equal(contacts.readClientContacts(emptied.client.payloadJson).length, 0);
});

test("contact people are validated", async () => {
  const bad = await clientsRoute.POST(req({ name: "Empresa Y", contacts: [person("Z", { email: "no-es-correo" })] }));
  assert.equal(bad.status, 400);
  const tooMany = await clientsRoute.POST(req({ name: "Empresa Z", contacts: Array.from({ length: 26 }, (_, i) => person(`Persona ${i}`)) }));
  assert.equal(tooMany.status, 400);
});

test("contact selector lists the primary contact first, then the other people", () => {
  const options = contacts.allClientContacts({ contactName: "María", email: "m@x.cl", phone: "1", contacts: [person("Ana")] });
  assert.deepEqual(options.map((o) => o.name), ["María", "Ana"]);
  assert.equal(options[0].id, contacts.PRIMARY_CONTACT_ID);
  assert.deepEqual(contacts.allClientContacts({ contactName: "", contacts: [person("Solo")] }).map((o) => o.name), ["Solo"]);
  assert.deepEqual(contacts.allClientContacts(undefined), []);
});

test("the PDF addresses the contact chosen for the quote and falls back to the company data", () => {
  const client = { name: "Empresa X", contactName: "María", email: "maria@x.cl", phone: "100" };
  const chosen = JSON.stringify({ contactId: "a", contactName: "Ana Pérez", contactRole: "Jefa", contactEmail: "ana@x.cl", contactPhone: "" });
  const result = contacts.clientForQuotePdf(client, chosen);
  assert.equal(result.contactName, "Ana Pérez (Jefa)");
  assert.equal(result.email, "ana@x.cl");
  assert.equal(result.phone, "100");
  assert.equal(contacts.clientForQuotePdf(client, "{}"), client);
  assert.equal(contacts.clientForQuotePdf(client, "no es json"), client);
  assert.equal(contacts.clientForQuotePdf(undefined, chosen), undefined);
});

test("manual lines get the next free MAN- code and similar library items are detected", () => {
  assert.equal(library.nextManualCode([]), "MAN-001");
  assert.equal(library.nextManualCode(["MAN-001", "man-009", "ABC-777", "MAN-X"]), "MAN-010");
  const items = [{ name: "Cable 3x2,5 mm", unit: "m", currency: "CLP", code: "A" }];
  assert.equal(library.findSimilarLibraryItem(items, { name: " cable 3X2,5 MM ", unit: "M" }, "CLP")?.code, "A");
  assert.equal(library.findSimilarLibraryItem(items, { name: "Cable 3x2,5 mm", unit: "un" }, "CLP"), undefined);
  assert.equal(library.findSimilarLibraryItem(items, { name: "Cable 3x2,5 mm", unit: "m" }, "USD"), undefined);
});

const content = (overrides = {}) => ({ currency: "CLP", taxPercent: 19, paymentTerms: "50% anticipo", items: [{ name: "Mantención mensual", detail: "Visita técnica", quantity: 1, unit: "mes", unitCost: 80000, unitPrice: 150000 }], materialGroups: [], ...overrides });

test("a quote can be saved as a template, listed, loaded, renamed and deleted", async () => {
  const created = await ok(await templatesRoute.POST(req({ name: "Mantención mensual", description: "Contratos de mantención", content: content() })), 201);
  const publicId = created.template.publicId;
  const list = await ok(await templatesRoute.GET(req(undefined, "GET", "https://solis.test/api/quote-templates")));
  assert.equal(list.templates.length, 1);
  assert.deepEqual({ name: list.templates[0].name, lineCount: list.templates[0].lineCount, currency: list.templates[0].currency }, { name: "Mantención mensual", lineCount: 1, currency: "CLP" });
  assert.equal(list.templates[0].content, undefined, "summaries stay light");
  const detail = await ok(await templatesRoute.GET(req(undefined, "GET", `https://solis.test/api/quote-templates?publicId=${publicId}`)));
  assert.equal(detail.template.content.items[0].unitPrice, 150000);
  assert.equal(detail.template.content.paymentTerms, "50% anticipo");
  assert.equal(JSON.stringify(detail).includes("clientPublicId"), false, "a template never carries a client");
  await ok(await templatesRoute.POST(req({ publicId, name: "Mantención mensual v2", content: content({ validityDays: 30 }) })));
  assert.equal((await ok(await templatesRoute.GET(req(undefined, "GET", "https://solis.test/api/quote-templates")))).templates[0].name, "Mantención mensual v2");
  await ok(await templatesRoute.DELETE(req(undefined, "DELETE", `https://solis.test/api/quote-templates?publicId=${publicId}`)));
  assert.equal((await ok(await templatesRoute.GET(req(undefined, "GET", "https://solis.test/api/quote-templates")))).templates.length, 0);
  assert.equal((await templatesRoute.GET(req(undefined, "GET", `https://solis.test/api/quote-templates?publicId=${publicId}`))).status, 404);
  assert.equal((await templatesRoute.DELETE(req(undefined, "DELETE", `https://solis.test/api/quote-templates?publicId=${publicId}`))).status, 404);
});

test("templates reject empty content, repeated names and users without permission", async () => {
  assert.equal((await templatesRoute.POST(req({ name: "Vacía", content: content({ items: [] }) }))).status, 400);
  await ok(await templatesRoute.POST(req({ name: "Única", content: content() })), 201);
  assert.equal((await templatesRoute.POST(req({ name: " única ", content: content() }))).status, 409);
  const previous = state.permissions; state.permissions = ["quotes.read"];
  assert.equal((await templatesRoute.POST(req({ name: "Sin permiso", content: content() }))).status, 403);
  assert.equal((await templatesRoute.DELETE(req(undefined, "DELETE", `https://solis.test/api/quote-templates?publicId=${crypto.randomUUID()}`))).status, 403);
  state.permissions = previous;
});

test("templates from other owners and legacy imported rows are never offered", async () => {
  sqlite.prepare("INSERT INTO quote_templates(public_id,owner_email,name,active,payload_json,updated_at) VALUES (?,?,?,?,?,?)").run("other-owner-template", "otra@empresa.cl", "Ajena", 1, JSON.stringify({ kind: templates.TEMPLATE_KIND, content: content() }), new Date().toISOString());
  sqlite.prepare("INSERT INTO quote_templates(public_id,owner_email,name,active,payload_json,updated_at) VALUES (?,?,?,?,?,?)").run("legacy-template", state.owner, "Importada antigua", 1, JSON.stringify({ name: "Importada antigua", items: [] }), new Date().toISOString());
  const names = (await ok(await templatesRoute.GET(req(undefined, "GET", "https://solis.test/api/quote-templates")))).templates.map((t) => t.name);
  assert.deepEqual(names, ["Única"]);
  assert.equal((await templatesRoute.GET(req(undefined, "GET", "https://solis.test/api/quote-templates?publicId=other-owner-template"))).status, 404);
  assert.equal((await templatesRoute.DELETE(req(undefined, "DELETE", `https://solis.test/api/quote-templates?publicId=${crypto.randomUUID()}`))).status, 404);
});

test("using a template creates fresh identities so two quotes never share list or material ids", () => {
  const group = { id: crypto.randomUUID(), title: "Tablero", customerTitle: "Tablero", detail: "", pricingMode: "cost", pricingPercent: 0, salePrice: 0, materials: [{ id: crypto.randomUUID(), catalogItemPublicId: "", code: "", description: "Interruptor", specification: "", brand: "", quantity: 2, unit: "un", unitCost: 1000, priceStatus: "pending", supplier: "", priceDate: "" }] };
  const copy = templates.instantiateMaterialGroups([group]);
  assert.notEqual(copy[0].id, group.id);
  assert.notEqual(copy[0].materials[0].id, group.materials[0].id);
  assert.equal(copy[0].materials[0].description, "Interruptor");
  assert.equal(copy[0].materials[0].quantity, 2);
});

test("the supplier list includes hand-typed lines and reads as a simple numbered list", () => {
  assert.equal(materials.manualItemsAsGroup([]), null);
  assert.equal(materials.manualItemsAsGroup([{ name: "x", quantity: 1, unit: "un" }]), null, "names shorter than 2 characters are ignored");
  const manual = materials.manualItemsAsGroup([{ name: "Cable 3x2,5", detail: "Libre de halógenos", quantity: 100, unit: "m" }, { name: "Canalización", quantity: 0, unit: "m" }]);
  assert.equal(manual.materials.length, 1, "zero quantities are left out");
  const rows = materials.supplierMaterials([manual]);
  const text = materials.supplierText(rows);
  assert.equal(text, "1. Cable 3x2,5: 100 m\n   Libre de halógenos");
  assert.ok(!JSON.stringify(rows).includes("unitCost"), "no costs reach the supplier");
});

test("quantity fields step by whole numbers instead of 1.01, 1.02", async () => {
  const files = await Promise.all(["app/cotizador-app.tsx", "components/quote-dialog.tsx", "components/material-groups-editor.tsx", "components/catalog-bundles-panel.tsx", "components/metalcon-panel.tsx", "components/supplier-comparison-panel.tsx"].map((f) => readFile(new URL(`../${f}`, import.meta.url), "utf8")));
  for (const source of files) {
    // min must not be a fraction: it is the base the browser adds the step to.
    assert.doesNotMatch(source, /min="0\.0*1"[^>]*step="0\.01"[^>]*value=\{(line\.quantity|entryQuantity|requestQuantity)/);
    assert.doesNotMatch(source, /step="0\.01"[^>]*value=\{(line\.quantity|entryQuantity|requestQuantity|receiptLines)/);
  }
  assert.match(files[1], /min="0"\s+step="any"\s+aria-label=\{`Cantidad de partida/);
});

test("the discard guard tracks edits in a ref so the first keystroke is never swallowed", async () => {
  const app = await readFile(new URL("../components/quote-dialog.tsx", import.meta.url), "utf8");
  assert.match(app, /const touched = useRef\(false\)/);
  assert.match(app, /onInputCapture=\{\(\) => \{ touched\.current = true; \}\}/);
  assert.doesNotMatch(app, /onInputCapture=\{\(\) => setTouched/);
  assert.match(app, /¿Descartar los cambios de esta cotización\?/);
});

test("follow-up reminders, saved views and inactive contacts behave", async () => {
  const { followupDue } = await load("/lib/commercial-overview.ts");
  const { parseSavedViews, addSavedView, removeSavedView, MAX_SAVED_VIEWS } = await load("/lib/saved-views.ts");
  const { allClientContacts, contactOfQuote } = await load("/lib/client-contacts.ts");
  const q = (publicId, issueDate, status = "Enviada") => ({ publicId, rootPublicId: publicId, number: publicId, revision: 1, clientPublicId: "c", clientName: "X", project: "P", issueDate, status, currency: "CLP", netSubtotal: "1", total: "1", updatedAt: issueDate });
  const quotes = [q("A", "2026-01-01"), q("B", "2026-01-08"), q("C", "2026-01-01", "Borrador")];
  const due = followupDue(quotes, [], 7, "2026-01-10");
  assert.deepEqual(due.map((d) => d.quote.publicId), ["A"]);
  const logged = followupDue(quotes, [{ quotePublicId: "A", eventType: "SEGUIMIENTO_REALIZADO", createdAt: "2026-01-09T10:00:00Z" }], 7, "2026-01-10");
  assert.equal(logged.length, 0);
  assert.equal(followupDue(quotes, [], 7, "2026-01-20").length, 2);

  assert.deepEqual(parseSavedViews("basura"), []);
  assert.deepEqual(parseSavedViews('[{"id":1}]'), []);
  let views = addSavedView([], " Mis  ", { status: "Enviada", sort: "bad" }, "1");
  views = addSavedView(views, "mis", { status: "Borrador" }, "2");
  assert.equal(views.length, 1);
  assert.equal(views[0].id, "2");
  for (let i = 0; i < 20; i++) views = addSavedView(views, `v${i}`, {}, String(i));
  assert.equal(views.length, MAX_SAVED_VIEWS);
  assert.equal(removeSavedView(views, views[0].id).length, MAX_SAVED_VIEWS - 1);

  const contacts = allClientContacts({ contactName: "Jefe", contacts: [
    { id: "1", name: "Ana", role: "", email: "", phone: "", active: true },
    { id: "2", name: "Luis", role: "", email: "", phone: "", active: false }] });
  assert.deepEqual(contacts.map((c) => c.name), ["Jefe", "Ana"]);
  assert.equal(contactOfQuote("{}"), null);
  assert.equal(contactOfQuote("no json"), null);
});

test("offer comparison totals ignore incomplete offers when picking the best", async () => {
  const { summarizeOffers, bestOffer, cheapestByRow } = await load("/lib/offer-compare.ts");
  const rows = [{ key: "a", quantity: 2 }, { key: "b", quantity: 10 }];
  const offers = [
    { id: "1", supplier: "Barato parcial", prices: { a: "1" }, dispatch: "" },
    { id: "2", supplier: "Completo", prices: { a: "100", b: "5,5" }, dispatch: "1000" },
    { id: "3", supplier: "Caro", prices: { a: "150", b: "120" }, dispatch: "0" },
  ];
  const sums = summarizeOffers(rows, offers);
  assert.equal(sums[1].total, 1255);
  assert.equal(sums[0].complete, false);
  assert.equal(sums[0].missing, 1);
  assert.equal(bestOffer(sums).id, "2");
  assert.deepEqual(cheapestByRow(rows, offers), { a: "1", b: "2" });
  assert.equal(bestOffer(summarizeOffers(rows, [offers[0]])), null);
});

test("offer comparison keeps drafts per quote on the device and can copy the winning order", async () => {
  const src = await readFile(new URL("../components/offer-compare.tsx", import.meta.url), "utf8");
  assert.match(src, /solis\.offers\.v1\./);
  assert.match(src, /Copiar pedido a la mejor oferta/);
  assert.match(await readFile(new URL("../components/quote-materials-panel.tsx", import.meta.url), "utf8"), /quotePublicId=\{quotePublicId\}/);
});

test("daily digest lists expiring, expired and follow-up offers and stays silent when empty", async () => {
  const { buildDigest } = await load("/lib/expiry-digest.ts");
  const q = (publicId, issueDate, validityDays, status = "Enviada") => ({ publicId, rootPublicId: publicId, number: `N-${publicId}`, revision: 1, clientPublicId: "c", clientName: "Cliente\nSA", project: "P", issueDate, status, currency: "CLP", netSubtotal: "1", total: "1", updatedAt: issueDate, payloadJson: JSON.stringify({ validityDays }) });
  const today = "2026-03-20";
  const digest = buildDigest([q("A", "2026-03-10", 12), q("B", "2026-03-01", 10), q("C", "2026-01-01", 10), q("D", "2026-03-19", 30), q("E", "2026-03-10", 12, "Borrador")], [], today, "SOLIS");
  assert.deepEqual(digest.expiring.map((i) => i.number), ["N-A"]);
  assert.deepEqual(digest.expired.map((i) => i.number), ["N-B"]);      // C venció hace más de 14 días: no se repite
  assert.equal(digest.followups.length, 3);                              // A, B y C llevan 7+ días sin novedades
  assert.match(digest.text, /Ofertas por vencer \(1\)/);
  assert.doesNotMatch(digest.text, /Cliente\nSA/);
  assert.equal(buildDigest([q("D", "2026-03-19", 30)], [], today).isEmpty, true);
});

test("daily digest job sends only to owners with an alert email, once per day, without secrets", async () => {
  const { runDailyDigest } = await load("/lib/digest-job.ts");
  const now = "2026-03-01T00:00:00.000Z";
  sqlite.exec(`INSERT INTO app_settings (owner_email, company_json, updated_at) VALUES ('a@x.cl', '{"alert_email":"avisos@x.cl","commercial_name":"Empresa A"}', '${now}'), ('b@x.cl', '{}', '${now}'), ('c@x.cl', '{"alert_email":"vacio@x.cl"}', '${now}')`);
  const quote = (owner, id) => sqlite.prepare(`INSERT INTO quotes (public_id, owner_email, number, root_public_id, client_name, project, issue_date, status, payload_json) VALUES (?, ?, ?, ?, 'Cliente', 'Proyecto', '2026-03-10', 'Enviada', '{"validityDays":12}')`).run(id, owner, `COT-${id}`, id);
  quote("a@x.cl", "q1"); quote("b@x.cl", "q2");
  const sent = [];
  const send = async (message, key) => { sent.push({ message, key }); return { messageId: "1" }; };
  const results = await runDailyDigest({ send, ready: () => true, date: "2026-03-20", hour: 8 });
  assert.deepEqual(results.map((r) => `${r.owner}:${r.status}`).sort(), ["a@x.cl:sent", "c@x.cl:empty"]);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].message.to, "avisos@x.cl");
  assert.equal(sent[0].key, "digest-a@x.cl-2026-03-20");
  assert.match(sent[0].message.text, /COT-q1/);
  assert.doesNotMatch(sent[0].message.text, /COT-q2/);                  // nunca mezcla cuentas
  assert.deepEqual(await runDailyDigest({ send, ready: () => false, date: "2026-03-20", hour: 8 }), []);
  const failing = await runDailyDigest({ send: async () => { throw new Error("sin servicio"); }, ready: () => true, date: "2026-03-21", hour: 8 });
  assert.equal(failing.find((r) => r.owner === "a@x.cl").status, "failed");
  // hora elegida: la cuenta c quiere el resumen a las 15; a las 8 no se le escribe y a las 15 sí
  sqlite.prepare("UPDATE app_settings SET company_json = '{\"alert_email\":\"tarde@x.cl\",\"alert_hour\":\"15\"}' WHERE owner_email = 'c@x.cl'").run();
  sqlite.prepare(`INSERT INTO quotes (public_id, owner_email, number, root_public_id, client_name, project, issue_date, status, payload_json) VALUES ('q3', 'c@x.cl', 'COT-q3', 'q3', 'Cliente', 'Proyecto', '2026-03-10', 'Enviada', '{"validityDays":12}')`).run();
  sent.length = 0;
  assert.equal((await runDailyDigest({ send, ready: () => true, date: "2026-03-22", hour: 8 })).some((r) => r.owner === "c@x.cl"), false);
  sent.length = 0;
  const afternoon = await runDailyDigest({ send, ready: () => true, date: "2026-03-22", hour: 15 });
  assert.deepEqual(afternoon.map((r) => `${r.owner}:${r.status}`), ["c@x.cl:sent"]);
  assert.equal(sent[0].message.to, "tarde@x.cl");
});

test("daily digest includes late and upcoming work orders but not closed ones", async () => {
  const { buildDigest } = await load("/lib/expiry-digest.ts");
  const order = (number, dueDate, status = "En ejecución", closedAt = "") => ({ number, clientName: "Cliente", project: "Obra", status, dueDate, plannedEnd: "", closedAt });
  const digest = buildDigest([], [], "2026-03-20", "SOLIS", [order("OT-1", "2026-03-15"), order("OT-2", "2026-03-22"), order("OT-3", "2026-04-30"), order("OT-4", "2026-03-10", "En ejecución", "2026-03-11"), order("OT-5", "2026-03-10", "Completada")]);
  assert.deepEqual(digest.orders.map((o) => o.number), ["OT-1", "OT-2"]);
  assert.match(digest.text, /Órdenes de trabajo atrasadas o próximas \(2\)/);
  assert.match(digest.text, /atrasada desde el 2026-03-15/);
  assert.equal(digest.isEmpty, false);
});

test("client import previews rows: validates RUT and email, flags duplicates and rejects bad files", async () => {
  const { previewClientImport, clientImportTemplateCsv } = await load("/lib/client-import.ts");
  const table = [["Razón Social", "RUT", "Contacto", "Email", "Fono"],
    ["Empresa Nueva SpA", "76.123.456-0", "Ana", "ana@x.cl", "+56 9 1"],
    ["Empresa Uno", "12.345.678-5", "", "", ""],
    ["Mala SA", "12.345.678-9", "", "no-es-correo", ""],
    ["Empresa Nueva SpA", "76.123.456-0", "", "", ""],
    ["", "", "", "", ""]];
  const rows = previewClientImport(table, [{ taxId: "12.345.678-5", name: "Empresa Uno" }]);
  assert.equal(rows[0].errors.length, 0);
  assert.equal(rows[0].duplicate, false);
  assert.equal(rows[1].duplicate, true);            // ya existe por RUT
  assert.equal(rows[2].errors.length, 2);           // RUT y correo inválidos
  assert.equal(rows[3].duplicate, true);            // repetido dentro del mismo archivo
  assert.ok(rows[4].errors.length);                 // sin nombre
  assert.throws(() => previewClientImport([["foo"], ["x"]], []), /nombre/);
  assert.throws(() => previewClientImport([["nombre"]], []), /filas/);
  assert.match(clientImportTemplateCsv(), /"nombre";"rut"/);
});

test("automatic pricing computes markup or margin from cost and never prices a free line", async () => {
  const { priceFromCost, calculateQuote } = await load("/lib/pricing.ts");
  assert.equal(priceFromCost(100, "markup", 25), 125);
  assert.equal(priceFromCost(0, "markup", 25), 0);
  assert.equal(priceFromCost(75, "margin", 25), 100);
  assert.equal(priceFromCost(100, "margin", 100), 0);
  // con gastos generales y descuento el margen sobre la venta se mantiene en el resultado
  const economic = { overheadPercent: 10, contingencyPercent: 5, targetMarginPercent: 25, discountPercent: 0, taxPercent: 19, roundingMultiple: 1 };
  const price = priceFromCost(1000, "margin", 30, economic);
  const calc = calculateQuote([{ name: "x", detail: "", quantity: 1, unit: "un", unitCost: 1000, unitPrice: price }], economic);
  assert.ok(Math.abs(calc.marginPercent - 30) < 0.5, `margen ${calc.marginPercent}`);
  const dialog = await readFile(new URL("../components/quote-dialog.tsx", import.meta.url), "utf8");
  assert.match(dialog, /está bajo el objetivo/);
  assert.match(dialog, /Calcular precios faltantes/);
});

test("conversion counts only sent quotes, ignores incomplete rates and groups loss reasons", async () => {
  const { conversionSummary } = await load("/lib/conversion.ts");
  const q = (id, status, total, extra = {}, currency = "CLP", issueDate = "2026-03-10") => ({ publicId: id, rootPublicId: id, number: id, revision: 1, clientPublicId: "c", clientName: "C", project: "P", issueDate, status, currency, netSubtotal: String(total), total: String(total), updatedAt: issueDate, payloadJson: JSON.stringify(extra) });
  const quotes = [q("1", "Aprobada", 1000), q("2", "Rechazada", 400, { lost_reason: "price" }), q("3", "Rechazada", 600, { lost_reason: "price" }), q("4", "Rechazada", 100), q("5", "Enviada", 50), q("6", "Borrador", 999), q("7", "Aprobada", 10, {}, "USD"), q("8", "Rechazada", 5, { lost_reason: "price" }, "CLP", "2025-01-01")];
  const all = conversionSummary(quotes);
  assert.deepEqual([all.sent, all.approved, all.lost, all.open], [7, 2, 4, 1]);   // el borrador no cuenta
  assert.equal(all.rate, 33.3);
  assert.deepEqual(all.reasons.map((r) => `${r.code}:${r.count}`), ["price:3", "none:1"]);
  assert.equal(all.reasons[1].label, "Sin motivo");
  assert.equal(all.byCurrency.find((c) => c.currency === "CLP").lost, 1105);
  const recent = conversionSummary(quotes, "2026-01-01");
  assert.equal(recent.lost, 3);
  assert.equal(conversionSummary([q("9", "Enviada", 5)]).rate, null);
});

test("marking an offer lost needs a reason and a sent quote, can be reopened and respects permissions", async () => {
  const { POST } = await load("/app/api/quote-flow/route.ts");
  state.permissions = ["quotes.read", "quotes.flow", "quotes.approve"];
  const now = "2026-03-01T00:00:00.000Z";
  const insert = (id, owner, status, locked) => sqlite.prepare(`INSERT INTO quotes (public_id, owner_email, number, root_public_id, client_name, project, issue_date, status, locked, payload_json, updated_at) VALUES (?, ?, ?, ?, 'C', 'P', '2026-03-01', ?, ?, '{}', ?)`).run(id, owner, `N-${id}`, id, status, locked, now);
  insert("lost-quote-1", state.owner, "Enviada", 1); insert("lost-draft-1", state.owner, "Borrador", 0); insert("lost-other-1", "otro@x.cl", "Enviada", 1);
  const call = async (body) => { const r = await POST(new Request("http://x/api/quote-flow", { method: "POST", body: JSON.stringify(body) })); return { status: r.status, body: await r.json() }; };
  assert.equal((await call({ action: "lose", quotePublicId: "lost-quote-1" })).status, 400);                       // falta el motivo
  assert.equal((await call({ action: "lose", quotePublicId: "lost-quote-1", reason: "inventado" })).status, 400);   // motivo inválido
  assert.equal((await call({ action: "lose", quotePublicId: "lost-draft-1", reason: "price" })).status, 409);       // no está enviada
  assert.equal((await call({ action: "lose", quotePublicId: "lost-other-1", reason: "price" })).status, 404);       // otra cuenta
  assert.equal((await call({ action: "reopen", quotePublicId: "lost-quote-1" })).status, 409);                      // aún no está perdida
  const ok = await call({ action: "lose", quotePublicId: "lost-quote-1", reason: "price", detail: "Muy caro" });
  assert.equal(ok.status, 200);
  const row = sqlite.prepare("SELECT status, payload_json FROM quotes WHERE public_id = 'lost-quote-1'").get();
  assert.equal(row.status, "Rechazada");
  assert.equal(JSON.parse(row.payload_json).lost_reason, "price");
  assert.equal((await call({ action: "lose", quotePublicId: "lost-quote-1", reason: "price" })).status, 409);       // ya perdida
  assert.equal(sqlite.prepare("SELECT event_type FROM quote_events WHERE quote_public_id = 'lost-quote-1' ORDER BY rowid DESC").get().event_type, "PERDIDA");
  state.permissions = ["quotes.read", "quotes.flow"];
  assert.equal((await call({ action: "reopen", quotePublicId: "lost-quote-1" })).status, 403);                      // sin quotes.approve
  state.permissions = ["quotes.read", "quotes.flow", "quotes.approve"];
  assert.equal((await call({ action: "reopen", quotePublicId: "lost-quote-1" })).status, 200);
  assert.equal(sqlite.prepare("SELECT status FROM quotes WHERE public_id = 'lost-quote-1'").get().status, "Enviada");
  state.permissions = ["clients.read", "clients.write", "quotes.read", "quotes.write", "catalog.write", "catalog.read"];
});

test("global search ignores accents, shows only the latest revision and caps each kind", async () => {
  const { searchAll } = await load("/lib/global-search.ts");
  const quote = (publicId, rootPublicId, number, revision, clientName = "Ingeniería Pérez") => ({ publicId, rootPublicId, number, revision, clientName, project: "Tablero MCC", status: "Enviada", updatedAt: "2026-01-01" });
  const sources = {
    quotes: [quote("a1", "a", "COT-001", 1), quote("a2", "a", "COT-001-R02", 2), quote("b1", "b", "COT-002", 1, "Otra SA")],
    clients: Array.from({ length: 9 }, (_, i) => ({ publicId: `c${i}`, name: `Pérez ${i}`, taxId: "", contactName: "", email: "" })),
    catalog: [{ publicId: "k1", code: "MAN-001", name: "Contactor 25A", category: "Tableros", description: "" }],
    orders: [{ publicId: "o1", number: "OT-1", clientName: "Ingeniería Pérez", project: "Planta", status: "Pendiente" }],
  };
  assert.deepEqual(searchAll("", sources), []);
  const hits = searchAll("INGENIERIA perez", sources);
  assert.deepEqual(hits.map((h) => `${h.kind}:${h.id}`), ["quote:a2", "order:o1"]);   // solo R02 y no la R01
  assert.equal(searchAll("pérez", sources).filter((h) => h.kind === "client").length, 5);
  assert.equal(searchAll("contactor 25a", sources)[0].kind, "catalog");
  assert.deepEqual(searchAll("zzz", sources), []);
  assert.deepEqual(searchAll("COT", { ...sources, quotes: [] }).filter((h) => h.kind === "quote"), []);
});

test("backup export needs the settings permission, stays in the account and leaves out credentials", async () => {
  const { GET } = await load("/app/api/backup/route.ts");
  state.permissions = ["clients.read"];
  assert.equal((await GET()).status, 403);
  state.permissions = ["settings.manage"];
  sqlite.prepare("INSERT INTO clients (public_id, owner_email, name) VALUES ('bk-c1', ?, 'Cliente Respaldo')").run(state.owner);
  sqlite.prepare("INSERT INTO clients (public_id, owner_email, name) VALUES ('bk-c2', 'otro@x.cl', 'Cliente Ajeno')").run();
  const response = await GET();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-disposition"), /Respaldo_SOLIS_\d{4}-\d{2}-\d{2}\.json/);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const text = await response.text();
  const body = JSON.parse(text);
  assert.equal(body.format, "solis.backup.v1");
  assert.ok(body.data.clients.some((c) => c.name === "Cliente Respaldo"));
  assert.ok(!text.includes("Cliente Ajeno"));
  assert.ok(!/password|credential|session/i.test(Object.keys(body.data).join(",")));
  state.permissions = ["clients.read", "clients.write", "quotes.read", "quotes.write", "catalog.write", "catalog.read"];
});

test("supplier offer files match prices by code, description or contained text and parse Chilean numbers", async () => {
  const { matchOfferFile, parsePrice } = await load("/lib/offer-import.ts");
  const { rowKey } = await load("/lib/offer-compare.ts");
  assert.equal(parsePrice("$ 1.234,50"), 1234.5);
  assert.equal(parsePrice("1.234"), 1234);
  assert.equal(parsePrice("12,5"), 12.5);
  assert.equal(parsePrice("1234.5"), 1234.5);
  assert.equal(parsePrice("0"), null);
  assert.equal(parsePrice("a consultar"), null);
  const row = (code, description, unit = "un") => ({ code, description, specification: "", brand: "", unit });
  const rows = [row("C-25", "Contactor 25A"), row("", "Cable 2,5 mm² verde"), row("", "Interruptor termomagnético"), row("", "Otro")];
  const table = [["Código", "Descripción", "Precio Unitario"], ["C-25", "Contactor tripolar 25 A", "$ 12.500"], ["X", "cable 2,5 mm verde 100m rollo", "$85.000"], ["", "Interruptor Termomagnético", "9.990,50"], ["", "Sin precio", "consultar"]];
  const result = matchOfferFile(table, rows);
  assert.equal(result.matched, 3);
  assert.equal(result.prices[rowKey(rows[0])], "12500");          // por código
  assert.equal(result.prices[rowKey(rows[2])], "9990.5");         // por descripción igual, sin tildes ni mayúsculas
  assert.equal(result.prices[rowKey(rows[1])], "85000");          // descripción del proveedor que contiene la nuestra
  assert.deepEqual(result.unmatched, ["Otro"]);
  assert.equal(matchOfferFile([["Descripción", "Precio"], ["Cable 4 mm azul", "10"], ["ab", "5"]], rows).matched, 0);   // nada parecido: no se adivina
  assert.throws(() => matchOfferFile([["Descripción", "Cantidad"], ["a", "1"]], rows), /precio/);
  assert.throws(() => matchOfferFile([["Precio"], ["10"]], rows), /descripción o de código/);
  assert.throws(() => matchOfferFile([["Precio"]], rows), /filas/);
});

test("the flow dialog offers lose, reopen and approve-and-create, and the top bar mounts the global search", async () => {
  const dialogs = await readFile(new URL("../components/record-dialogs.tsx", import.meta.url), "utf8");
  assert.match(dialogs, /Marcar como perdida/);
  assert.match(dialogs, /Reabrir oferta/);
  assert.match(dialogs, /Aprobar y crear orden/);
  assert.match(dialogs, /await post\("approve"\);\s+try \{\s+const order = await post\("create_order"\)/);   // si aprobar falla, no se intenta la orden
  const app = await readFile(new URL("../app/cotizador-app.tsx", import.meta.url), "utf8");
  assert.ok(app.indexOf("<CommandPalette") < app.indexOf('aria-label="Nueva cotización"'));                       // en la barra superior, visible en todas las secciones
  assert.match(app, /can\("quotes\.read"\) \? data\.quotes : \[\]/);                                               // solo busca lo que el rol puede leer
});
