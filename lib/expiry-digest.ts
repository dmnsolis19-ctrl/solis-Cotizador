import { isOrderDueSoon, isOrderOverdue } from "./work-orders";
import { followupDue, quoteValidity, type CommercialQuote, type FollowupEvent, latestQuoteVersions } from "./commercial-overview";

export type DigestItem = { number: string; client: string; project: string; detail: string };
export type DigestOrder = { number: string; clientName: string; project: string; status: string; dueDate: string; plannedEnd: string; closedAt: string };
export type Digest = { subject: string; text: string; isEmpty: boolean; expiring: DigestItem[]; expired: DigestItem[]; followups: DigestItem[]; orders: DigestItem[] };

const MAX_PER_SECTION = 15;
const clean = (value: string) => String(value || "").replace(/[\r\n]+/g, " ").trim().slice(0, 120);

// Resumen de pendientes comerciales: ofertas por vencer, vencidas recientemente y seguimientos.
// Solo mira la última revisión de cada cotización enviada.
export function buildDigest(quotes: CommercialQuote[], events: FollowupEvent[], referenceDate: string, companyName = "SOLIS", orders: DigestOrder[] = []): Digest {
  const latest = latestQuoteVersions(quotes);
  const expiring: DigestItem[] = [], expired: DigestItem[] = [];
  for (const quote of latest) {
    const validity = quoteValidity(quote, referenceDate);
    const base = { number: quote.number, client: clean(quote.clientName), project: clean(quote.project) };
    if (validity.state === "expiring") expiring.push({ ...base, detail: validity.daysRemaining === 0 ? "vence hoy" : `vence en ${validity.daysRemaining} día${validity.daysRemaining === 1 ? "" : "s"} (${validity.expiresOn})` });
    // Una oferta vencida hace más de 14 días ya no es noticia: no se repite para siempre.
    else if (validity.state === "expired" && validity.daysRemaining !== null && validity.daysRemaining >= -14) expired.push({ ...base, detail: `venció el ${validity.expiresOn}` });
  }
  const followups = followupDue(quotes, events, undefined, referenceDate).map(({ quote, daysSince }) => ({ number: quote.number, client: clean(quote.clientName), project: clean(quote.project), detail: `sin novedades hace ${daysSince} días` }));
  const lateOrders: DigestItem[] = [];
  for (const order of orders) {
    const due = order.dueDate || order.plannedEnd;
    if (order.closedAt || !due) continue;
    const base = { number: order.number, client: clean(order.clientName), project: clean(order.project) };
    if (isOrderOverdue(due, order.status, referenceDate)) lateOrders.push({ ...base, detail: `atrasada desde el ${due}` });
    else if (isOrderDueSoon(due, order.status, referenceDate)) lateOrders.push({ ...base, detail: `vence el ${due}` });
  }
  const section = (title: string, items: DigestItem[]) => items.length ? [`${title} (${items.length})`, ...items.slice(0, MAX_PER_SECTION).map((i) => `• ${i.number} · ${i.client}${i.project ? ` · ${i.project}` : ""} — ${i.detail}`), ...(items.length > MAX_PER_SECTION ? [`… y ${items.length - MAX_PER_SECTION} más en la aplicación.`] : []), ""] : [];
  const total = expiring.length + expired.length + followups.length + lateOrders.length;
  const text = total
    ? [`Resumen comercial al ${referenceDate} · ${clean(companyName)}`, "", ...section("Ofertas por vencer", expiring), ...section("Ofertas vencidas recientemente", expired), ...section("Seguimientos sugeridos", followups), ...section("Órdenes de trabajo atrasadas o próximas", lateOrders), "Abra la aplicación para gestionarlas."].join("\n")
    : `Resumen comercial al ${referenceDate}: sin pendientes.`;
  return { subject: `Pendientes comerciales: ${total} ${total === 1 ? "pendiente" : "pendientes"} · ${referenceDate}`, text, isEmpty: total === 0, expiring, expired, followups, orders: lateOrders };
}
