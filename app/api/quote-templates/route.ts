import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { quoteTemplates } from "@/db/schema";
import { writeAuditEvent } from "@/lib/audit";
import { authorizationResponse, requirePermission } from "@/lib/auth";
import { readTemplate, saveTemplateSchema, templateStoredPayload } from "@/lib/quote-templates";

// Without publicId: summaries for the picker. With publicId: the full content.
export async function GET(request: Request) {
  try {
    const session = await requirePermission("quotes.read");
    const publicId = new URL(request.url).searchParams.get("publicId");
    const db = getDb();
    if (publicId) {
      const [row] = await db.select().from(quoteTemplates).where(and(eq(quoteTemplates.ownerEmail, session.ownerEmail), eq(quoteTemplates.publicId, publicId), eq(quoteTemplates.active, true))).limit(1);
      const template = row && readTemplate(row);
      if (!template) return Response.json({ error: "La plantilla no existe o ya no está disponible." }, { status: 404 });
      return Response.json({ template });
    }
    const rows = await db.select().from(quoteTemplates).where(and(eq(quoteTemplates.ownerEmail, session.ownerEmail), eq(quoteTemplates.active, true))).orderBy(desc(quoteTemplates.updatedAt)).limit(200);
    const templates = rows.map(readTemplate).filter((item) => item !== null).map(({ content: _content, ...summary }) => { void _content; return summary; });
    return Response.json({ templates });
  } catch (error) {
    const auth = authorizationResponse(error); if (auth) return auth;
    return Response.json({ error: "No fue posible cargar las plantillas." }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission("quotes.write");
    const ownerEmail = session.ownerEmail;
    const input = saveTemplateSchema.parse(await request.json());
    const db = getDb();
    const publicId = input.publicId ?? crypto.randomUUID();
    const [existing] = await db.select().from(quoteTemplates).where(eq(quoteTemplates.publicId, publicId)).limit(1);
    if (existing && existing.ownerEmail !== ownerEmail) return Response.json({ error: "El identificador de la plantilla pertenece a otro espacio." }, { status: 409 });
    const duplicate = (await db.select({ publicId: quoteTemplates.publicId, name: quoteTemplates.name }).from(quoteTemplates).where(and(eq(quoteTemplates.ownerEmail, ownerEmail), eq(quoteTemplates.active, true))))
      .find((row) => row.publicId !== publicId && row.name.trim().toLocaleLowerCase("es-CL") === input.name.toLocaleLowerCase("es-CL"));
    if (duplicate) return Response.json({ error: "Ya existe una plantilla con ese nombre. Use otro nombre o elimine la anterior." }, { status: 409 });
    const updatedAt = new Date().toISOString();
    const values = { name: input.name, active: true, payloadJson: templateStoredPayload(input), updatedAt };
    if (existing) await db.update(quoteTemplates).set(values).where(and(eq(quoteTemplates.ownerEmail, ownerEmail), eq(quoteTemplates.publicId, publicId)));
    else await db.insert(quoteTemplates).values({ publicId, ownerEmail, ...values });
    await writeAuditEvent(session, { action: existing ? "QUOTE_TEMPLATE_UPDATED" : "QUOTE_TEMPLATE_CREATED", entityType: "quote_template", entityPublicId: publicId, detail: { name: input.name } });
    return Response.json({ template: { publicId, name: input.name, updatedAt } }, { status: existing ? 200 : 201 });
  } catch (error) {
    const auth = authorizationResponse(error); if (auth) return auth;
    const message = error instanceof z.ZodError ? error.issues[0]?.message || "Revise los datos de la plantilla." : "No fue posible guardar la plantilla.";
    return Response.json({ error: message }, { status: 400 });
  }
}

// Archiving keeps old quotes untouched: they never depended on the template.
export async function DELETE(request: Request) {
  try {
    const session = await requirePermission("quotes.write");
    const publicId = z.string().uuid().parse(new URL(request.url).searchParams.get("publicId"));
    const db = getDb();
    const [row] = await db.update(quoteTemplates).set({ active: false, updatedAt: new Date().toISOString() }).where(and(eq(quoteTemplates.ownerEmail, session.ownerEmail), eq(quoteTemplates.publicId, publicId), eq(quoteTemplates.active, true))).returning();
    if (!row) return Response.json({ error: "La plantilla no existe o ya fue eliminada." }, { status: 404 });
    await writeAuditEvent(session, { action: "QUOTE_TEMPLATE_DELETED", entityType: "quote_template", entityPublicId: publicId, detail: { name: row.name } });
    return Response.json({ ok: true });
  } catch (error) {
    const auth = authorizationResponse(error); if (auth) return auth;
    return Response.json({ error: "No fue posible eliminar la plantilla." }, { status: 400 });
  }
}
