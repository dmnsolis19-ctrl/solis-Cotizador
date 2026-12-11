"use client";
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConversionPanel } from '@/components/conversion-panel';
import { buildDigest } from '@/lib/expiry-digest';
import { commercialOverview, followupDue, FOLLOWUP_AFTER_DAYS, quoteValidity, validityLabel, type CommercialQuote, type FollowupEvent } from '@/lib/commercial-overview';
import { businessDate } from '@/lib/dates';
import { isOrderDueSoon, isOrderOverdue } from '@/lib/work-orders';

type OperationOrder = { publicId: string; number: string; project: string; clientName: string; status: string; dueDate: string; plannedEnd: string; closedAt: string };
const amount = (value: number, currency: string) => value.toLocaleString('es-CL', { maximumFractionDigits: currency === 'CLP' ? 0 : 4 });
export function OperationsOverview<Q extends CommercialQuote, O extends OperationOrder>({ quotes, orders, events = [], canReadQuotes, canReadOrders, onQuote, onOrder, onQuotes, onOrders }: {
  quotes: Q[]; orders: O[]; events?: FollowupEvent[]; canReadQuotes: boolean; canReadOrders: boolean;
  onQuote?: (quote: Q) => void; onOrder?: (order: O) => void; onQuotes(): void; onOrders(): void;
}) {
  const overview = commercialOverview(canReadQuotes ? quotes : []);
  const followups = canReadQuotes ? followupDue(quotes, events) : [];
  const pendingQuotes = [...overview.expired, ...overview.expiring].sort((a, b) => quoteValidity(a).expiresOn.localeCompare(quoteValidity(b).expiresOn));
  const digest = canReadQuotes ? buildDigest(quotes, events, businessDate()) : null;
  const copyDigest = async () => { if (!digest) return; try { await navigator.clipboard.writeText(digest.text); toast.success('Resumen copiado. Péguelo en WhatsApp o correo.'); } catch { toast.error('No fue posible copiar el resumen.'); } };
  const pendingOrders = canReadOrders ? orders.filter(order => !order.closedAt && (isOrderOverdue(order.dueDate || order.plannedEnd, order.status) || isOrderDueSoon(order.dueDate || order.plannedEnd, order.status))).sort((a, b) => (a.dueDate || a.plannedEnd).localeCompare(b.dueDate || b.plannedEnd)) : [];
  return <div className="grid min-w-0 gap-5 xl:grid-cols-2">
    {canReadQuotes && <ConversionPanel quotes={quotes} />}
    {canReadQuotes && <section className="min-w-0 rounded-2xl border bg-white p-5 shadow-sm" aria-label="Importes por moneda"><div className="mb-4"><h2 className="font-bold text-slate-950">Cartera por moneda</h2><p className="mt-1 text-xs text-slate-500">Una última revisión por cotización cargada. Neto, sin sumar monedas ni revisiones históricas.</p></div>
      {overview.amounts.length ? <div className="space-y-3">{overview.amounts.map(group => <div key={group.currency} className="rounded-xl border bg-slate-50 p-4"><div className="mb-2 flex justify-between gap-2"><strong className="text-sm text-blue-700">{group.currency}</strong><span className="text-xs text-slate-500">{group.count} cotizaciones</span></div><dl className="grid gap-3 sm:grid-cols-2"><div><dt className="text-xs text-slate-500">Propuesto neto</dt><dd className="break-all text-lg font-bold">{amount(group.proposedNet, group.currency)}</dd></div><div><dt className="text-xs text-slate-500">Aprobado en esta vista</dt><dd className="break-all text-lg font-semibold text-emerald-700">{amount(group.approvedNet, group.currency)}</dd></div></dl></div>)}</div> : <p className="text-sm text-slate-500">Las cotizaciones aparecerán aquí cuando las agregue.</p>}
      <p className="mt-3 text-xs text-slate-500">Excluye anuladas, canceladas y rechazadas. Estos importes no representan facturación ni cobros. Si una aprobada tiene una revisión nueva en borrador, aquí se muestra esa última revisión.</p>
      {!!overview.invalidAmounts && <p role="status" className="mt-2 text-xs text-amber-800">Revise {overview.invalidAmounts} importes inválidos que no se incluyeron.</p>}
    </section>}
    <section className="min-w-0 rounded-2xl border bg-white p-5 shadow-sm" aria-label="Prioridades de trabajo"><h2 className="font-bold text-slate-950">Prioridades de hoy</h2><p className="mt-1 text-xs text-slate-500">Avisos sobre los datos cargados. La vigencia se calcula desde la fecha de emisión y los días guardados; no cambia el estado de la oferta.</p>
      <div className="mt-4 space-y-3">{canReadQuotes && <><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">{overview.expired.length} ofertas vencidas · {overview.expiring.length} próximas a vencer</h3><Button size="sm" variant="ghost" onClick={onQuotes}>Ver cotizaciones</Button></div>
        {pendingQuotes.slice(0, 4).map(quote => <div key={quote.publicId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3"><div className="min-w-0"><p className="break-words text-sm font-semibold">{quote.number} · {quote.clientName}</p><p className="text-xs text-amber-900">{validityLabel(quoteValidity(quote))} · {quoteValidity(quote).expiresOn}</p></div>{onQuote && <Button size="sm" variant="outline" onClick={() => onQuote(quote)}>Gestionar</Button>}</div>)}
        {!pendingQuotes.length && <p className="text-sm text-slate-500">Sin alertas de vigencia en las ofertas con fecha definida.</p>}
        {!!followups.length && <div className="space-y-2 rounded-xl border border-blue-200 bg-blue-50 p-3" aria-label="Seguimientos sugeridos"><h3 className="text-sm font-semibold">{followups.length} {followups.length === 1 ? 'oferta sin respuesta' : 'ofertas sin respuesta'} hace {FOLLOWUP_AFTER_DAYS}+ días</h3>
          {followups.slice(0, 3).map(({ quote, daysSince }) => <div key={quote.publicId} className="flex flex-wrap items-center justify-between gap-2"><p className="min-w-0 break-words text-xs"><strong>{quote.number}</strong> · {quote.clientName}<span className="block text-slate-600">Hace {daysSince} días</span></p>{onQuote && <Button size="sm" variant="outline" onClick={() => onQuote(quote)}>Abrir</Button>}</div>)}
          <Button size="sm" variant="ghost" onClick={onQuotes}>Hacer seguimiento en Cotizaciones</Button></div>}
        {digest && !digest.isEmpty && <Button size="sm" variant="outline" onClick={() => void copyDigest()}>Copiar resumen de pendientes</Button>}
        {!!overview.queued.length && <p className="rounded-lg bg-blue-50 p-3 text-xs text-blue-800">{overview.queued.length} cotizaciones pendientes de sincronizar en este dispositivo.</p>}
      </>}
      {canReadOrders && <><div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"><h3 className="text-sm font-semibold">{pendingOrders.length} trabajos vencidos o próximos (3 días)</h3><Button size="sm" variant="ghost" onClick={onOrders}>Ver trabajos</Button></div>
        {pendingOrders.slice(0, 4).map(order => <div key={order.publicId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-slate-50 p-3"><div className="min-w-0"><p className="break-words text-sm font-semibold">{order.number} · {order.clientName}</p><p className="text-xs text-slate-600">{order.dueDate || order.plannedEnd} · {order.status}</p></div>{onOrder && <Button size="sm" variant="outline" onClick={() => onOrder(order)}>Abrir trabajo</Button>}</div>)}
        {!pendingOrders.length && <p className="text-sm text-slate-500">Sin compromisos próximos en los trabajos cargados.</p>}
      </>}
      </div>
      <p className="mt-4 text-xs text-slate-500">Alcance: hasta las últimas 100 versiones de cotización y 100 órdenes recibidas del servidor, más cambios pendientes. Revise el historial completo antes de usarlo como informe de toda la empresa.</p>
    </section>
  </div>;
}
