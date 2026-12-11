import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { appSettings, catalogBundles, catalogItems, clients, quoteEvents, quoteItems, quoteTemplates, quotes, suppliers, workOrders } from "@/db/schema";
import { writeAuditEvent } from "@/lib/audit";
import { authorizationResponse, requirePermission } from "@/lib/auth";
import { businessDate } from "@/lib/dates";

export const BACKUP_FORMAT = "solis.backup.v1";

// Respaldo de los datos comerciales de la cuenta (solo administradores). Nunca incluye
// usuarios, contraseñas, sesiones ni la bitácora de auditoría.
export async function GET() {
  try {
    const session = await requirePermission("settings.manage");
    const db = getDb(), owner = session.ownerEmail;
    const [settings, clientRows, catalogRows, quoteRows, itemRows, eventRows, templateRows, orderRows, supplierRows, bundleRows] = await Promise.all([
      db.select().from(appSettings).where(eq(appSettings.ownerEmail, owner)),
      db.select().from(clients).where(eq(clients.ownerEmail, owner)),
      db.select().from(catalogItems).where(eq(catalogItems.ownerEmail, owner)),
      db.select().from(quotes).where(eq(quotes.ownerEmail, owner)),
      db.select().from(quoteItems).where(eq(quoteItems.ownerEmail, owner)),
      db.select().from(quoteEvents).where(eq(quoteEvents.ownerEmail, owner)),
      db.select().from(quoteTemplates).where(eq(quoteTemplates.ownerEmail, owner)),
      db.select().from(workOrders).where(eq(workOrders.ownerEmail, owner)),
      db.select().from(suppliers).where(eq(suppliers.ownerEmail, owner)),
      db.select().from(catalogBundles).where(eq(catalogBundles.ownerEmail, owner)),
    ]);
    const date = businessDate();
    const body = { format: BACKUP_FORMAT, exportedAt: new Date().toISOString(), counts: { clients: clientRows.length, catalogItems: catalogRows.length, quotes: quoteRows.length, workOrders: orderRows.length },
      data: { settings, clients: clientRows, catalogItems: catalogRows, quotes: quoteRows, quoteItems: itemRows, quoteEvents: eventRows, quoteTemplates: templateRows, workOrders: orderRows, suppliers: supplierRows, catalogBundles: bundleRows } };
    await writeAuditEvent(session, { action: "BACKUP_EXPORTED", entityType: "settings", entityPublicId: owner, detail: body.counts });
    return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="Respaldo_SOLIS_${date}.json"`, "Cache-Control": "no-store" } });
  } catch (error) {
    return authorizationResponse(error) ?? Response.json({ error: "No fue posible generar el respaldo." }, { status: 500 });
  }
}
