"use client";

import { useEffect, useState } from "react";
import { ClipboardCopy, Download, Loader2, Mail, MessageCircle, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { manualItemsAsGroup, materialGroupsSchema, supplierCsv, supplierMaterials, supplierText, type MaterialGroup } from "@/lib/material-groups";
import { mailtoUrl, whatsappUrl } from "@/lib/sharing";
import { cachedApi, listOperations } from "@/lib/offline-queue";
import { buildSupplierInquiryPdf } from "@/lib/pdf-documents";
import { businessDate } from "@/lib/dates";
import { OfferCompare } from "@/components/offer-compare";

export function QuoteMaterialsPanel({ quotePublicId, quoteNumber, project, company }: { quotePublicId: string; quoteNumber: string; project: string; company: Record<string, unknown> }) {
  const [groups, setGroups] = useState<MaterialGroup[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [consolidate, setConsolidate] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [currentProject, setCurrentProject] = useState(project);
  const [pending, setPending] = useState(false);
  const [prepared, setPrepared] = useState<{ file: File; url: string } | null>(null);
  const [preparing, setPreparing] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const operations = await listOperations().catch(() => []);
      const queued = operations.filter((operation) => ["quote.create", "quote.update"].includes(operation.type) && operation.payload.publicId === quotePublicId).at(-1);
      type Detail = { materialGroups?: MaterialGroup[]; manualItems?: Array<{ name: string; detail?: string; quantity: number; unit: string }>; quote?: { project: string } };
      const result: Detail = queued ? { materialGroups: queued.payload.materialGroups as MaterialGroup[], manualItems: queued.payload.items as Detail["manualItems"], quote: { project: String(queued.payload.project || project) } } : await cachedApi<Detail>(`/api/quotes?publicId=${encodeURIComponent(quotePublicId)}`);
      const manual = manualItemsAsGroup(result.manualItems || []);
      const lists = [...materialGroupsSchema.parse(result.materialGroups || []), ...(manual ? [manual] : [])];
      if (!cancelled) { setGroups(lists); setSelected(lists.map((group) => group.id)); setCurrentProject(result.quote?.project || project); setPending(Boolean(queued)); }
    })().catch((reason) => { if (!cancelled) setError(reason instanceof Error ? reason.message : "No fue posible cargar materiales."); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [quotePublicId, project]);
  const exportKey = JSON.stringify([selected, consolidate, groups]);
  const sharedPdf = prepared?.url === exportKey ? prepared.file : null;
  const selectedGroups = groups.filter((group) => selected.includes(group.id));
  const makeFile = (format: "pdf" | "csv") => {
    const contents = format === "pdf" ? new Uint8Array(buildSupplierInquiryPdf({ company, number: `SC-${quoteNumber}`, project: currentProject, issueDate: businessDate(), rows })).buffer : supplierCsv(rows);
    return new File([contents], `SC_${quoteNumber.replace(/[^a-zA-Z0-9_-]/g, "_")}_Materiales.${format}`, { type: format === "pdf" ? "application/pdf" : "text/csv;charset=utf-8" });
  };
  const download = (format: "pdf" | "csv") => {
    try { const file = makeFile(format); log(format === "csv" ? "CSV descargado" : "PDF descargado"); const url = URL.createObjectURL(file); const link = document.createElement("a"); link.href = url; link.download = file.name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 2000); }
    catch { toast.error("No fue posible preparar la descarga."); }
  };
  const rows = supplierMaterials(selectedGroups, consolidate);
  const listText = supplierText(rows);
  // A short list travels inside the message itself; a long one goes as the attached file.
  const inline = listText.length > 0 && listText.length <= 1400;
  const message = `Hola, solicitamos su cotización de los siguientes materiales para el proyecto ${currentProject} (ref. ${quoteNumber}):\n\n${inline ? listText : "Se adjunta el listado de materiales."}\n\nFavor indicar precio unitario neto, moneda, impuestos, disponibilidad, plazo, despacho y vigencia. Gracias.`;
  // Best effort: a failed history entry must never block sending the request.
  const log = (channel: string, raw = false) => {
    if (!navigator.onLine) return;
    const detail = raw ? channel.slice(0, 1900) : `${channel} · ${supplierName.trim() || "proveedor sin nombre"} · ${rows.length} ${rows.length === 1 ? "artículo" : "artículos"}`;
    void fetch("/api/quote-flow", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "supplier_request", quotePublicId, detail }) }).catch(() => undefined);
  };
  const copyList = async () => {
    try { await navigator.clipboard.writeText(message); toast.success("Lista copiada. Péguela en WhatsApp, correo o donde la necesite."); log("Lista copiada"); }
    catch { toast.error("No fue posible copiar. Descargue el PDF o el CSV."); }
  };
  const prepare = async () => {
    setPreparing(true); setPrepared(null);
    try { setPrepared({ file: makeFile("pdf"), url: exportKey }); }
    catch (reason) { toast.error(reason instanceof Error ? reason.message : "No fue posible preparar el PDF."); } finally { setPreparing(false); }
  };
  const share = async () => {
    if (!sharedPdf) return;
    if (!navigator.canShare?.({ files: [sharedPdf] })) return toast.info("Descargue el PDF y adjúntelo al mensaje desde WhatsApp o su correo.");
    try { await navigator.share({ files: [sharedPdf], title: `Solicitud ${quoteNumber}`, text: message }); log("PDF compartido"); } catch (reason) { if (!(reason instanceof DOMException && reason.name === "AbortError")) toast.error("No fue posible compartir. Descargue y adjunte el PDF."); }
  };
  return <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
    <div><strong className="text-sm">Solicitar precios a proveedores</strong><p className="mt-1 text-xs text-slate-600">Seleccione listas de esta revisión. El PDF y CSV omiten costos internos y precios de venta. También se generan sin conexión con los datos guardados en este equipo.</p>{pending && <p className="mt-1 text-xs text-amber-800">Incluye cambios locales pendientes de sincronizar. Revise la cola antes de solicitar precios.</p>}</div>
    {loading ? <p className="text-xs"><Loader2 className="mr-1 inline size-3 animate-spin" />Cargando listas…</p> : error ? <p role="alert" className="text-xs text-red-700">{error}</p> : !groups.length ? <p className="text-xs text-slate-500">Agregue listas de materiales al editar el borrador.</p> : <>
      <div className="space-y-2">{groups.map((group) => <label key={group.id} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={selected.includes(group.id)} onChange={(event) => { setPrepared(null); setSelected((current) => event.target.checked ? [...current, group.id] : current.filter((id) => id !== group.id)); }} />{group.title} · {group.materials.length} {group.materials.length === 1 ? "material" : "materiales"}</label>)}</div>
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={consolidate} onChange={(event) => { setPrepared(null); setConsolidate(event.target.checked); }} />Consolidar artículos con igual código, descripción, especificación, marca y unidad</label>
      <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={!selected.length || !rows.length} onClick={() => void copyList()}><ClipboardCopy />Copiar lista</Button>{(["pdf", "csv"] as const).map((format) => <Button key={format} type="button" size="sm" variant="outline" disabled={!selected.length} onClick={() => download(format)}><Download />{format === "csv" ? "CSV para Excel" : "PDF proveedor"}</Button>)}</div>
      <Input aria-label="Nombre del proveedor" placeholder="Nombre del proveedor (queda en el historial)" maxLength={120} value={supplierName} onChange={(event) => setSupplierName(event.target.value)} />
      <Input aria-label="Correo del proveedor" placeholder="Correo del proveedor" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
      <Input aria-label="WhatsApp del proveedor" placeholder="WhatsApp con código de país" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
      <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={!selected.length} onClick={() => { try { window.location.href = mailtoUrl(email, `Solicitud de precios · ${quoteNumber}`, message); log("Correo preparado"); } catch (reason) { toast.error((reason as Error).message); } }}><Mail />Preparar correo</Button><Button size="sm" variant="outline" disabled={!selected.length} onClick={() => { try { window.open(whatsappUrl(phone, message), "_blank", "noopener,noreferrer"); log("WhatsApp abierto"); } catch (reason) { toast.error((reason as Error).message); } }}><MessageCircle />WhatsApp</Button><Button size="sm" variant="outline" disabled={!selected.length || preparing} onClick={sharedPdf ? share : prepare}>{preparing ? <Loader2 className="animate-spin" /> : <Share2 />}{sharedPdf ? "Compartir PDF" : "Preparar PDF para compartir"}</Button></div>
      <p className="text-xs text-slate-500">El correo y WhatsApp se abren con texto preparado. Adjunte el archivo descargado antes de enviarlo. Compartir archivos depende del dispositivo; abrir un chat no confirma el envío.</p>
      <details className="rounded-lg border bg-white p-3"><summary className="cursor-pointer text-xs font-semibold">Comparar ofertas recibidas</summary><div className="mt-3"><OfferCompare quotePublicId={quotePublicId} rows={rows} suppliers={supplierName.trim() ? [supplierName.trim()] : []} onRecord={(detail) => { log(detail, true); toast.success("Comparación registrada en el historial."); }} /></div></details>
    </>}
  </div>;
}
