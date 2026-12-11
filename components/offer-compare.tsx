"use client";

import { useEffect, useRef, useState } from "react";
import { ClipboardCopy, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bestOffer, cheapestByRow, rowKey, summarizeOffers, type Offer } from "@/lib/offer-compare";
import type { SupplierMaterial } from "@/lib/material-groups";
import { matchOfferFile } from "@/lib/offer-import";
import { readImportFile } from "@/lib/tabular-file";

const fmt = (n: number) => n.toLocaleString("es-CL", { maximumFractionDigits: 2 });
const blank = (): Offer => ({ id: crypto.randomUUID(), supplier: "", prices: {}, dispatch: "" });

const storageKey = (quotePublicId: string) => `solis.offers.v1.${quotePublicId}`;
function loadOffers(quotePublicId: string, first: string): Offer[] {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(quotePublicId)) || "[]");
    if (Array.isArray(saved) && saved.length) return saved.slice(0, 6).map((o) => ({ id: String(o.id || crypto.randomUUID()), supplier: String(o.supplier || "").slice(0, 80), dispatch: String(o.dispatch || ""), prices: o.prices && typeof o.prices === "object" ? Object.fromEntries(Object.entries(o.prices).map(([k, v]) => [k, String(v)])) : {} }));
  } catch { /* borrador dañado: se empieza de cero */ }
  return [{ ...blank(), supplier: first }, blank()];
}

// Los precios se guardan como borrador en este dispositivo (por cotización); al
// registrar en el historial solo viaja el resumen.
export function OfferCompare({ quotePublicId, rows, suppliers, onRecord }: { quotePublicId: string; rows: SupplierMaterial[]; suppliers: string[]; onRecord: (detail: string) => void }) {
  const [offers, setOffers] = useState<Offer[]>(() => loadOffers(quotePublicId, suppliers[0] || ""));
  useEffect(() => { try { localStorage.setItem(storageKey(quotePublicId), JSON.stringify(offers)); } catch { /* sin almacenamiento: queda en memoria */ } }, [offers, quotePublicId]);
  const fileInput = useRef<HTMLInputElement>(null);
  const fileTarget = useRef("");
  const loadFile = async (file: File | undefined) => {
    const target = fileTarget.current;
    if (!file || !target) return;
    try {
      const result = matchOfferFile(await readImportFile(file), rows);
      setOffers((list) => list.map((o) => o.id === target ? { ...o, prices: { ...o.prices, ...result.prices } } : o));
      if (!result.matched) toast.warning("No encontré ningún artículo de su lista en el archivo. Revise códigos y descripciones.");
      else toast.success(`${result.matched} de ${result.total} precios cargados${result.unmatched.length ? `. Sin precio: ${result.unmatched.slice(0, 3).join(", ")}${result.unmatched.length > 3 ? "…" : ""}` : "."} Revíselos antes de decidir.`);
    } catch (error) { toast.error(error instanceof Error ? error.message : "No fue posible leer el archivo."); }
    finally { if (fileInput.current) fileInput.current.value = ""; }
  };
  const items = rows.map((row) => ({ row, key: rowKey(row), quantity: row.quantity }));
  const summaries = summarizeOffers(items, offers);
  const best = bestOffer(summaries);
  const cheapest = cheapestByRow(items, offers);
  const patch = (id: string, fields: Partial<Offer>) => setOffers((list) => list.map((o) => o.id === id ? { ...o, ...fields } : o));
  const price = (id: string, key: string, value: string) => setOffers((list) => list.map((o) => o.id === id ? { ...o, prices: { ...o.prices, [key]: value } } : o));
  const record = () => onRecord(`Comparación de ofertas · ${summaries.map((s) => `${s.supplier}: ${s.complete ? fmt(s.total) : `incompleta (${s.priced}/${items.length})`}`).join(" · ")}${best ? ` · Mejor: ${best.supplier}` : ""}`);
  const copyOrder = async () => {
    if (!best) return;
    const offer = offers.find((o) => o.id === best.id); if (!offer) return;
    const lines = items.map(({ row, key, quantity }, i) => `${i + 1}. ${row.description}${row.specification ? ` (${row.specification})` : ""} — ${fmt(quantity)} ${row.unit} a ${fmt(Number(String(offer.prices[key]).replace(",", ".")))} c/u`);
    const text = `Hola ${best.supplier}, aceptamos su oferta. Pedido:\n\n${lines.join("\n")}\n\nTotal neto: ${fmt(best.total)}\nFavor confirmar plazo de entrega y despacho.`;
    try { await navigator.clipboard.writeText(text); toast.success("Pedido copiado. Revíselo antes de enviarlo."); } catch { toast.error("No fue posible copiar."); }
  };
  if (!rows.length) return <p className="text-xs text-slate-500">Seleccione al menos una lista para comparar ofertas.</p>;
  return <div className="space-y-3">
    <p className="text-xs text-slate-600">Anote el precio neto por unidad que cotizó cada proveedor. El total suma cantidad × precio más el despacho; el mejor total solo considera ofertas con todos los artículos.</p>
    <div className="overflow-x-auto rounded-lg border bg-white" tabIndex={0} role="region" aria-label="Comparación de ofertas">
      <table className="w-full min-w-[520px] text-left text-xs">
        <thead><tr><th className="p-2">Artículo</th><th className="p-2">Cant.</th>{offers.map((o) => <th key={o.id} className="min-w-32 p-2">
          <Input aria-label="Proveedor" list="offer-suppliers" placeholder="Proveedor" maxLength={80} value={o.supplier} onChange={(e) => patch(o.id, { supplier: e.target.value })} />
          <button type="button" className="mt-1 inline-flex items-center gap-1 font-normal text-blue-700 hover:underline" onClick={() => { fileTarget.current = o.id; fileInput.current?.click(); }}><Upload className="size-3" />Cargar archivo</button>
          {offers.length > 2 && <button type="button" className="mt-1 inline-flex items-center gap-1 text-slate-500 hover:text-red-700" onClick={() => setOffers((list) => list.filter((x) => x.id !== o.id))}><Trash2 className="size-3" />Quitar</button>}
        </th>)}</tr></thead>
        <tbody>
          {items.map(({ row, key, quantity }) => <tr key={key} className="border-t"><td className="p-2">{row.description}</td><td className="whitespace-nowrap p-2">{fmt(quantity)} {row.unit}</td>
            {offers.map((o) => <td key={o.id} className={`p-2 ${cheapest[key] === o.id && offers.length > 1 ? "bg-emerald-50" : ""}`}><Input aria-label={`Precio de ${row.description}`} type="number" inputMode="decimal" min="0" step="any" value={o.prices[key] ?? ""} onChange={(e) => price(o.id, key, e.target.value)} /></td>)}</tr>)}
          <tr className="border-t"><td className="p-2 font-medium" colSpan={2}>Despacho neto</td>{offers.map((o) => <td key={o.id} className="p-2"><Input aria-label="Despacho neto" type="number" inputMode="decimal" min="0" step="any" value={o.dispatch} onChange={(e) => patch(o.id, { dispatch: e.target.value })} /></td>)}</tr>
          <tr className="border-t bg-slate-50 font-bold"><td className="p-2" colSpan={2}>Total neto</td>{summaries.map((s) => <td key={s.id} className={`p-2 ${best?.id === s.id ? "text-emerald-700" : ""}`}>{fmt(s.total)}<div className="font-normal text-slate-500">{s.complete ? (best?.id === s.id ? "Mejor oferta" : "Completa") : `Faltan ${s.missing} precios`}</div></td>)}</tr>
        </tbody>
      </table>
    </div>
    <input ref={fileInput} type="file" accept=".csv,.xlsx" className="sr-only" aria-label="Archivo de precios del proveedor" onChange={(event) => void loadFile(event.target.files?.[0])} />
    <datalist id="offer-suppliers">{suppliers.map((name) => <option key={name} value={name} />)}</datalist>
    <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={offers.length >= 6} onClick={() => setOffers((list) => [...list, blank()])}><Plus />Agregar proveedor</Button><Button type="button" size="sm" disabled={!summaries.some((s) => s.priced)} onClick={record}>Registrar comparación en el historial</Button><Button type="button" size="sm" variant="outline" disabled={!best} onClick={() => void copyOrder()}><ClipboardCopy />Copiar pedido a la mejor oferta</Button><Button type="button" size="sm" variant="ghost" onClick={() => setOffers([blank(), blank()])}>Borrar precios</Button></div>
    <p className="text-xs text-slate-500">El menor precio no decide por usted: revise plazos, vigencia y condiciones. Los precios quedan como borrador en este dispositivo; solo el resumen va al historial.</p>
  </div>;
}
