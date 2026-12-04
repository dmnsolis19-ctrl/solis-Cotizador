// Comparación liviana de ofertas recibidas para una lista de materiales.
// Precios netos por unidad; no convierte monedas ni reemplaza el comparador de compras.
export type OfferRow = { key: string; quantity: number };
export type Offer = { id: string; supplier: string; prices: Record<string, string>; dispatch: string };
export type OfferSummary = { id: string; supplier: string; total: number; priced: number; missing: number; complete: boolean };

export const rowKey = (row: { code: string; description: string; specification: string; brand: string; unit: string }) =>
  JSON.stringify([row.code, row.description, row.specification, row.brand, row.unit]);

const num = (value: string | undefined) => {
  const parsed = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

export function summarizeOffers(rows: OfferRow[], offers: Offer[]): OfferSummary[] {
  return offers.map((offer) => {
    let total = 0, priced = 0;
    for (const row of rows) { const price = num(offer.prices[row.key]); if (price > 0) { total += price * row.quantity; priced++; } }
    const complete = rows.length > 0 && priced === rows.length;
    return { id: offer.id, supplier: offer.supplier.trim() || "Proveedor sin nombre", total: Math.round((total + num(offer.dispatch)) * 100) / 100, priced, missing: rows.length - priced, complete };
  });
}

// El mejor total solo cuenta entre ofertas completas: una oferta parcial siempre parece más barata.
export const bestOffer = (summaries: OfferSummary[]) => summaries.filter((s) => s.complete).sort((a, b) => a.total - b.total)[0] || null;

export function cheapestByRow(rows: OfferRow[], offers: Offer[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const row of rows) {
    let best = Infinity, id = "";
    for (const offer of offers) { const price = num(offer.prices[row.key]); if (price > 0 && price < best) { best = price; id = offer.id; } }
    if (id) result[row.key] = id;
  }
  return result;
}
