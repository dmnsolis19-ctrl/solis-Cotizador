import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { appSettings, quoteEvents, quotes, workOrders } from "@/db/schema";
import { businessDate } from "@/lib/dates";
import { buildDigest } from "@/lib/expiry-digest";
import { emailConfigured, sendApplicationEmail } from "@/lib/email-service";

type Deps = { send?: typeof sendApplicationEmail; ready?: () => boolean; date?: string; hour?: number };
export const DEFAULT_ALERT_HOUR = 8;
export const businessHour = (now = new Date()) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Santiago", hour: "2-digit", hourCycle: "h23" }).format(now));
export type DigestResult = { owner: string; status: "sent" | "empty" | "failed"; error?: string };

// Corre una vez al día (cron del worker). Solo escribe a quien dejó un correo de avisos
// en «Tu empresa»; sin pendientes no envía nada. La clave de idempotencia evita duplicados.
export async function runDailyDigest({ send = sendApplicationEmail, ready = emailConfigured, date = businessDate(), hour = businessHour() }: Deps = {}): Promise<DigestResult[]> {
  if (!ready()) return [];
  const db = getDb();
  const settings = await db.select().from(appSettings);
  const results: DigestResult[] = [];
  for (const row of settings) {
    let company: Record<string, unknown> = {};
    try { company = JSON.parse(row.companyJson || "{}"); } catch { continue; }
    const to = String(company.alert_email || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) continue;
    // El cron corre cada hora; cada cuenta recibe su resumen solo a la hora que eligió (por defecto 8:00).
    const chosen = Number.parseInt(String(company.alert_hour ?? ""), 10);
    if ((Number.isInteger(chosen) && chosen >= 0 && chosen <= 23 ? chosen : DEFAULT_ALERT_HOUR) !== hour) continue;
    try {
      const [quoteRows, eventRows, orderRows] = await Promise.all([
        db.select().from(quotes).where(eq(quotes.ownerEmail, row.ownerEmail)),
        db.select().from(quoteEvents).where(eq(quoteEvents.ownerEmail, row.ownerEmail)),
        db.select().from(workOrders).where(eq(workOrders.ownerEmail, row.ownerEmail)),
      ]);
      const digest = buildDigest(quoteRows.map((q) => ({ ...q, clientPublicId: q.clientPublicId || "", payloadJson: q.payloadJson || "" })) as never, eventRows as never, date, String(company.commercial_name || "SOLIS"), orderRows as never);
      if (digest.isEmpty) { results.push({ owner: row.ownerEmail, status: "empty" }); continue; }
      await send({ to, subject: digest.subject, text: digest.text, attachments: [] }, `digest-${row.ownerEmail}-${date}`);
      results.push({ owner: row.ownerEmail, status: "sent" });
    } catch (error) { results.push({ owner: row.ownerEmail, status: "failed", error: error instanceof Error ? error.message : "error" }); }
  }
  return results;
}
