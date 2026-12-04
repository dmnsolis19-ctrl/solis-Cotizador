import { z } from "zod";

// Several people can represent one company. The primary contact keeps living in
// the original columns (contact_name/email/phone) so older records, reports and
// the offline cache keep working; the extra people are stored in payload_json.
export const clientContactSchema = z.object({
  id: z.string().trim().min(8).max(80),
  name: z.string().trim().min(2).max(180),
  role: z.string().trim().max(120).default(""),
  email: z.string().trim().max(254).refine((value) => !value || z.string().email().safeParse(value).success, "El correo del contacto no es válido.").default(""),
  phone: z.string().trim().max(60).default(""),
  // A person who left the company is switched off, not deleted: old quotes keep their name.
  active: z.boolean().default(true),
});
export const clientContactsSchema = z.array(clientContactSchema).max(25);
export type ClientContact = z.infer<typeof clientContactSchema>;

export const PRIMARY_CONTACT_ID = "principal";

export function readClientContacts(payloadJson: string | null | undefined): ClientContact[] {
  try {
    const payload = JSON.parse(payloadJson || "{}");
    const parsed = clientContactsSchema.safeParse(payload.contacts ?? []);
    return parsed.success ? parsed.data : [];
  } catch { return []; }
}

type ClientLike = { contactName?: string; email?: string; phone?: string; contacts?: ClientContact[] };

// Primary contact first, then the additional people, ready for a selector.
export function allClientContacts(client: ClientLike | undefined): ClientContact[] {
  if (!client) return [];
  const list: ClientContact[] = [];
  if (client.contactName?.trim()) list.push({ id: PRIMARY_CONTACT_ID, name: client.contactName.trim(), role: "", email: client.email || "", phone: client.phone || "", active: true });
  for (const contact of client.contacts || []) if (contact.active !== false) list.push(contact);
  return list;
}

export type QuoteContact = { contactId: string; contactName: string; contactRole: string; contactEmail: string; contactPhone: string };
export const EMPTY_QUOTE_CONTACT: QuoteContact = { contactId: "", contactName: "", contactRole: "", contactEmail: "", contactPhone: "" };

export function quoteContactFromPayload(payload: Record<string, unknown>): QuoteContact {
  return {
    contactId: String(payload.contactId ?? ""), contactName: String(payload.contactName ?? ""), contactRole: String(payload.contactRole ?? ""),
    contactEmail: String(payload.contactEmail ?? ""), contactPhone: String(payload.contactPhone ?? ""),
  };
}

// Who a quote was addressed to, for follow-ups: the chosen person, or nobody.
export function contactOfQuote(payloadJson: string | undefined): QuoteContact | null {
  try {
    const contact = quoteContactFromPayload(JSON.parse(payloadJson || "{}"));
    return contact.contactName ? contact : null;
  } catch { return null; }
}

// The contact chosen for a quote is a snapshot: later edits of the client never
// rewrite an issued document. Empty fields fall back to the company data.
export function clientForQuotePdf<T extends { contactName?: string; email?: string; phone?: string }>(client: T | undefined, payloadJson: string): T | undefined {
  if (!client) return client;
  let payload: Record<string, unknown> = {};
  try { payload = JSON.parse(payloadJson || "{}"); } catch { /* usa los datos del cliente */ }
  const contact = quoteContactFromPayload(payload);
  if (!contact.contactName) return client;
  return {
    ...client,
    contactName: contact.contactRole ? `${contact.contactName} (${contact.contactRole})` : contact.contactName,
    email: contact.contactEmail || client.email,
    phone: contact.contactPhone || client.phone,
  };
}
