import { z } from "zod";

// Contactos adicionales por área. El contacto principal sigue viviendo en las
// columnas contactName/email/phone del cliente para no romper nada existente.
const emailField = z.string().trim().max(254).refine((value) => !value || z.string().email().safeParse(value).success, "El correo del contacto no es válido.").default("");

export const clientContactSchema = z.object({
  id: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1, "Cada contacto necesita un nombre.").max(180),
  role: z.string().trim().max(120).default(""),
  email: emailField,
  phone: z.string().trim().max(60).default(""),
});
export const clientContactsSchema = z.array(clientContactSchema).max(30).default([]);
export type ClientContact = z.infer<typeof clientContactSchema>;

// Copia del contacto elegido que queda guardada en la cotización.
export const quoteContactSchema = z.object({
  id: z.string().trim().max(60).default("main"),
  name: z.string().trim().max(180).default(""),
  role: z.string().trim().max(120).default(""),
  email: z.string().trim().max(254).default(""),
  phone: z.string().trim().max(60).default(""),
});
export type QuoteContact = z.infer<typeof quoteContactSchema>;

export const MAIN_CONTACT_ID = "main";

export function contactOptions(client: { contactName?: string; email?: string; phone?: string; contacts?: ClientContact[] } | undefined): QuoteContact[] {
  if (!client) return [];
  const options: QuoteContact[] = [];
  if (client.contactName || client.email || client.phone) options.push({ id: MAIN_CONTACT_ID, name: client.contactName || "Contacto principal", role: "Principal", email: client.email || "", phone: client.phone || "" });
  for (const contact of client.contacts ?? []) options.push({ id: contact.id, name: contact.name, role: contact.role, email: contact.email, phone: contact.phone });
  return options;
}

export function parseClientContacts(payloadJson: string | null | undefined): ClientContact[] {
  try {
    const parsed = clientContactsSchema.safeParse(JSON.parse(payloadJson || "{}").contacts ?? []);
    return parsed.success ? parsed.data : [];
  } catch { return []; }
}

export function readQuoteContact(payloadJson: string | null | undefined): QuoteContact | undefined {
  try {
    const raw = JSON.parse(payloadJson || "{}").contact;
    const parsed = quoteContactSchema.safeParse(raw);
    return raw && parsed.success && (parsed.data.name || parsed.data.email) ? parsed.data : undefined;
  } catch { return undefined; }
}
