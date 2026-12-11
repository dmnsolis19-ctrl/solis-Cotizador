import { matchesCommercialSearch } from "./commercial-overview";

export type SearchKind = "quote" | "client" | "catalog" | "order";
export type SearchHit = { kind: SearchKind; id: string; title: string; subtitle: string };
type Sources = {
  quotes: Array<{ publicId: string; number: string; clientName: string; project: string; status: string; revision: number; rootPublicId: string; updatedAt: string }>;
  clients: Array<{ publicId: string; name: string; taxId: string; contactName: string; email: string }>;
  catalog: Array<{ publicId: string; code: string; name: string; category: string; description: string }>;
  orders: Array<{ publicId: string; number: string; clientName: string; project: string; status: string }>;
};
export const KIND_LABEL: Record<SearchKind, string> = { quote: "Cotización", client: "Cliente", catalog: "Biblioteca", order: "Orden de trabajo" };

// Búsqueda de una sola caja sobre lo ya cargado en el dispositivo (funciona sin conexión).
// Ignora tildes y mayúsculas; todas las palabras deben aparecer. Cada tipo aporta como máximo `perKind` resultados.
export function searchAll(query: string, sources: Sources, perKind = 5): SearchHit[] {
  if (!query.trim()) return [];
  const hits: SearchHit[] = [];
  // Solo la última revisión de cada cotización: las anteriores ensucian los resultados.
  const latest = new Map<string, Sources["quotes"][number]>();
  for (const quote of sources.quotes) {
    const key = quote.rootPublicId || quote.publicId, current = latest.get(key);
    if (!current || quote.revision > current.revision || (quote.revision === current.revision && quote.updatedAt > current.updatedAt)) latest.set(key, quote);
  }
  const take = <T,>(items: T[], text: (item: T) => string, hit: (item: T) => SearchHit) => {
    let count = 0;
    for (const item of items) { if (count >= perKind) break; if (matchesCommercialSearch(text(item), query)) { hits.push(hit(item)); count++; } }
  };
  take([...latest.values()], (q) => `${q.number} ${q.clientName} ${q.project}`, (q) => ({ kind: "quote", id: q.publicId, title: `${q.number} · ${q.clientName}`, subtitle: `${q.project} · ${q.status}` }));
  take(sources.clients, (c) => `${c.name} ${c.taxId} ${c.contactName} ${c.email}`, (c) => ({ kind: "client", id: c.publicId, title: c.name, subtitle: [c.taxId, c.contactName].filter(Boolean).join(" · ") }));
  take(sources.catalog, (i) => `${i.code} ${i.name} ${i.category} ${i.description}`, (i) => ({ kind: "catalog", id: i.publicId, title: `${i.code ? `${i.code} · ` : ""}${i.name}`, subtitle: i.category }));
  take(sources.orders, (o) => `${o.number} ${o.clientName} ${o.project}`, (o) => ({ kind: "order", id: o.publicId, title: `${o.number} · ${o.clientName}`, subtitle: `${o.project} · ${o.status}` }));
  return hits;
}
