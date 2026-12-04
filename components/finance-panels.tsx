"use client";

import { AccountingPanel } from "@/components/accounting-panel";
import { ExecutionMetric, FieldControlled, LoadingState } from "@/components/app-bits";
import { DocumentShare } from "@/components/document-share";
import { StockScanPanel } from "@/components/stock-scan-panel";
import { SupplierComparisonPanel } from "@/components/supplier-comparison-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, money, statusClass, today } from "@/lib/app-helpers";
import { type BillingData, type BillingDocument, type DocumentSnapshot, type InventoryAllocation, type InventoryBalance, type InventoryData, type PurchaseRequest, type WorkOrder } from "@/lib/app-types";
import { businessDate } from "@/lib/dates";
import { availableStock, inventoryHealth } from "@/lib/inventory";
import { cachedApi } from "@/lib/offline-queue";
import { purchaseTotals } from "@/lib/procurement";
import { AlertTriangle, Boxes, BriefcaseBusiness, CircleDollarSign, ClipboardCheck, Download, FileCheck2, FileText, GitBranch, Loader2, LockKeyhole, PackageCheck, PackagePlus, PenLine, Plus, RotateCcw, ShieldCheck, ShoppingCart, Warehouse } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

const BILLING_CONCEPT_OPTIONS = ["Anticipo", "Avance", "Saldo final", "Servicio", "Otro"] as const;
const PAYMENT_METHOD_OPTIONS = ["Transferencia", "Tarjeta", "Efectivo", "Cheque", "Otro"] as const;

type ProfitabilityOrder = Omit<WorkOrder, "budgetedCost" | "actualCost" | "actualProfit" | "actualMarginPercent"> & {
  sale: number; budgetedCost: number; actualCost: number; actualProfit: number; actualMarginPercent: number;
  budgetedProfit: number; budgetedMarginPercent: number; budgetVariance: number; breakdown: Record<string, number>;
  blockers: string[]; readyToClose: boolean; counts: { activities: number; signoffs: number; materialRequests: number; purchases: number };
};


// Billing, profitability, documents and inventory screens.
export function BillingPanel({ online, actor }: { online: boolean; actor: string }) {
  const [data, setData] = useState<BillingData>({ documents: [], orders: [], summaryByCurrency: {}, canManage: false, canRecordPayments: false, canDocument: false, notice: "" });
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<BillingDocument | null>(null);
  const [currency, setCurrency] = useState("CLP");
  const [saving, setSaving] = useState(false);
  const [workOrderPublicId, setWorkOrderPublicId] = useState("");
  const [concept, setConcept] = useState<(typeof BILLING_CONCEPT_OPTIONS)[number]>("Anticipo");
  const [issueDate, setIssueDate] = useState(today());
  const [dueDate, setDueDate] = useState(() => { const date = new Date(); date.setDate(date.getDate() + 15); return businessDate(date); });
  const [netAmount, setNetAmount] = useState(0);
  const [taxPercent, setTaxPercent] = useState(19);
  const [notes, setNotes] = useState("");
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [paymentDate, setPaymentDate] = useState(today());
  const [paymentMethod, setPaymentMethod] = useState<(typeof PAYMENT_METHOD_OPTIONS)[number]>("Transferencia");
  const [paymentReference, setPaymentReference] = useState("");
  const [voidReason, setVoidReason] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await cachedApi<BillingData>("/api/billing");
      setData(result);
      const currencies = Object.keys(result.summaryByCurrency);
      if (currencies.length && !currencies.includes(currency)) setCurrency(currencies.includes("CLP") ? "CLP" : currencies[0]);
      setSelected((current) => current ? result.documents.find((document) => document.publicId === current.publicId) || null : null);
    } catch (error) { toast.error(error instanceof Error ? error.message : "No fue posible cargar la cobranza."); }
    finally { setLoading(false); }
  }, [currency]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  const order = data.orders.find((item) => item.publicId === workOrderPublicId);
  const summary = data.summaryByCurrency[currency] || { billed: 0, collected: 0, receivable: 0, overdue: 0 };
  const createDocument = async () => {
    setSaving(true);
    try {
      await api("/api/billing", { method: "POST", body: JSON.stringify({ action: "create", workOrderPublicId, concept, issueDate, dueDate, netAmount, taxPercent, notes }) });
      toast.success("Documento de cobro creado como borrador."); setCreateOpen(false); setWorkOrderPublicId(""); setNetAmount(0); setNotes(""); await load();
    } catch (error) { toast.error(error instanceof Error ? error.message : "No fue posible crear el documento."); }
    finally { setSaving(false); }
  };
  const action = async (payload: Record<string, unknown>, success: string) => {
    setSaving(true);
    try { await api("/api/billing", { method: "POST", body: JSON.stringify(payload) }); toast.success(success); await load(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "No fue posible completar la acción."); }
    finally { setSaving(false); }
  };
  const cards: Array<[string, number, string]> = [["Documentado", summary.billed, "text-slate-950"], ["Cobrado", summary.collected, "text-emerald-700"], ["Por cobrar", summary.receivable, "text-amber-700"], ["Vencido", summary.overdue, "text-red-700"]];
  return <section className="space-y-5">
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><h1 className="text-2xl font-bold tracking-tight text-slate-950">Cobranza y flujo de caja</h1><p className="mt-1 text-sm text-slate-500">Anticipos, avances, pagos parciales, vencimientos y saldo comercial por proyecto.</p></div><div className="flex gap-2"><select value={currency} onChange={(event) => setCurrency(event.target.value)} className="h-10 rounded-md border bg-white px-3 text-sm">{Object.keys(data.summaryByCurrency).length ? Object.keys(data.summaryByCurrency).map((value) => <option key={value}>{value}</option>) : <option>CLP</option>}</select>{data.canManage && <Button onClick={() => setCreateOpen(true)} disabled={!online}><Plus />Documento de cobro</Button>}</div></div>
    <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900"><ShieldCheck className="mr-2 inline size-4" />{data.notice || "Controle cobros y prepare solicitudes de facturación para su contador."}</div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label, value, tone]) => <Card key={label}><CardHeader className="pb-2"><CardDescription>{label} · {currency}</CardDescription><CardTitle className={`text-xl ${tone}`}>{money(value, currency)}</CardTitle></CardHeader></Card>)}</div>
    <Card><CardHeader><CardTitle>Documentos y pagos</CardTitle><CardDescription>{data.documents.filter((document) => document.status === "Vencida").length} vencidos · {data.documents.filter((document) => document.status === "Pagada").length} pagados</CardDescription></CardHeader><CardContent>{loading ? <LoadingState /> : data.documents.length ? <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Documento</TableHead><TableHead>Cliente / proyecto</TableHead><TableHead>Vence</TableHead><TableHead>Total</TableHead><TableHead>Cobrado</TableHead><TableHead>Saldo</TableHead><TableHead>Estado</TableHead></TableRow></TableHeader><TableBody>{data.documents.map((document) => <TableRow key={document.publicId} className="cursor-pointer" onClick={() => { setSelected(document); setPaymentAmount(document.balance); }}><TableCell><div className="font-semibold">{document.number}</div><div className="text-xs text-slate-500">{document.concept}</div></TableCell><TableCell><div>{document.clientName}</div><div className="text-xs text-slate-500">{document.project}</div></TableCell><TableCell>{document.dueDate}</TableCell><TableCell>{money(document.totalAmount, document.currency)}</TableCell><TableCell className="text-emerald-700">{money(document.paidAmount, document.currency)}</TableCell><TableCell className={document.balance > 0 ? "font-semibold text-amber-700" : "text-slate-500"}>{money(document.balance, document.currency)}</TableCell><TableCell><Badge variant="outline" className={document.status === "Vencida" ? "border-red-200 bg-red-50 text-red-700" : document.status === "Pagada" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "bg-white"}>{document.status}</Badge></TableCell></TableRow>)}</TableBody></Table></div> : <div className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">Aún no existen documentos de cobro.</div>}</CardContent></Card>
    <Dialog open={createOpen} onOpenChange={setCreateOpen}><DialogContent className="sm:max-w-xl"><DialogHeader><DialogTitle>Nuevo documento de cobro</DialogTitle><DialogDescription>El monto neto acumulado no puede superar la venta aprobada de la orden.</DialogDescription></DialogHeader><div className="space-y-4"><div className="space-y-2"><Label>Orden de trabajo</Label><select value={workOrderPublicId} onChange={(event) => { setWorkOrderPublicId(event.target.value); const target = data.orders.find((item) => item.publicId === event.target.value); if (target) setNetAmount(target.availableNet); }} className="h-10 w-full rounded-md border bg-white px-3 text-sm"><option value="">Seleccione…</option>{data.orders.filter((item) => item.availableNet > 0).map((item) => <option key={item.publicId} value={item.publicId}>{item.number} · {item.clientName} · disponible {money(item.availableNet, item.currency)}</option>)}</select>{order && <p className="text-xs text-slate-500">Venta neta aprobada: {money(order.approvedSale, order.currency)} · comprometido: {money(order.committedNet, order.currency)}</p>}</div><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label>Concepto</Label><select value={concept} onChange={(event) => setConcept(event.target.value as typeof concept)} className="h-10 w-full rounded-md border bg-white px-3 text-sm">{BILLING_CONCEPT_OPTIONS.map((value) => <option key={value}>{value}</option>)}</select></div><div className="space-y-2"><Label>Monto neto</Label><Input type="number" min="0" value={netAmount || ""} onChange={(event) => setNetAmount(Number(event.target.value))} /></div><div className="space-y-2"><Label>Emisión</Label><Input type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} /></div><div className="space-y-2"><Label>Vencimiento</Label><Input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></div><div className="space-y-2"><Label>IVA referencial (%)</Label><Input type="number" min="0" max="100" value={taxPercent} onChange={(event) => setTaxPercent(Number(event.target.value))} /></div><div className="rounded-lg bg-slate-50 p-3 text-sm"><div className="text-xs text-slate-500">Total con IVA</div><div className="font-bold">{money(netAmount * (1 + taxPercent / 100), order?.currency || "CLP")}</div></div></div><div className="space-y-2"><Label>Observaciones</Label><textarea value={notes} onChange={(event) => setNotes(event.target.value)} className="min-h-20 w-full rounded-md border px-3 py-2 text-sm" /></div></div><DialogFooter><Button variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button><Button onClick={createDocument} disabled={!online || !workOrderPublicId || netAmount <= 0 || saving}>{saving && <Loader2 className="animate-spin" />}Crear borrador</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">{selected && <><DialogHeader><DialogTitle>{selected.number} · {selected.status}</DialogTitle><DialogDescription>{selected.clientName} · {selected.project} · {selected.concept}</DialogDescription></DialogHeader><div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl border p-3"><div className="text-xs text-slate-500">Total</div><div className="font-bold">{money(selected.totalAmount, selected.currency)}</div></div><div className="rounded-xl border p-3"><div className="text-xs text-slate-500">Cobrado</div><div className="font-bold text-emerald-700">{money(selected.paidAmount, selected.currency)}</div></div><div className="rounded-xl border p-3"><div className="text-xs text-slate-500">Saldo</div><div className="font-bold text-amber-700">{money(selected.balance, selected.currency)}</div></div></div>
      {selected.payments.length > 0 && <div className="space-y-2"><div className="text-sm font-semibold">Pagos registrados</div>{selected.payments.map((payment) => <div key={payment.publicId} className="flex justify-between rounded-lg border p-3 text-sm"><div><div className="font-medium">{payment.paymentDate} · {payment.method}</div><div className="text-xs text-slate-500">{payment.reference} · {payment.recordedBy}</div></div><div className="font-bold text-emerald-700">{money(payment.amount, selected.currency)}</div></div>)}</div>}
      {selected.status === "Borrador" && data.canManage && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><div className="text-sm font-semibold">Borrador no emitido</div><p className="mt-1 text-xs text-amber-900">Revise monto, fechas y cliente. Después de emitir podrá registrar pagos.</p><Button className="mt-3" onClick={() => void action({ action: "issue", publicId: selected.publicId }, "Documento emitido.")} disabled={!online || saving}><FileCheck2 />Emitir documento</Button></div>}
      {!['Borrador','Anulada','Pagada'].includes(selected.status) && data.canRecordPayments && <div className="space-y-3 rounded-xl border bg-slate-50 p-4"><div className="text-sm font-semibold">Registrar pago</div><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label>Fecha</Label><Input type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} /></div><div className="space-y-2"><Label>Monto</Label><Input type="number" min="0" max={selected.balance} value={paymentAmount || ""} onChange={(event) => setPaymentAmount(Number(event.target.value))} /></div><div className="space-y-2"><Label>Método</Label><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as typeof paymentMethod)} className="h-10 w-full rounded-md border bg-white px-3 text-sm">{PAYMENT_METHOD_OPTIONS.map((value) => <option key={value}>{value}</option>)}</select></div><div className="space-y-2"><Label>Referencia</Label><Input value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} placeholder="Transferencia, comprobante…" /></div></div><Button onClick={() => void action({ action: "payment", publicId: selected.publicId, paymentDate, amount: paymentAmount, method: paymentMethod, reference: paymentReference, notes: "" }, "Pago registrado.").then(() => { setPaymentReference(""); })} disabled={!online || saving || paymentAmount <= 0 || paymentAmount > selected.balance || paymentReference.trim().length < 2}><CircleDollarSign />Registrar pago</Button></div>}
      {!["Borrador", "Anulada"].includes(selected.status) && <AccountingPanel key={selected.publicId} billingDocumentPublicId={selected.publicId} online={online} />}
      {data.canDocument && !["Borrador", "Anulada"].includes(selected.status) && <DocumentsPanel entityType="collection_document" entityPublicId={selected.publicId} actor={actor} canGenerate={online} blockedMessage="Conéctese para emitir el documento PDF." />}
      {data.canManage && selected.status !== "Anulada" && selected.paidAmount === 0 && <div className="space-y-2 border-t pt-4"><Label>Anulación controlada</Label><div className="flex gap-2"><Input value={voidReason} onChange={(event) => setVoidReason(event.target.value)} placeholder="Motivo de anulación" /><Button variant="destructive" onClick={() => void action({ action: "void", publicId: selected.publicId, reason: voidReason }, "Documento anulado.")} disabled={!online || saving || voidReason.trim().length < 5}>Anular</Button></div></div>}
      <DialogFooter><Button variant="outline" onClick={() => setSelected(null)}>Cerrar</Button></DialogFooter></>}</DialogContent></Dialog>
  </section>;
}


export function ProfitabilityPanel({ online, actor, onClosed }: { online: boolean; actor: string; onClosed: () => void }) {
  const [orders, setOrders] = useState<ProfitabilityOrder[]>([]);
  const [selected, setSelected] = useState<ProfitabilityOrder | null>(null);
  const [canClose, setCanClose] = useState(false);
  const [canDocument, setCanDocument] = useState(false);
  const [loading, setLoading] = useState(true);
  const [closing, setClosing] = useState(false);
  const [notes, setNotes] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api<{ orders: ProfitabilityOrder[]; canClose: boolean; canDocument: boolean }>("/api/profitability");
      setOrders(result.orders); setCanClose(result.canClose); setCanDocument(result.canDocument);
      setSelected((current) => current ? result.orders.find((item) => item.publicId === current.publicId) || null : null);
    } catch (error) { toast.error(error instanceof Error ? error.message : "No fue posible cargar la rentabilidad."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  const totals = orders.reduce((result, order) => ({ sale: result.sale + order.sale, cost: result.cost + order.actualCost }), { sale: 0, cost: 0 });
  const margin = totals.sale ? (totals.sale - totals.cost) / totals.sale * 100 : 0;
  const closeOrder = async () => {
    if (!selected) return;
    setClosing(true);
    try {
      await api("/api/profitability", { method: "POST", body: JSON.stringify({ workOrderPublicId: selected.publicId, closureNotes: notes, costReviewConfirmed: confirmed }) });
      toast.success("Orden cerrada. La rentabilidad real quedó congelada.");
      setNotes(""); setConfirmed(false); await load(); await onClosed();
    } catch (error) { toast.error(error instanceof Error ? error.message : "No fue posible cerrar la orden."); }
    finally { setClosing(false); }
  };
  const metricCards = [
    ["Venta aprobada", money(totals.sale, "CLP")], ["Costo real", money(totals.cost, "CLP")],
    ["Utilidad real", money(totals.sale - totals.cost, "CLP")], ["Margen real", `${margin.toFixed(1)}%`],
  ];
  return <section className="space-y-5">
    <div><h1 className="text-2xl font-bold tracking-tight text-slate-950">Rentabilidad y cierre</h1><p className="mt-1 text-sm text-slate-500">Compare presupuesto y ejecución; cierre solo cuando la operación esté completa y conforme.</p></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{metricCards.map(([label, value]) => <Card key={label}><CardHeader className="pb-2"><CardDescription>{label}</CardDescription><CardTitle className="text-xl">{value}</CardTitle></CardHeader></Card>)}</div>
    <Card><CardHeader><CardTitle>Resultados por orden</CardTitle><CardDescription>{orders.filter((order) => order.status === "Cerrada").length} cerradas · {orders.filter((order) => order.readyToClose).length} listas para cierre</CardDescription></CardHeader><CardContent>
      {loading ? <LoadingState /> : <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Orden / proyecto</TableHead><TableHead>Venta</TableHead><TableHead>Costo presup.</TableHead><TableHead>Costo real</TableHead><TableHead>Utilidad / margen</TableHead><TableHead>Control</TableHead></TableRow></TableHeader><TableBody>{orders.map((order) => <TableRow key={order.publicId}><TableCell><div className="font-semibold">{order.number}</div><div className="text-xs text-slate-500">{order.clientName} · {order.project}</div></TableCell><TableCell>{money(order.sale, order.currency)}</TableCell><TableCell>{money(order.budgetedCost, order.currency)}</TableCell><TableCell className={order.budgetVariance > 0 ? "text-red-700" : "text-emerald-700"}>{money(order.actualCost, order.currency)}</TableCell><TableCell><div className="font-semibold">{money(order.actualProfit, order.currency)}</div><div className="text-xs text-slate-500">{order.actualMarginPercent.toFixed(1)}%</div></TableCell><TableCell><Button size="sm" variant="outline" onClick={() => setSelected(order)}>{order.status === "Cerrada" ? <LockKeyhole /> : <ClipboardCheck />}{order.status === "Cerrada" ? "Informe" : order.readyToClose ? "Cerrar" : "Revisar"}</Button></TableCell></TableRow>)}</TableBody></Table></div>}
    </CardContent></Card>
    <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">{selected && <><DialogHeader><DialogTitle>{selected.status === "Cerrada" ? "Cierre congelado" : "Control de cierre"} · {selected.number}</DialogTitle><DialogDescription>{selected.clientName} · {selected.project}</DialogDescription></DialogHeader>
      <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl border p-3"><div className="text-xs text-slate-500">Venta</div><div className="font-bold">{money(selected.sale, selected.currency)}</div></div><div className="rounded-xl border p-3"><div className="text-xs text-slate-500">Costo real</div><div className="font-bold">{money(selected.actualCost, selected.currency)}</div></div><div className="rounded-xl border p-3"><div className="text-xs text-slate-500">Margen real</div><div className="font-bold">{selected.actualMarginPercent.toFixed(2)}%</div></div></div>
      {selected.status === "Cerrada" ? <div className="space-y-3"><div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><ShieldCheck className="mr-2 inline size-4" />Cerrada por {selected.closedBy} el {selected.closedAt.slice(0, 16).replace("T", " ")}.<div className="mt-2">{selected.closureNotes}</div></div>{canDocument && <DocumentsPanel entityType="closure_report" entityPublicId={selected.publicId} actor={actor} canGenerate={online} blockedMessage="Conéctese para emitir el informe final." />}</div> : <div className="space-y-4">
        <div className={selected.blockers.length ? "rounded-xl border border-amber-200 bg-amber-50 p-4" : "rounded-xl border border-emerald-200 bg-emerald-50 p-4"}><div className="mb-2 text-sm font-semibold">{selected.blockers.length ? "Requisitos pendientes" : "Orden lista para cierre"}</div>{selected.blockers.length ? <ul className="space-y-1 text-sm text-amber-900">{selected.blockers.map((blocker) => <li key={blocker}>• {blocker}</li>)}</ul> : <p className="text-sm text-emerald-900">Actividades, materiales, compras y conformidad validados.</p>}</div>
        {canClose && <><div className="space-y-2"><Label>Nota de cierre</Label><textarea value={notes} onChange={(event) => setNotes(event.target.value)} className="min-h-24 w-full rounded-md border px-3 py-2 text-sm" placeholder="Resultado final, observaciones y acuerdos…" /></div><label className="flex items-start gap-2 text-sm"><Checkbox checked={confirmed} onCheckedChange={(value) => setConfirmed(value === true)} /><span>Confirmo que revisé todos los costos reales y la rentabilidad final.</span></label></>}
      </div>}
      <DialogFooter><Button variant="outline" onClick={() => setSelected(null)}>Cerrar ventana</Button>{selected.status !== "Cerrada" && canClose && <Button onClick={closeOrder} disabled={!online || !selected.readyToClose || !confirmed || notes.trim().length < 5 || closing}>{closing && <Loader2 className="animate-spin" />}Cerrar y congelar</Button>}</DialogFooter>
    </>}</DialogContent></Dialog>
  </section>;
}


export function DocumentsPanel({
  entityType,
  entityPublicId,
  actor,
  canGenerate,
  blockedMessage,
}: {
  entityType: "quote" | "work_order" | "purchase_order" | "closure_report" | "collection_document";
  entityPublicId: string;
  actor: string;
  canGenerate: boolean;
  blockedMessage: string;
}) {
  const [documents, setDocuments] = useState<DocumentSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const label = entityType === "quote" ? "cotización comercial" : entityType === "work_order" ? "orden de trabajo" : entityType === "closure_report" ? "informe final de cierre" : entityType === "collection_document" ? "documento de cobro" : "orden de compra";
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api<{ documents: DocumentSnapshot[] }>(
        `/api/documents?entityType=${entityType}&entityPublicId=${encodeURIComponent(entityPublicId)}`,
      );
      setDocuments(result.documents);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No fue posible cargar los PDF.",
      );
    } finally {
      setLoading(false);
    }
  }, [entityType, entityPublicId]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  const generate = async () => {
    if (!canGenerate) {
      toast.error(blockedMessage);
      return;
    }
    setGenerating(true);
    try {
      await api("/api/documents", {
        method: "POST",
        body: JSON.stringify({
          entityType,
          entityPublicId,
          actor: actor.trim() || "SOLIS",
        }),
      });
      toast.success(`PDF de ${label} generado y guardado en Cloudflare R2.`);
      await load();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No fue posible generar el PDF.",
      );
    } finally {
      setGenerating(false);
    }
  };
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-blue-600 p-2 text-white">
            <FileText className="size-4" />
          </div>
          <div>
            <div className="text-sm font-semibold">Documentos PDF</div>
            <div className="text-xs text-slate-500">
              Cada emisión queda versionada con huella SHA-256.
            </div>
          </div>
        </div>
        <Button
          size="sm"
          onClick={generate}
          disabled={generating || !canGenerate}
          className="bg-slate-950 text-white hover:bg-slate-800"
        >
          {generating ? <Loader2 className="animate-spin" /> : <FileCheck2 />}{" "}
          Generar PDF
        </Button>
      </div>
      {!canGenerate && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-white/70 px-3 py-2 text-xs text-amber-800">
          {blockedMessage}
        </div>
      )}
      <div className="mt-3 space-y-2">
        {loading ? (
          <div className="flex items-center gap-2 py-2 text-xs text-slate-500">
            <Loader2 className="size-3.5 animate-spin" /> Cargando documentos…
          </div>
        ) : documents.length ? (
          documents.map((document) => (
            <div
              key={document.publicId}
              className="flex items-center justify-between gap-3 rounded-lg border bg-white px-3 py-2"
            >
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-slate-800">
                  {document.fileName}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  v{String(document.version).padStart(2, "0")} ·{" "}
                  {document.createdAt.slice(0, 16).replace("T", " ")} ·{" "}
                  {document.createdBy}
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  SHA-256 {document.sha256.slice(0, 16)}…
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
              {entityType === "quote" && <DocumentShare documentId={document.publicId} fileName={document.fileName} />}
              <Button asChild variant="outline" size="icon-sm">
                <a
                  href={`/api/documents/${document.publicId}`}
                  download={document.fileName}
                  aria-label={`Descargar ${document.fileName}`}
                >
                  <Download />
                </a>
              </Button>
              </div>
            </div>
          ))
        ) : (
          <div className="py-2 text-xs text-slate-500">
            Aún no se han emitido PDF para este registro.
          </div>
        )}
      </div>
    </div>
  );
}



export function InventoryPanel({ online, onQueued }: { online: boolean; onQueued(): void }) {
  const [data, setData] = useState<InventoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [tab, setTab] = useState("stock");
  const [warehouseCode, setWarehouseCode] = useState("");
  const [warehouseName, setWarehouseName] = useState("");
  const [warehouseLocation, setWarehouseLocation] = useState("");
  const [receiptWarehouse, setReceiptWarehouse] = useState("");
  const [receiptItem, setReceiptItem] = useState("");
  const [receiptQuantity, setReceiptQuantity] = useState("1");
  const [receiptUnitCost, setReceiptUnitCost] = useState("0");
  const [receiptMinimum, setReceiptMinimum] = useState("0");
  const [receiptReference, setReceiptReference] = useState("");
  const [allocationWarehouses, setAllocationWarehouses] = useState<Record<string, string>>({});
  const [supplierCode, setSupplierCode] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [supplierTaxId, setSupplierTaxId] = useState("");
  const [supplierContact, setSupplierContact] = useState("");
  const [supplierEmail, setSupplierEmail] = useState("");
  const [supplierPhone, setSupplierPhone] = useState("");
  const [supplierAddress, setSupplierAddress] = useState("");
  const [supplierTerms, setSupplierTerms] = useState("");
  const [supplierCurrency, setSupplierCurrency] = useState("CLP");
  const [editingPurchase, setEditingPurchase] = useState<PurchaseRequest | null>(null);
  const [purchaseSupplier, setPurchaseSupplier] = useState("");
  const [purchaseCurrency, setPurchaseCurrency] = useState("CLP");
  const [purchaseDiscount, setPurchaseDiscount] = useState("0");
  const [purchaseDispatch, setPurchaseDispatch] = useState("0");
  const [purchaseTax, setPurchaseTax] = useState("19");
  const [purchaseNotes, setPurchaseNotes] = useState("");
  const [purchaseCosts, setPurchaseCosts] = useState<Record<string, string>>({});
  const [receivingPurchase, setReceivingPurchase] = useState<PurchaseRequest | null>(null);
  const [documentingPurchase, setDocumentingPurchase] = useState<PurchaseRequest | null>(null);
  const [receiptDocument, setReceiptDocument] = useState("");
  const [receiptLines, setReceiptLines] = useState<Record<string, string>>({});
  const [adjusting, setAdjusting] = useState<InventoryBalance | null>(null);
  const [adjustQuantity, setAdjustQuantity] = useState("0");
  const [adjustMinimum, setAdjustMinimum] = useState("0");
  const [adjustReason, setAdjustReason] = useState("");
  const [returning, setReturning] = useState<InventoryAllocation | null>(null);
  const [returnQuantity, setReturnQuantity] = useState("1");
  const [returnReason, setReturnReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await cachedApi<InventoryData>("/api/inventory");
      setData(result);
      const defaultWarehouse = result.warehouses.find((warehouse) => warehouse.isDefault)?.publicId || result.warehouses[0]?.publicId || "";
      setReceiptWarehouse((current) => current || defaultWarehouse);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible cargar el inventario.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  const perform = async (payload: Record<string, unknown>, success: string) => {
    if (!online) { toast.error("Conéctese para confirmar movimientos de inventario."); return false; }
    setWorking(true);
    try {
      await api("/api/inventory", { method: "POST", body: JSON.stringify(payload) });
      await load();
      toast.success(success);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible actualizar el inventario.");
      return false;
    } finally { setWorking(false); }
  };

  const createWarehouse = async () => {
    if (!warehouseCode.trim() || !warehouseName.trim()) return toast.error("Ingrese código y nombre de la bodega.");
    const saved = await perform({ action: "create_warehouse", code: warehouseCode, name: warehouseName, location: warehouseLocation, isDefault: !data?.warehouses.length }, "Bodega creada.");
    if (saved) {
      setWarehouseCode(""); setWarehouseName(""); setWarehouseLocation("");
    }
  };

  const receiveStock = async () => {
    const quantity = Number(receiptQuantity); const unitCost = Number(receiptUnitCost || 0); const minimumQuantity = Number(receiptMinimum || 0);
    if (!receiptWarehouse || !receiptItem || !Number.isFinite(quantity) || quantity <= 0) return toast.error("Seleccione bodega, material y cantidad.");
    if (!Number.isFinite(unitCost) || unitCost < 0) return toast.error("Revise el costo unitario.");
    const saved = await perform({ action: "receive_stock", warehousePublicId: receiptWarehouse, catalogItemPublicId: receiptItem, quantity, unitCost, minimumQuantity, reference: receiptReference, reason: "Recepción de material" }, "Entrada de stock valorizada.");
    if (saved) {
      setReceiptQuantity("1"); setReceiptUnitCost("0"); setReceiptReference("");
    }
  };

  const createSupplier = async () => {
    if (!supplierCode.trim() || !supplierName.trim()) return toast.error("Ingrese código y nombre del proveedor.");
    const saved = await perform({ action: "create_supplier", code: supplierCode, name: supplierName, taxId: supplierTaxId, contactName: supplierContact, email: supplierEmail, phone: supplierPhone, address: supplierAddress, paymentTerms: supplierTerms, currency: supplierCurrency }, "Proveedor guardado.");
    if (saved) {
      setSupplierCode(""); setSupplierName(""); setSupplierTaxId(""); setSupplierContact(""); setSupplierEmail(""); setSupplierPhone(""); setSupplierAddress(""); setSupplierTerms("");
    }
  };

  const openPurchase = (purchase: PurchaseRequest) => {
    setEditingPurchase(purchase); setPurchaseSupplier(purchase.supplierPublicId || ""); setPurchaseCurrency(purchase.currency || "CLP"); setPurchaseDiscount(String(purchase.discountPercent || 0)); setPurchaseTax(String(purchase.taxPercent ?? 19)); setPurchaseNotes(purchase.notes || ""); setPurchaseDispatch(String(purchase.dispatchNet || 0));
    setPurchaseCosts(Object.fromEntries(purchase.items.map((item) => [item.publicId, String(item.unitCost || data?.catalogItems.find((catalog) => catalog.publicId === item.catalogItemPublicId)?.unitCost || 0)])));
  };

  const savePurchase = async () => {
    if (!editingPurchase || !purchaseSupplier) return toast.error("Seleccione un proveedor.");
    const items = editingPurchase.items.map((item) => ({ publicId: item.publicId, unitCost: Number(purchaseCosts[item.publicId] || 0) }));
    if (items.some((item) => !Number.isFinite(item.unitCost) || item.unitCost < 0)) return toast.error("Revise los costos unitarios.");
    const saved = await perform({ action: "prepare_purchase", purchaseRequestPublicId: editingPurchase.publicId, supplierPublicId: purchaseSupplier, currency: purchaseCurrency, dispatchNet: Number(purchaseDispatch || 0), discountPercent: Number(purchaseDiscount || 0), taxPercent: Number(purchaseTax || 0), notes: purchaseNotes, items }, "Orden de compra preparada para aprobación.");
    if (saved) setEditingPurchase(null);
  };

  const openReceipt = (purchase: PurchaseRequest) => {
    setReceivingPurchase(purchase); setReceiptDocument("");
    setReceiptLines(Object.fromEntries(purchase.items.filter((item) => item.receivedQuantity < item.quantity).map((item) => [item.publicId, String(item.quantity - item.receivedQuantity)])));
  };

  const receivePurchase = async () => {
    if (!receivingPurchase || !receiptDocument.trim()) return toast.error("Ingrese la factura o guía de recepción.");
    const receipts = receivingPurchase.items.map((item) => ({ itemPublicId: item.publicId, quantity: Number(receiptLines[item.publicId] || 0) })).filter((item) => item.quantity > 0);
    if (!receipts.length) return toast.error("Ingrese al menos una cantidad recibida.");
    const saved = await perform({ action: "receive_purchase", purchaseRequestPublicId: receivingPurchase.publicId, reference: receiptDocument, receipts }, "Recepción registrada y stock actualizado.");
    if (saved) setReceivingPurchase(null);
  };

  const saveAdjustment = async () => {
    if (!adjusting) return;
    const newQuantity = Number(adjustQuantity); const minimumQuantity = Number(adjustMinimum);
    if (!Number.isFinite(newQuantity) || newQuantity < 0 || !adjustReason.trim()) return toast.error("Revise el saldo y escriba el motivo del ajuste.");
    const saved = await perform({ action: "adjust_stock", balancePublicId: adjusting.publicId, newQuantity, minimumQuantity, reason: adjustReason }, "Saldo ajustado con trazabilidad.");
    if (saved) {
      setAdjusting(null); setAdjustReason("");
    }
  };

  const returnMaterial = async () => {
    if (!returning) return;
    const quantity = Number(returnQuantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || !returnReason.trim()) return toast.error("Revise la cantidad y el motivo de devolución.");
    const saved = await perform({ action: "return_allocation", allocationPublicId: returning.publicId, quantity, reason: returnReason }, "Devolución ingresada a la bodega.");
    if (saved) {
      setReturning(null); setReturnReason(""); setReturnQuantity("1");
    }
  };

  if (loading && !data) return <div className="flex items-center gap-2 py-12 text-sm text-slate-500"><Loader2 className="animate-spin" /> Cargando inventario y abastecimiento…</div>;
  if (!data) return null;
  const availableItems = data.balances.filter((balance) => availableStock(balance.quantity, balance.reservedQuantity) > 0).length;
  const reservedItems = data.balances.filter((balance) => balance.reservedQuantity > 0).length;
  const lowStock = data.balances.filter((balance) => inventoryHealth(balance.quantity, balance.reservedQuantity, balance.minimumQuantity) !== "Disponible").length;
  const warehouseNameById = new Map(data.warehouses.map((warehouse) => [warehouse.publicId, warehouse.name]));
  const balanceNameByKey = new Map(data.balances.map((balance) => [`${balance.warehousePublicId}:${balance.catalogItemPublicId}`, balance.itemName]));
  const movementLabels: Record<string, string> = { RECEIPT: "Entrada", ADJUSTMENT: "Ajuste", RESERVATION: "Reserva", RELEASE: "Liberación", ISSUE: "Entrega", RETURN: "Devolución" };
  const editingTotals = purchaseTotals(editingPurchase?.items.map((item) => ({ quantity: item.quantity, unitCost: Number(purchaseCosts[item.publicId] || 0) })) || [], Number(purchaseDiscount || 0), Number(purchaseTax || 0), Number(purchaseDispatch || 0));

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <ExecutionMetric label="Materiales controlados" value={String(data.balances.length)} icon={Boxes} />
        <ExecutionMetric label="Ítems disponibles" value={String(availableItems)} icon={PackageCheck} />
        <ExecutionMetric label="Ítems con reserva" value={String(reservedItems)} icon={ClipboardCheck} />
        <ExecutionMetric label="Alertas de stock" value={String(lowStock)} icon={AlertTriangle} />
      </div>
      {data.canManage && <StockScanPanel items={data.catalogItems} warehouses={data.warehouses} online={online} onReceived={load} />}
      {!online && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">El inventario se muestra en modo consulta. Reservas, entregas, devoluciones y compras requieren conexión para evitar saldos duplicados.</div>}
      {data.canManagePurchases && <SupplierComparisonPanel purchases={data.purchases} suppliers={data.suppliers} online={online} onChanged={() => void load()} onQueued={onQueued} />}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 lg:grid-cols-5">
          <TabsTrigger value="stock"><Warehouse /> Existencias</TabsTrigger>
          <TabsTrigger value="requests"><ClipboardCheck /> Solicitudes</TabsTrigger>
          <TabsTrigger value="purchases"><ShoppingCart /> Compras</TabsTrigger>
          <TabsTrigger value="suppliers"><BriefcaseBusiness /> Proveedores</TabsTrigger>
          <TabsTrigger value="movements"><GitBranch /> Movimientos</TabsTrigger>
        </TabsList>
        <TabsContent value="stock" className="mt-4 space-y-4">
          {data.canManage && <div className="grid gap-4 xl:grid-cols-2">
            <Card><CardHeader><CardTitle className="text-base">Nueva bodega</CardTitle><CardDescription>Ubicación física independiente para controlar existencias.</CardDescription></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2"><FieldControlled label="Código" value={warehouseCode} onChange={setWarehouseCode} placeholder="BOD-CEN" /><FieldControlled label="Nombre" value={warehouseName} onChange={setWarehouseName} placeholder="Bodega central" /><div className="sm:col-span-2"><FieldControlled label="Ubicación" value={warehouseLocation} onChange={setWarehouseLocation} placeholder="Dirección o sector" /></div><div className="sm:col-span-2 flex justify-end"><Button onClick={() => void createWarehouse()} disabled={working || !online}><Warehouse /> Crear bodega</Button></div></CardContent></Card>
            <Card><CardHeader><CardTitle className="text-base">Entrada de material</CardTitle><CardDescription>Registra inventario inicial o reposiciones con su costo real.</CardDescription></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label>Bodega</Label><select value={receiptWarehouse} onChange={(event) => setReceiptWarehouse(event.target.value)} className="h-10 w-full rounded-md border bg-white px-3 text-sm"><option value="">Seleccione</option>{data.warehouses.filter((warehouse) => warehouse.active).map((warehouse) => <option key={warehouse.publicId} value={warehouse.publicId}>{warehouse.code} · {warehouse.name}</option>)}</select></div><div className="space-y-2"><Label>Material de la biblioteca</Label><select value={receiptItem} onChange={(event) => { setReceiptItem(event.target.value); const item = data.catalogItems.find((candidate) => candidate.publicId === event.target.value); if (item) setReceiptUnitCost(String(item.unitCost)); }} className="h-10 w-full rounded-md border bg-white px-3 text-sm"><option value="">Seleccione</option>{data.catalogItems.map((item) => <option key={item.publicId} value={item.publicId}>{item.code} · {item.name}</option>)}</select></div><FieldControlled label="Cantidad" value={receiptQuantity} onChange={setReceiptQuantity} type="number" /><FieldControlled label="Costo unitario" value={receiptUnitCost} onChange={setReceiptUnitCost} type="number" /><FieldControlled label="Stock mínimo" value={receiptMinimum} onChange={setReceiptMinimum} type="number" /><FieldControlled label="Referencia" value={receiptReference} onChange={setReceiptReference} placeholder="Factura, guía o inventario inicial" /><div className="sm:col-span-2 flex justify-end"><Button onClick={() => void receiveStock()} disabled={working || !online}><PackagePlus /> Registrar entrada</Button></div></CardContent></Card>
          </div>}
          <div className="overflow-x-auto rounded-xl border bg-white"><Table className="mobile-card-table"><TableHeader><TableRow><TableHead>Material</TableHead><TableHead>Bodega</TableHead><TableHead className="text-right">Físico</TableHead><TableHead className="text-right">Reservado</TableHead><TableHead className="text-right">Disponible</TableHead><TableHead className="text-right">Costo prom.</TableHead><TableHead className="text-right">Valor</TableHead><TableHead>Estado</TableHead>{data.canManage && <TableHead />}</TableRow></TableHeader><TableBody>{data.balances.length ? data.balances.map((balance) => { const health = inventoryHealth(balance.quantity, balance.reservedQuantity, balance.minimumQuantity); return <TableRow key={balance.publicId}><TableCell data-label="Descripción"><div className="font-medium">{balance.itemCode || "SIN-CÓDIGO"} · {balance.itemName}</div><div className="text-xs text-slate-500">Unidad: {balance.unit} · mínimo {balance.minimumQuantity}</div></TableCell><TableCell data-label="Bodega">{warehouseNameById.get(balance.warehousePublicId) || "Bodega"}</TableCell><TableCell className="text-right" data-label="Físico">{balance.quantity}</TableCell><TableCell className="text-right" data-label="Reservado">{balance.reservedQuantity}</TableCell><TableCell className="text-right font-semibold" data-label="Disponible">{availableStock(balance.quantity, balance.reservedQuantity)}</TableCell><TableCell className="text-right" data-label="Costo promedio CLP">{money(balance.averageUnitCost, "CLP")}</TableCell><TableCell className="text-right font-semibold" data-label="Valor CLP">{money(balance.inventoryValue, "CLP")}</TableCell><TableCell data-label="Estado"><Badge variant="outline" className={health === "Disponible" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : health === "Stock bajo" ? "border-amber-200 bg-amber-50 text-amber-700" : "border-red-200 bg-red-50 text-red-700"}>{health}</Badge></TableCell>{data.canManage && <TableCell data-label="Acciones"><Button variant="ghost" size="sm" onClick={() => { setAdjusting(balance); setAdjustQuantity(String(balance.quantity)); setAdjustMinimum(String(balance.minimumQuantity)); }}>Ajustar</Button></TableCell>}</TableRow>; }) : <TableRow><TableCell colSpan={data.canManage ? 9 : 8} className="h-28 text-center text-slate-500">Aún no hay existencias. Cree una bodega y registre la primera entrada.</TableCell></TableRow>}</TableBody></Table></div>
        </TabsContent>
        <TabsContent value="requests" className="mt-4 space-y-3">
          {data.materialRequests.length ? data.materialRequests.map((request) => {
            const warehouse = allocationWarehouses[request.publicId] || data.warehouses.find((item) => item.isDefault)?.publicId || data.warehouses[0]?.publicId || "";
            return <Card key={request.publicId}><CardContent className="pt-5"><div className="flex flex-col justify-between gap-4 xl:flex-row"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{request.order?.number || request.workOrderPublicId.slice(0, 8)} · {request.order?.project || "Orden de trabajo"}</span><Badge variant="outline" className={statusClass(request.status)}>{request.status}</Badge><Badge variant="outline">{request.urgency}</Badge></div><div className="mt-2 text-sm text-slate-700">{request.items.map((item) => `${item.quantity} ${item.unit} · ${item.description}`).join("; ")}</div><div className="mt-1 text-xs text-slate-500">Actividad: {request.activityTitle || request.activityPublicId.slice(0, 8)} · Solicitó {request.requestedBy}{request.neededDate ? ` · requerido ${request.neededDate}` : ""}</div>{request.justification && <div className="mt-2 text-xs text-slate-600">{request.justification}</div>}</div>{data.canManage && <div className="flex min-w-64 flex-col gap-2 sm:flex-row xl:justify-end">{["Pendiente", "Aprobada", "Compra requerida"].includes(request.status) && <><select value={warehouse} onChange={(event) => setAllocationWarehouses((current) => ({ ...current, [request.publicId]: event.target.value }))} className="h-9 rounded-md border bg-white px-2 text-sm">{data.warehouses.filter((item) => item.active).map((item) => <option key={item.publicId} value={item.publicId}>{item.name}</option>)}</select><Button size="sm" onClick={() => void perform({ action: "allocate_request", materialRequestPublicId: request.publicId, warehousePublicId: warehouse }, "Solicitud reservada o enviada a compra.")} disabled={working || !online || !warehouse}><PackageCheck /> Reservar</Button></>}{request.status === "Reservada" && <Button size="sm" onClick={() => void perform({ action: "issue_request", materialRequestPublicId: request.publicId }, "Material entregado al técnico.")} disabled={working || !online}><PackagePlus /> Entregar</Button>}</div>}</div>{request.allocations.length > 0 && <div className="mt-4 grid gap-2 sm:grid-cols-2">{request.allocations.map((allocation) => <div key={allocation.publicId} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3 text-xs"><div><div className="font-semibold">{balanceNameByKey.get(`${allocation.warehousePublicId}:${allocation.catalogItemPublicId}`) || request.items.find((item) => item.publicId === allocation.materialRequestItemPublicId)?.description || "Material"}</div><div className="text-slate-500">Reservado {allocation.reservedQuantity} · entregado {allocation.issuedQuantity} · devuelto {allocation.returnedQuantity}</div></div>{data.canManage && allocation.issuedQuantity > allocation.returnedQuantity && <Button variant="ghost" size="sm" onClick={() => { setReturning(allocation); setReturnQuantity(String(allocation.issuedQuantity - allocation.returnedQuantity)); }}><RotateCcw /> Devolver</Button>}</div>)}</div>}</CardContent></Card>;
          }) : <div className="rounded-xl border border-dashed bg-white p-8 text-center text-sm text-slate-500">No existen solicitudes de materiales.</div>}
        </TabsContent>
        <TabsContent value="purchases" className="mt-4 space-y-3">
          {data.purchases.length ? data.purchases.map((purchase) => (
            <Card key={purchase.publicId}>
              <CardContent className="space-y-4 pt-5">
                <div className="flex flex-col justify-between gap-4 xl:flex-row">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{purchase.number}</span><Badge variant="outline" className={purchase.status === "Recibida" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : purchase.status === "Cancelada" ? "border-red-200 bg-red-50 text-red-700" : purchase.status === "Aprobada" ? "border-blue-200 bg-blue-50 text-blue-700" : "border-amber-200 bg-amber-50 text-amber-700"}>{purchase.status}</Badge>{purchase.total > 0 && <Badge variant="outline">{money(purchase.total, purchase.currency)}</Badge>}</div>
                    <div className="mt-1 text-xs text-slate-500">{purchase.order?.number || "Orden"} · {purchase.order?.project || "Abastecimiento"}{purchase.supplier ? ` · ${purchase.supplier}` : " · proveedor pendiente"}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {data.canManagePurchases && purchase.status === "Solicitada" && <Button size="sm" variant="outline" onClick={() => openPurchase(purchase)} disabled={working || !online}><PenLine /> Preparar</Button>}
                    {data.canApprovePurchases && purchase.status === "Solicitada" && Boolean(purchase.supplierPublicId) && <Button size="sm" onClick={() => void perform({ action: "approve_purchase", purchaseRequestPublicId: purchase.publicId, approvalNotes: "Aprobación registrada en SOLIS Cotizador PWA" }, "Orden de compra aprobada.")} disabled={working || !online}><ShieldCheck /> Aprobar</Button>}
                    {data.canManagePurchases && purchase.status === "Aprobada" && <Button size="sm" onClick={() => void perform({ action: "order_purchase", purchaseRequestPublicId: purchase.publicId }, "Orden de compra marcada como enviada.")} disabled={working || !online}><ShoppingCart /> Marcar enviada</Button>}
                    {data.canManagePurchases && ["Ordenada", "Recepción parcial"].includes(purchase.status) && <Button size="sm" onClick={() => openReceipt(purchase)} disabled={working || !online}><PackageCheck /> Recibir</Button>}
                  </div>
                </div>
                <div className="overflow-x-auto rounded-lg border"><Table><TableHeader><TableRow><TableHead>Partida</TableHead><TableHead className="text-right">Ordenado</TableHead><TableHead className="text-right">Recibido</TableHead><TableHead className="text-right">Costo unit.</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader><TableBody>{purchase.items.map((item) => <TableRow key={item.publicId}><TableCell>{item.description}<div className="text-xs text-slate-500">{item.unit}</div></TableCell><TableCell className="text-right">{item.quantity}</TableCell><TableCell className="text-right">{item.receivedQuantity}</TableCell><TableCell className="text-right">{purchase.total > 0 ? money(item.unitCost, purchase.currency) : "Pendiente"}</TableCell><TableCell className="text-right font-medium">{purchase.total > 0 ? money(item.lineTotal, purchase.currency) : "-"}</TableCell></TableRow>)}</TableBody></Table></div>
                {purchase.approvedBy && <div className="text-xs text-slate-500">Aprobó {purchase.approvedBy} · {purchase.approvedAt.slice(0, 16).replace("T", " ")}</div>}
                {data.canDocumentPurchases && ["Aprobada", "Ordenada", "Recepción parcial", "Recibida"].includes(purchase.status) && <div className="flex justify-end"><Button size="sm" variant="outline" onClick={() => setDocumentingPurchase(purchase)}><FileText /> PDF y versiones</Button></div>}
              </CardContent>
            </Card>
          )) : <div className="rounded-xl border border-dashed bg-white p-8 text-center text-sm text-slate-500">No hay solicitudes de compra. Se crearán automáticamente cuando una reserva no tenga stock suficiente.</div>}
        </TabsContent>
        <TabsContent value="suppliers" className="mt-4 space-y-4">
          {data.canManagePurchases && <Card><CardHeader><CardTitle className="text-base">Nuevo proveedor</CardTitle><CardDescription>Base reutilizable para preparar órdenes de compra sin volver a escribir los datos.</CardDescription></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><FieldControlled label="Código" value={supplierCode} onChange={setSupplierCode} placeholder="PRV-001" /><FieldControlled label="Razón social" value={supplierName} onChange={setSupplierName} /><FieldControlled label="RUT" value={supplierTaxId} onChange={setSupplierTaxId} /><FieldControlled label="Contacto" value={supplierContact} onChange={setSupplierContact} /><FieldControlled label="Correo" value={supplierEmail} onChange={setSupplierEmail} type="email" /><FieldControlled label="Teléfono" value={supplierPhone} onChange={setSupplierPhone} /><FieldControlled label="Dirección" value={supplierAddress} onChange={setSupplierAddress} /><FieldControlled label="Condición de pago" value={supplierTerms} onChange={setSupplierTerms} placeholder="30 días" /><div className="space-y-2"><Label>Moneda habitual</Label><select value={supplierCurrency} onChange={(event) => setSupplierCurrency(event.target.value)} className="h-10 w-full rounded-md border bg-white px-3 text-sm">{["CLP", "USD", "EUR", "UF"].map((currency) => <option key={currency}>{currency}</option>)}</select></div><div className="sm:col-span-2 xl:col-span-3 flex justify-end"><Button onClick={() => void createSupplier()} disabled={working || !online}><BriefcaseBusiness /> Guardar proveedor</Button></div></CardContent></Card>}
          <div className="overflow-x-auto rounded-xl border bg-white"><Table><TableHeader><TableRow><TableHead>Proveedor</TableHead><TableHead>RUT</TableHead><TableHead>Contacto</TableHead><TableHead>Condición</TableHead><TableHead>Moneda</TableHead></TableRow></TableHeader><TableBody>{data.suppliers.length ? data.suppliers.map((supplier) => <TableRow key={supplier.publicId}><TableCell><div className="font-medium">{supplier.code} · {supplier.name}</div><div className="text-xs text-slate-500">{supplier.address || "Sin dirección"}</div></TableCell><TableCell>{supplier.taxId || "-"}</TableCell><TableCell><div>{supplier.contactName || "-"}</div><div className="text-xs text-slate-500">{supplier.email || supplier.phone}</div></TableCell><TableCell>{supplier.paymentTerms || "Por definir"}</TableCell><TableCell>{supplier.currency}</TableCell></TableRow>) : <TableRow><TableCell colSpan={5} className="h-28 text-center text-slate-500">Aún no hay proveedores registrados.</TableCell></TableRow>}</TableBody></Table></div>
        </TabsContent>
        <TabsContent value="movements" className="mt-4"><div className="overflow-hidden rounded-xl border bg-white"><Table><TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Movimiento</TableHead><TableHead>Material / bodega</TableHead><TableHead className="text-right">Cantidad</TableHead><TableHead>Responsable</TableHead></TableRow></TableHeader><TableBody>{data.movements.length ? data.movements.map((movement) => <TableRow key={movement.publicId}><TableCell className="text-xs">{movement.createdAt.slice(0, 16).replace("T", " ")}</TableCell><TableCell><Badge variant="outline">{movementLabels[movement.movementType] || movement.movementType}</Badge></TableCell><TableCell><div className="font-medium">{balanceNameByKey.get(`${movement.warehousePublicId}:${movement.catalogItemPublicId}`) || movement.catalogItemPublicId.slice(0, 8)}</div><div className="text-xs text-slate-500">{warehouseNameById.get(movement.warehousePublicId)} · {movement.reference || movement.reason}</div></TableCell><TableCell className="text-right">{movement.quantity}</TableCell><TableCell className="text-xs">{movement.actor}</TableCell></TableRow>) : <TableRow><TableCell colSpan={5} className="h-28 text-center text-slate-500">Sin movimientos registrados.</TableCell></TableRow>}</TableBody></Table></div></TabsContent>
      </Tabs>
      <Dialog open={Boolean(adjusting)} onOpenChange={(open) => { if (!open) setAdjusting(null); }}><DialogContent><DialogHeader><DialogTitle>Ajustar existencia</DialogTitle><DialogDescription>El ajuste queda registrado; no reemplaza ni elimina movimientos anteriores.</DialogDescription></DialogHeader><div className="grid gap-3 sm:grid-cols-2"><FieldControlled label="Saldo físico" value={adjustQuantity} onChange={setAdjustQuantity} type="number" /><FieldControlled label="Stock mínimo" value={adjustMinimum} onChange={setAdjustMinimum} type="number" /><div className="sm:col-span-2"><FieldControlled label="Motivo obligatorio" value={adjustReason} onChange={setAdjustReason} placeholder="Conteo físico, merma o corrección documentada" /></div></div><DialogFooter><Button variant="outline" onClick={() => setAdjusting(null)}>Cancelar</Button><Button onClick={() => void saveAdjustment()} disabled={working || !online}>Guardar ajuste</Button></DialogFooter></DialogContent></Dialog>
      <Dialog open={Boolean(returning)} onOpenChange={(open) => { if (!open) setReturning(null); }}><DialogContent><DialogHeader><DialogTitle>Devolver material</DialogTitle><DialogDescription>La devolución repone existencias y conserva el vínculo con la orden.</DialogDescription></DialogHeader><div className="space-y-3"><FieldControlled label="Cantidad" value={returnQuantity} onChange={setReturnQuantity} type="number" /><FieldControlled label="Motivo" value={returnReason} onChange={setReturnReason} placeholder="Sobrante sin uso, cambio de alcance…" /></div><DialogFooter><Button variant="outline" onClick={() => setReturning(null)}>Cancelar</Button><Button onClick={() => void returnMaterial()} disabled={working || !online}><RotateCcw /> Confirmar devolución</Button></DialogFooter></DialogContent></Dialog>
      <Dialog open={Boolean(editingPurchase)} onOpenChange={(open) => { if (!open) setEditingPurchase(null); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>Preparar orden de compra · {editingPurchase?.number}</DialogTitle><DialogDescription>Seleccione el proveedor e ingrese los costos cotizados. La aprobación congelará estos valores.</DialogDescription></DialogHeader>{editingPurchase && <div className="space-y-4"><div className="grid gap-3 sm:grid-cols-3"><div className="space-y-2 sm:col-span-2"><Label>Proveedor</Label><select value={purchaseSupplier} onChange={(event) => { setPurchaseSupplier(event.target.value); const supplier = data.suppliers.find((item) => item.publicId === event.target.value); if (supplier) setPurchaseCurrency(supplier.currency); }} className="h-10 w-full rounded-md border bg-white px-3 text-sm"><option value="">Seleccione</option>{data.suppliers.filter((supplier) => supplier.active).map((supplier) => <option key={supplier.publicId} value={supplier.publicId}>{supplier.code} · {supplier.name}</option>)}</select></div><div className="space-y-2"><Label>Moneda</Label><select value={purchaseCurrency} onChange={(event) => setPurchaseCurrency(event.target.value)} className="h-10 w-full rounded-md border bg-white px-3 text-sm">{["CLP", "USD", "EUR", "UF"].map((currency) => <option key={currency}>{currency}</option>)}</select></div></div><div className="overflow-x-auto rounded-lg border"><Table><TableHeader><TableRow><TableHead>Partida</TableHead><TableHead className="text-right">Cantidad</TableHead><TableHead className="text-right">Costo unitario</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader><TableBody>{editingPurchase.items.map((item) => { const unitCost = Number(purchaseCosts[item.publicId] || 0); return <TableRow key={item.publicId}><TableCell>{item.description}<div className="text-xs text-slate-500">{item.unit}</div></TableCell><TableCell className="text-right">{item.quantity}</TableCell><TableCell><Input type="number" min="0" step="0.01" value={purchaseCosts[item.publicId] || "0"} onChange={(event) => setPurchaseCosts((current) => ({ ...current, [item.publicId]: event.target.value }))} className="ml-auto w-36 text-right" /></TableCell><TableCell className="text-right font-medium">{money(item.quantity * unitCost, purchaseCurrency)}</TableCell></TableRow>; })}</TableBody></Table></div><div className="grid gap-3 sm:grid-cols-3"><FieldControlled label="Despacho neto" value={purchaseDispatch} onChange={setPurchaseDispatch} type="number" /><FieldControlled label="Descuento %" value={purchaseDiscount} onChange={setPurchaseDiscount} type="number" /><FieldControlled label="Impuesto %" value={purchaseTax} onChange={setPurchaseTax} type="number" /><div className="rounded-xl bg-slate-950 p-3 text-white"><div className="text-xs text-slate-400">Total orden</div><div className="text-xl font-bold text-amber-300">{money(editingTotals.total, purchaseCurrency)}</div></div></div><FieldControlled label="Notas al proveedor" value={purchaseNotes} onChange={setPurchaseNotes} placeholder="Plazo, despacho, referencia de oferta…" /></div>}<DialogFooter><Button variant="outline" onClick={() => setEditingPurchase(null)}>Cancelar</Button><Button onClick={() => void savePurchase()} disabled={working || !online || !purchaseSupplier}>Guardar para aprobación</Button></DialogFooter></DialogContent></Dialog>
      <Dialog open={Boolean(receivingPurchase)} onOpenChange={(open) => { if (!open) setReceivingPurchase(null); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>Recepción parcial · {receivingPurchase?.number}</DialogTitle><DialogDescription>Registre solamente lo recibido físicamente. El saldo pendiente quedará abierto.</DialogDescription></DialogHeader>{receivingPurchase && <div className="space-y-4"><FieldControlled label="Factura o guía" value={receiptDocument} onChange={setReceiptDocument} placeholder="F-12345 / GD-456" /><div className="overflow-x-auto rounded-lg border"><Table><TableHeader><TableRow><TableHead>Partida</TableHead><TableHead className="text-right">Pendiente</TableHead><TableHead className="text-right">Recibir ahora</TableHead></TableRow></TableHeader><TableBody>{receivingPurchase.items.filter((item) => item.receivedQuantity < item.quantity).map((item) => { const pending = item.quantity - item.receivedQuantity; return <TableRow key={item.publicId}><TableCell>{item.description}<div className="text-xs text-slate-500">{item.unit}</div></TableCell><TableCell className="text-right">{pending}</TableCell><TableCell><Input type="number" min="0" max={pending} step="any" value={receiptLines[item.publicId] || "0"} onChange={(event) => setReceiptLines((current) => ({ ...current, [item.publicId]: event.target.value }))} className="ml-auto w-32 text-right" /></TableCell></TableRow>; })}</TableBody></Table></div></div>}<DialogFooter><Button variant="outline" onClick={() => setReceivingPurchase(null)}>Cancelar</Button><Button onClick={() => void receivePurchase()} disabled={working || !online}><PackageCheck /> Confirmar recepción</Button></DialogFooter></DialogContent></Dialog>
      <Dialog open={Boolean(documentingPurchase)} onOpenChange={(open) => { if (!open) setDocumentingPurchase(null); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>Documentos · {documentingPurchase?.number}</DialogTitle><DialogDescription>Emisiones internas versionadas de la orden de compra.</DialogDescription></DialogHeader>{documentingPurchase && <DocumentsPanel entityType="purchase_order" entityPublicId={documentingPurchase.publicId} actor="SOLIS" canGenerate={online} blockedMessage="Conéctese para emitir la orden de compra." />}</DialogContent></Dialog>
    </div>
  );
}

