import { z } from "zod";
import { materialGroupsSchema, type MaterialGroup } from "@/lib/material-groups";

export const TEMPLATE_KIND = "solis.quote-template.v1";

const templateItemSchema = z.object({
  name: z.string().trim().min(2).max(240),
  detail: z.string().trim().max(2000).default(""),
  quantity: z.coerce.number().positive().max(1_000_000_000),
  unit: z.string().trim().min(1).max(40),
  unitCost: z.coerce.number().min(0).max(1_000_000_000_000),
  unitPrice: z.coerce.number().min(0).max(1_000_000_000_000),
  sourceCatalogItemPublicId: z.string().uuid().optional(),
});

// Everything a recurring job needs except who it is for, its number and its date.
export const templateContentSchema = z.object({
  currency: z.enum(["CLP", "USD", "EUR", "UF"]).default("CLP"),
  taxPercent: z.coerce.number().min(0).max(100).default(19),
  overheadPercent: z.coerce.number().min(0).max(100).default(10),
  contingencyPercent: z.coerce.number().min(0).max(100).default(5),
  targetMarginPercent: z.coerce.number().min(0).max(99).default(25),
  discountPercent: z.coerce.number().min(0).max(100).default(0),
  roundingMultiple: z.coerce.number().min(0).max(1_000_000_000).default(1000),
  validityDays: z.coerce.number().int().min(1).max(365).default(20),
  paymentTerms: z.string().trim().max(1000).default(""),
  deliveryTerms: z.string().trim().max(1000).default(""),
  notes: z.string().trim().max(4000).default(""),
  technicalValidation: z.string().trim().max(4000).default(""),
  scopeExclusions: z.string().trim().max(4000).default(""),
  materialGroups: materialGroupsSchema.default([]),
  items: z.array(templateItemSchema).max(500).default([]),
});

export const saveTemplateSchema = z.object({
  publicId: z.string().uuid().optional(),
  name: z.string().trim().min(2, "Escriba un nombre para la plantilla.").max(120),
  description: z.string().trim().max(500).default(""),
  content: templateContentSchema,
}).refine((value) => value.content.items.length + value.content.materialGroups.length > 0, { message: "La plantilla necesita al menos una partida o una lista de materiales." });

export type TemplateContent = z.infer<typeof templateContentSchema>;
export type TemplateSummary = { publicId: string; name: string; description: string; currency: string; lineCount: number; materialCount: number; updatedAt: string };

export function templateStoredPayload(input: z.infer<typeof saveTemplateSchema>) {
  return JSON.stringify({ kind: TEMPLATE_KIND, name: input.name, description: input.description, content: input.content });
}

// Rows imported from older backups have another shape and are simply not offered.
export function readTemplate(row: { publicId: string; name: string; payloadJson: string; updatedAt: string }): (TemplateSummary & { content: TemplateContent }) | null {
  try {
    const payload = JSON.parse(row.payloadJson);
    if (payload?.kind !== TEMPLATE_KIND) return null;
    const content = templateContentSchema.parse(payload.content);
    return {
      publicId: row.publicId, name: row.name, description: String(payload.description || ""), currency: content.currency,
      lineCount: content.items.length, materialCount: content.materialGroups.reduce((sum, group) => sum + group.materials.length, 0),
      updatedAt: row.updatedAt, content,
    };
  } catch { return null; }
}

// A template is a copy: every group, material and row gets a fresh identity so
// two quotes created from it never share ids.
export function instantiateMaterialGroups(groups: MaterialGroup[]): MaterialGroup[] {
  return groups.map((group) => ({ ...group, id: crypto.randomUUID(), materials: group.materials.map((material) => ({ ...material, id: crypto.randomUUID() })) }));
}
