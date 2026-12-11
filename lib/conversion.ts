import { latestQuoteVersions, type CommercialQuote } from "./commercial-overview";
import { lossReasonLabel } from "./loss-reasons";

export type ConversionSummary = {
  sent: number; approved: number; lost: number; open: number; rate: number | null;
  byCurrency: Array<{ currency: string; approved: number; lost: number; open: number }>;
  reasons: Array<{ code: string; label: string; count: number }>;
};

const lostReason = (quote: CommercialQuote) => {
  try { const value = JSON.parse(quote.payloadJson || "{}"); return typeof value?.lost_reason === "string" ? value.lost_reason : ""; } catch { return ""; }
};
const amount = (value: string) => { const n = Number(value); return Number.isFinite(n) ? n : 0; };

// Conversión sobre la última revisión de cada cotización ya enviada. Los borradores no cuentan:
// todavía no llegaron al cliente. La tasa solo existe cuando hay ofertas cerradas (aprobadas o perdidas).
export function conversionSummary(quotes: CommercialQuote[], from = "", to = ""): ConversionSummary {
  const inRange = (q: CommercialQuote) => (!from || q.issueDate >= from) && (!to || q.issueDate <= to);
  const considered = latestQuoteVersions(quotes).filter((q) => ["Enviada", "Aprobada", "Rechazada"].includes(q.status) && inRange(q));
  const money = new Map<string, { approved: number; lost: number; open: number }>();
  const reasons = new Map<string, number>();
  let approved = 0, lost = 0, open = 0;
  for (const quote of considered) {
    const bucket = money.get(quote.currency) || { approved: 0, lost: 0, open: 0 };
    const total = amount(quote.netSubtotal);
    if (quote.status === "Aprobada") { approved++; bucket.approved += total; }
    else if (quote.status === "Rechazada") { lost++; bucket.lost += total; const code = lostReason(quote) || "none"; reasons.set(code, (reasons.get(code) || 0) + 1); }
    else { open++; bucket.open += total; }
    money.set(quote.currency, bucket);
  }
  const closed = approved + lost;
  return {
    sent: considered.length, approved, lost, open,
    rate: closed ? Math.round((approved / closed) * 1000) / 10 : null,
    byCurrency: [...money.entries()].map(([currency, v]) => ({ currency, ...v })).sort((a, b) => a.currency.localeCompare(b.currency)),
    reasons: [...reasons.entries()].map(([code, count]) => ({ code, label: lossReasonLabel(code), count })).sort((a, b) => b.count - a.count),
  };
}
