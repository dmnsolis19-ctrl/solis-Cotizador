import { and, count, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { quoteEvents, quoteItems, quotes, workOrders } from "@/db/schema";
import { writeAuditEvent } from "@/lib/audit";
import { authorizationResponse, requirePermission } from "@/lib/auth";
import { documentScope, reserveDocumentSequence } from "@/lib/sequences";
import { pendingMaterialPrices, readMaterialGroups } from "@/lib/material-groups";
import { businessDate, businessYear } from "@/lib/dates";
import { LOSS_REASON_CODES } from "@/lib/loss-reasons";
import { canApprove, canCreateRevision, canCreateWorkOrder, canFreeze, revisionNumber } from "@/lib/workflow";

const flowSchema = z.object({
  action: z.enum(["lock", "revision", "approve", "create_order", "followup", "supplier_request", "lose", "reopen"]),
  reason: z.enum(LOSS_REASON_CODES).optional(),
  quotePublicId: z.string().min(8),
  actor: z.string().trim().default(""),
  detail: z.string().trim().max(2000).default(""),
  responsible: z.string().trim().default(""),
});

function updatePayload(payloadJson: string, changes: Record<string, unknown>) {
  try { return JSON.stringify({ ...JSON.parse(payloadJson), ...changes }); }
  catch { return JSON.stringify(changes); }
}

async function addEvent(ownerEmail: string, quotePublicId: string, eventType: string, actor: string, detail: string) {
  await getDb().insert(quoteEvents).values({
    publicId: crypto.randomUUID(), ownerEmail, quotePublicId, eventType, actor, detail,
    createdAt: new Date().toISOString(),
  });
}

export async function POST(request: Request) {
  try {
    const input = flowSchema.parse(await request.json());
    const session = await requirePermission(["approve", "create_order", "lose", "reopen"].includes(input.action) ? "quotes.approve" : "quotes.flow");
    const ownerEmail = session.ownerEmail;
    const actor = session.user.name || session.user.email;
    const db = getDb();
    const [quote] = await db.select().from(quotes)
      .where(and(eq(quotes.ownerEmail, ownerEmail), eq(quotes.publicId, input.quotePublicId))).limit(1);
    if (!quote) return Response.json({ error: "La cotización no existe." }, { status: 404 });

    if (quote.status === "Eliminada") return Response.json({ error: "Restaure la cotización desde la papelera antes de continuar." }, { status: 409 });

    // Light-weight history entries: they never change the quote itself.
    if (input.action === "followup" || input.action === "supplier_request") {
      const followup = input.action === "followup";
      await addEvent(ownerEmail, quote.publicId, followup ? "SEGUIMIENTO_REALIZADO" : "SOLICITUD_PROVEEDOR", actor, input.detail || (followup ? "Seguimiento al cliente realizado." : "Se preparó una solicitud de precios a proveedor."));
      await writeAuditEvent(session, { action: followup ? "QUOTE_FOLLOWUP" : "QUOTE_SUPPLIER_REQUEST", entityType: "quote", entityPublicId: quote.publicId, detail: { number: quote.number } });
      return Response.json({ ok: true, message: followup ? "Seguimiento registrado." : "Solicitud registrada." });
    }

    if (input.action === "lose" || input.action === "reopen") {
      const lose = input.action === "lose";
      if (!quote.locked) return Response.json({ error: "Solo puede cerrar una oferta ya enviada (congelada)." }, { status: 409 });
      if (lose && quote.status !== "Enviada") return Response.json({ error: "Solo una oferta enviada puede marcarse como perdida." }, { status: 409 });
      if (lose && !input.reason) return Response.json({ error: "Indique el motivo de la pérdida." }, { status: 400 });
      if (!lose && quote.status !== "Rechazada") return Response.json({ error: "Solo una oferta perdida puede reabrirse." }, { status: 409 });
      const now = new Date().toISOString();
      const changes = lose
        ? { status: "Rechazada", lost_reason: input.reason, lost_detail: input.detail, lost_at: now }
        : { status: "Enviada", lost_reason: "", lost_detail: "", lost_at: "" };
      const updated = await db.update(quotes).set({ status: lose ? "Rechazada" : "Enviada", updatedAt: now, payloadJson: updatePayload(quote.payloadJson, changes) })
        .where(and(eq(quotes.ownerEmail, ownerEmail), eq(quotes.publicId, quote.publicId), eq(quotes.updatedAt, quote.updatedAt), eq(quotes.status, quote.status))).returning({ publicId: quotes.publicId });
      if (!updated.length) return Response.json({ error: "La cotización cambió en otro dispositivo. Actualice e intente de nuevo." }, { status: 409 });
      await addEvent(ownerEmail, quote.publicId, lose ? "PERDIDA" : "REABIERTA", actor, lose ? `${input.reason}${input.detail ? ` · ${input.detail}` : ""}` : input.detail || "Oferta reabierta.");
      await writeAuditEvent(session, { action: lose ? "QUOTE_LOST" : "QUOTE_REOPENED", entityType: "quote", entityPublicId: quote.publicId, detail: { number: quote.number, reason: input.reason ?? "" } });
      return Response.json({ ok: true, message: lose ? "Oferta marcada como perdida." : "Oferta reabierta." });
    }

    if (input.action === "lock") {
      if (!canFreeze(quote)) return Response.json({ error: "La versión ya está congelada." }, { status: 409 });
      if (pendingMaterialPrices(readMaterialGroups(quote.payloadJson))) return Response.json({ error: "Confirme los precios de todos los materiales antes de congelar la oferta." }, { status: 409 });
      const now = new Date().toISOString();
      const frozen = await db.update(quotes).set({
        locked: true, lockedAt: now, status: "Enviada", updatedAt: now,
        payloadJson: updatePayload(quote.payloadJson, { locked: true, locked_at: now, status: "Enviada" }),
      }).where(and(eq(quotes.ownerEmail, ownerEmail), eq(quotes.publicId, quote.publicId), eq(quotes.updatedAt, quote.updatedAt), eq(quotes.locked, false))).returning({ publicId: quotes.publicId });
      if (!frozen.length) return Response.json({ error: "La cotización cambió en otro dispositivo. Actualice antes de congelar." }, { status: 409 });
      await addEvent(ownerEmail, quote.publicId, "VERSION_CONGELADA", actor, input.detail || "Versión congelada para preservar el documento enviado.");
      await writeAuditEvent(session, { action: "QUOTE_LOCKED", entityType: "quote", entityPublicId: quote.publicId, detail: { number: quote.number } });
      return Response.json({ ok: true, message: "Versión congelada." });
    }

    if (input.action === "revision") {
      if (!canCreateRevision(quote)) return Response.json({ error: "Debe congelar la versión antes de crear una revisión." }, { status: 409 });
      if (!input.detail) return Response.json({ error: "Indique el motivo de la revisión." }, { status: 400 });
      const rootId = quote.rootPublicId || quote.publicId;
      const chain = await db.select().from(quotes).where(and(eq(quotes.ownerEmail, ownerEmail), eq(quotes.rootPublicId, rootId))).orderBy(desc(quotes.revision));
      const revision = (chain[0]?.revision ?? quote.revision) + 1;
      const publicId = crypto.randomUUID();
      const number = revisionNumber(quote.number, revision);
      const now = new Date().toISOString();
      const [sourceItem] = await db.select({ publicId: quoteItems.publicId }).from(quoteItems).where(and(eq(quoteItems.ownerEmail, ownerEmail), eq(quoteItems.quotePublicId, quote.publicId))).limit(1);
      if (!sourceItem) return Response.json({ error: "La versión de origen no contiene partidas y no puede revisarse." }, { status: 409 });
      await db.batch([
        db.insert(quotes).values({
          ...quote, publicId, number, rootPublicId: rootId, parentPublicId: quote.publicId, revision,
          status: "Borrador", locked: false, lockedAt: "", approvedAt: "", approvedBy: "", approvalNotes: "",
          payloadJson: updatePayload(quote.payloadJson, {
            public_id: publicId, number, root_public_id: rootId, parent_public_id: quote.publicId,
            revision, revision_reason: input.detail, status: "Borrador", locked: false,
            locked_at: "", approved_at: "", approved_by: "", approval_notes: "",
          }),
          updatedAt: now,
        }),
        // Copy in SQL: four bound values regardless of the number of lines.
        // Header and items remain in the same atomic D1 batch.
        db.insert(quoteItems).select(sql`
          SELECT ${publicId} || ':item:' || position, owner_email, ${publicId},
            position, name, detail, quantity, unit, unit_cost, unit_price
          FROM quote_items
          WHERE owner_email = ${ownerEmail} AND quote_public_id = ${quote.publicId}
        `),
      ]);
      await addEvent(ownerEmail, quote.publicId, "REVISION_DERIVADA", actor, `Nueva versión ${number}.`);
      await addEvent(ownerEmail, publicId, "REVISION_CREADA", actor, input.detail);
      await writeAuditEvent(session, { action: "QUOTE_REVISION_CREATED", entityType: "quote", entityPublicId: publicId, detail: { sourcePublicId: quote.publicId, number, reason: input.detail } });
      return Response.json({ ok: true, message: `Revisión ${number} creada.`, publicId });
    }

    if (input.action === "approve") {
      if (!quote.locked) return Response.json({ error: "Solo puede aprobar una versión congelada." }, { status: 409 });
      if (!canApprove(quote)) return Response.json({ error: "La cotización ya está aprobada." }, { status: 409 });
      const now = new Date().toISOString();
      await db.update(quotes).set({
        status: "Aprobada", approvedAt: now, approvedBy: actor, approvalNotes: input.detail, updatedAt: now,
        payloadJson: updatePayload(quote.payloadJson, { status: "Aprobada", approved_at: now, approved_by: actor, approval_notes: input.detail }),
      }).where(and(eq(quotes.ownerEmail, ownerEmail), eq(quotes.publicId, quote.publicId)));
      await addEvent(ownerEmail, quote.publicId, "APROBADA", actor, input.detail || "Aprobación registrada.");
      await writeAuditEvent(session, { action: "QUOTE_APPROVED", entityType: "quote", entityPublicId: quote.publicId, detail: { number: quote.number, reference: input.detail } });
      return Response.json({ ok: true, message: "Aprobación registrada." });
    }

    if (!canCreateWorkOrder(quote)) return Response.json({ error: "La orden solo puede crearse desde una cotización aprobada." }, { status: 409 });
    const existing = await db.select().from(workOrders).where(and(eq(workOrders.ownerEmail, ownerEmail), eq(workOrders.quotePublicId, quote.publicId))).limit(1);
    if (existing.length) return Response.json({ error: `Ya existe la orden ${existing[0].number}.` }, { status: 409 });
    const [{ value }] = await db.select({ value: count() }).from(workOrders).where(eq(workOrders.ownerEmail, ownerEmail));
    const sequence = await reserveDocumentSequence(ownerEmail, documentScope("work_order"), Number(value));
    const number = `SIS-OT-${businessYear()}-${String(sequence).padStart(3, "0")}`;
    const publicId = crypto.randomUUID();
    const now = new Date().toISOString();
    const payload = {
      public_id: publicId, number, quote_public_id: quote.publicId, quote_number: quote.number,
      created_date: businessDate(), client_name: quote.clientName, project: quote.project,
      status: "Pendiente", responsible: input.responsible, notes: input.detail,
      currency: quote.currency, approved_sale: quote.netSubtotal,
    };
    await db.insert(workOrders).values({
      publicId, ownerEmail, number, quotePublicId: quote.publicId, clientName: quote.clientName,
      project: quote.project, status: "Pendiente", responsible: input.responsible,
      createdDate: businessDate(), currency: quote.currency, approvedSale: quote.netSubtotal,
      notes: input.detail, payloadJson: JSON.stringify(payload), updatedAt: now,
    });
    await addEvent(ownerEmail, quote.publicId, "ORDEN_TRABAJO_CREADA", actor, number);
    await writeAuditEvent(session, { action: "WORK_ORDER_CREATED", entityType: "work_order", entityPublicId: publicId, detail: { number, quotePublicId: quote.publicId, responsible: input.responsible } });
    return Response.json({ ok: true, message: `Orden ${number} creada.`, publicId });
  } catch (error) {
    const auth = authorizationResponse(error); if (auth) return auth;
    const message = error instanceof z.ZodError ? "Revise la acción y los datos ingresados." : error instanceof Error ? error.message : "No fue posible completar el flujo.";
    return Response.json({ error: message }, { status: 400 });
  }
}
