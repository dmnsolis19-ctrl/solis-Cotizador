"use client";
import { useState } from "react";
import { conversionSummary } from "@/lib/conversion";
import type { CommercialQuote } from "@/lib/commercial-overview";
import { businessDate } from "@/lib/dates";

const PERIODS = [{ days: 30, label: "30 días" }, { days: 90, label: "90 días" }, { days: 365, label: "12 meses" }, { days: 0, label: "Todo" }] as const;
const fmt = (value: number, currency: string) => value.toLocaleString("es-CL", { maximumFractionDigits: currency === "CLP" ? 0 : 2 });
const since = (days: number) => days ? new Date(Date.parse(`${businessDate()}T00:00:00Z`) - days * 86400000).toISOString().slice(0, 10) : "";

// Cuántas ofertas enviadas se aprueban y por qué se pierden. Mira la última revisión de cada cotización.
export function ConversionPanel({ quotes }: { quotes: CommercialQuote[] }) {
  const [days, setDays] = useState<number>(90);
  const summary = conversionSummary(quotes, since(days));
  const maxReason = Math.max(1, ...summary.reasons.map((reason) => reason.count));
  return <section className="min-w-0 rounded-2xl border bg-white p-5 shadow-sm xl:col-span-2" aria-label="Conversión de ofertas">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h2 className="font-bold text-slate-950">Conversión de ofertas</h2><p className="text-xs text-slate-500">Última revisión de cada cotización enviada en el período, según la fecha de emisión.</p></div>
      <div className="flex gap-1" role="group" aria-label="Período">{PERIODS.map((period) => <button key={period.days} type="button" aria-pressed={days === period.days} onClick={() => setDays(period.days)} className={`rounded-full border px-3 py-1 text-xs ${days === period.days ? "border-blue-600 bg-blue-600 text-white" : "bg-white text-slate-700"}`}>{period.label}</button>)}</div>
    </div>
    {!summary.sent ? <p className="mt-4 text-sm text-slate-500">No hay ofertas enviadas en este período.</p> : <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[["Enviadas", summary.sent], ["Aprobadas", summary.approved], ["Perdidas", summary.lost], ["En espera", summary.open]].map(([label, value]) => <div key={label} className="rounded-xl border bg-slate-50 p-3"><div className="text-xs text-slate-500">{label}</div><div className="text-xl font-bold">{value}</div></div>)}
        </div>
        <p className="text-sm"><strong>{summary.rate === null ? "Sin ofertas cerradas todavía" : `${summary.rate.toLocaleString("es-CL")} % de aprobación`}</strong>{summary.rate !== null && <span className="text-slate-500"> sobre {summary.approved + summary.lost} ofertas cerradas (las que siguen en espera no cuentan).</span>}</p>
        <div className="space-y-1 text-xs">{summary.byCurrency.map((row) => <p key={row.currency}><strong>{row.currency}</strong> · aprobado {fmt(row.approved, row.currency)} · perdido {fmt(row.lost, row.currency)} · en espera {fmt(row.open, row.currency)} <span className="text-slate-500">(neto, sin IVA)</span></p>)}</div>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Por qué se pierden</h3>
        {summary.reasons.length ? <ul className="space-y-2">{summary.reasons.map((reason) => <li key={reason.code} className="text-xs"><div className="flex justify-between gap-2"><span>{reason.label}</span><strong>{reason.count}</strong></div><div className="mt-1 h-2 rounded-full bg-slate-100" aria-hidden><div className="h-2 rounded-full bg-red-400" style={{ width: `${(reason.count / maxReason) * 100}%` }} /></div></li>)}</ul> : <p className="text-xs text-slate-500">Aún no hay ofertas perdidas. Al marcar una como perdida, elija el motivo en Gestionar.</p>}
      </div>
    </div>}
  </section>;
}
