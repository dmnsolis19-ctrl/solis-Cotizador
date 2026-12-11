"use client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { money, statusClass } from "@/lib/app-helpers";
import type { Client, Quote } from "@/lib/app-types";
import { conversionSummary } from "@/lib/conversion";
import { latestQuoteVersions } from "@/lib/commercial-overview";

// Todo lo de un cliente en una pantalla: personas de contacto, cotizaciones y cuánto se le ha aprobado.
export function ClientHistoryDialog({ client, quotes, onOpenQuote, onClose }: { client: Client; quotes: Quote[]; onOpenQuote?: (quote: Quote) => void; onClose: () => void }) {
  const own = latestQuoteVersions(quotes.filter((quote) => quote.clientPublicId === client.publicId)).sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.number.localeCompare(a.number));
  const summary = conversionSummary(own);
  const contacts = [client.contactName ? { id: "main", name: client.contactName, role: "Principal", email: client.email, phone: client.phone, active: true } : null, ...(client.contacts || [])].filter((contact): contact is NonNullable<typeof contact> => Boolean(contact));
  return <Dialog open onOpenChange={(next) => { if (!next) onClose(); }}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>{client.name}</DialogTitle><DialogDescription>{[client.taxId, client.address].filter(Boolean).join(" · ") || "Historial comercial del cliente"}</DialogDescription></DialogHeader>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[["Cotizaciones", own.length], ["Aprobadas", summary.approved], ["Perdidas", summary.lost], ["Aprobación", summary.rate === null ? "—" : `${summary.rate} %`]].map(([label, value]) => <div key={String(label)} className="rounded-xl border bg-slate-50 p-3"><div className="text-xs text-slate-500">{label}</div><div className="text-lg font-bold">{value}</div></div>)}
      </div>
      {summary.byCurrency.some((row) => row.approved > 0) && <p className="text-xs text-slate-600">Aprobado (neto): {summary.byCurrency.filter((row) => row.approved > 0).map((row) => money(String(row.approved), row.currency)).join(" · ")}</p>}
      <section aria-label="Personas de contacto"><h3 className="mb-2 text-sm font-semibold">Personas de contacto</h3>
        {contacts.length ? <ul className="space-y-1 text-sm">{contacts.map((contact) => <li key={contact.id} className={contact.active === false ? "text-slate-400 line-through" : ""}><strong>{contact.name}</strong>{contact.role ? ` · ${contact.role}` : ""}{contact.email ? ` · ${contact.email}` : ""}{contact.phone ? ` · ${contact.phone}` : ""}{contact.active === false && <span className="ml-1 no-underline">(ya no trabaja allí)</span>}</li>)}</ul> : <p className="text-sm text-slate-500">Sin contactos registrados.</p>}
      </section>
      <section aria-label="Cotizaciones del cliente"><h3 className="mb-2 text-sm font-semibold">Cotizaciones</h3>
        {own.length ? <ul className="divide-y rounded-lg border">{own.map((quote) => <li key={quote.publicId} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
          <div className="min-w-0"><div className="font-medium">{quote.number} <span className={`ml-1 rounded-full border px-2 py-0.5 text-xs ${statusClass(quote.status)}`}>{quote.status}</span></div><div className="truncate text-xs text-slate-500">{quote.project} · {quote.issueDate}</div></div>
          <div className="flex items-center gap-2"><strong>{money(quote.total, quote.currency)}</strong>{onOpenQuote && <Button size="sm" variant="outline" onClick={() => onOpenQuote(quote)}>Abrir</Button>}</div>
        </li>)}</ul> : <p className="text-sm text-slate-500">Todavía no hay cotizaciones para este cliente.</p>}
      </section>
    </DialogContent>
  </Dialog>;
}
