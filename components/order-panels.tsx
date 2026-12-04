"use client";

import { DocumentsPanel } from "@/components/finance-panels";
import { ExecutionMetric, FieldControlled } from "@/components/app-bits";
import { OrderMaterialsPanel } from "@/components/order-materials-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, apiForm, money, today } from "@/lib/app-helpers";
import { type AppUser, type ExecutionData, type FieldTemplate, type MaterialRequestOption, type WorkOrder } from "@/lib/app-types";
import { cachedApi, executeOrQueue, listOperations } from "@/lib/offline-queue";
import { overlayOfflineExecution } from "@/lib/offline-records";
import { EXECUTION_ENTRY_TYPES, type ExecutionActivity, type ExecutionEntry, type ExecutionEntryType, MATERIAL_URGENCIES, type MaterialRequest, type MaterialRequestStatus, executionMetrics, pendingMaterialRequests } from "@/lib/order-execution";
import { ROLE_LABELS } from "@/lib/permissions";
import { ORDER_PRIORITIES } from "@/lib/work-orders";
import { BookOpen, BriefcaseBusiness, Camera, ClipboardCheck, ImageIcon, ListChecks, Loader2, LockKeyhole, PackagePlus, PenLine, Plus, Wrench } from "lucide-react";
import Image from "next/image";
import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

const ENTRY_LABELS: Record<ExecutionEntryType, string> = {
  hours: "Horas trabajadas",
  material: "Material utilizado",
  service: "Servicio externo",
  expense: "Otro gasto",
  note: "Observación técnica",
};


// Work order execution, signature and order dialog.
export function SignaturePad({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const point = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = Math.max(280, canvas.getBoundingClientRect().width);
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(160 * ratio);
    const context = canvas.getContext("2d");
    if (!context) return;
    context.scale(ratio, ratio);
    context.fillStyle = "white";
    context.fillRect(0, 0, width, 160);
    context.strokeStyle = "#0f172a";
    context.lineWidth = 2.2;
    context.lineCap = "round";
    context.lineJoin = "round";
  }, []);
  useEffect(() => {
    if (value) return;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.restore();
  }, [value]);
  const start = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const current = point(event);
    context.beginPath();
    context.moveTo(current.x, current.y);
    drawing.current = true;
  };
  const move = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const context = event.currentTarget.getContext("2d");
    if (!context) return;
    const current = point(event);
    context.lineTo(current.x, current.y);
    context.stroke();
  };
  const finish = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    drawing.current = false;
    onChange(event.currentTarget.toDataURL("image/png"));
  };
  const clear = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.restore();
    onChange("");
  };
  return <div className="space-y-2"><div className="flex items-center justify-between"><Label>Firma en pantalla</Label><Button type="button" variant="ghost" size="sm" onClick={clear} disabled={!value}>Limpiar</Button></div><canvas ref={canvasRef} onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} className="h-40 w-full touch-none rounded-xl border bg-white" aria-label="Área para firma manuscrita" /><p className="text-xs text-slate-500">Solicite al receptor firmar con el dedo o lápiz táctil.</p></div>;
}


export function FieldExecutionPanel({
  order,
  online,
  canWrite,
  showFinancials,
  onQueued,
}: {
  order: WorkOrder;
  online: boolean;
  canWrite: boolean;
  showFinancials: boolean;
  onQueued: () => void;
}) {
  const [data, setData] = useState<ExecutionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [activityTitle, setActivityTitle] = useState("");
  const [activityRequired, setActivityRequired] = useState(true);
  const [entryType, setEntryType] = useState<ExecutionEntryType>("hours");
  const [entryDescription, setEntryDescription] = useState("");
  const [entryQuantity, setEntryQuantity] = useState("1");
  const [entryUnit, setEntryUnit] = useState("h");
  const [entryUnitCost, setEntryUnitCost] = useState("0");
  const [entryDate, setEntryDate] = useState(today());
  const [evidenceCaption, setEvidenceCaption] = useState("");
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerRole, setCustomerRole] = useState("");
  const [signoffNotes, setSignoffNotes] = useState("");
  const [signature, setSignature] = useState("");
  const [activeTab, setActiveTab] = useState("checklist");
  const [templates, setTemplates] = useState<FieldTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [templateCategory, setTemplateCategory] = useState("Mantenimiento");
  const [requestActivityId, setRequestActivityId] = useState("");
  const [requestDescription, setRequestDescription] = useState("");
  const [requestCatalogItem, setRequestCatalogItem] = useState("");
  const [requestQuantity, setRequestQuantity] = useState("1");
  const [requestUnit, setRequestUnit] = useState("un");
  const [requestUrgency, setRequestUrgency] = useState<(typeof MATERIAL_URGENCIES)[number]>("Normal");
  const [requestNeededDate, setRequestNeededDate] = useState("");
  const [requestJustification, setRequestJustification] = useState("");
  const evidenceInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [execution, materialResult, templateResult] = await Promise.all([
        cachedApi<Omit<ExecutionData, "materialRequests" | "requestOptions" | "canApproveMaterials" | "canManageTemplates">>(`/api/order-execution?workOrderPublicId=${encodeURIComponent(order.publicId)}`),
        cachedApi<{ requests: MaterialRequest[]; requestOptions: MaterialRequestOption[]; canApprove: boolean }>(`/api/material-requests?workOrderPublicId=${encodeURIComponent(order.publicId)}`),
        cachedApi<{ templates: FieldTemplate[]; canManage: boolean }>("/api/field-templates"),
      ]);
      const snapshot = { ...execution, materialRequests: materialResult.requests, requestOptions: materialResult.requestOptions, canApproveMaterials: materialResult.canApprove, canManageTemplates: templateResult.canManage };
      setData(overlayOfflineExecution(snapshot, await listOperations(), order.publicId));
      setTemplates(templateResult.templates);
      if (templateResult.templates[0]) setSelectedTemplate((current) => current || templateResult.templates[0].publicId);
    } catch (error) {
      if (online) toast.error(error instanceof Error ? error.message : "No fue posible cargar el control de terreno.");
    } finally {
      setLoading(false);
    }
  }, [online, order.publicId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const addActivity = async () => {
    if (!activityTitle.trim()) return toast.error("Escriba el nombre de la actividad.");
    setWorking(true);
    try {
      const payload = { action: "add_activity", workOrderPublicId: order.publicId, title: activityTitle, required: activityRequired, notes: "" };
      const result = await executeOrQueue("activity.create", payload);
      if (result.queued) {
        const pending: ExecutionActivity = { publicId: `pending:${crypto.randomUUID()}`, position: data?.activities.length || 0, title: activityTitle, required: activityRequired, completed: false, notes: "", completedAt: "", completedBy: "" };
        setData((current) => current ? { ...current, activities: [...current.activities, pending] } : current);
        onQueued();
        toast.warning("Actividad guardada para sincronizar.");
      } else {
        await load();
        toast.success("Actividad agregada.");
      }
      setActivityTitle("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible agregar la actividad.");
    } finally {
      setWorking(false);
    }
  };

  const updateActivity = async (activity: ExecutionActivity, completed: boolean) => {
    if (activity.publicId.startsWith("pending:")) return toast.error("Sincronice primero esta actividad para poder marcarla.");
    setData((current) => current ? { ...current, activities: current.activities.map((item) => item.publicId === activity.publicId ? { ...item, completed } : item) } : current);
    try {
      const result = await executeOrQueue("activity.update", {
        action: "update_activity",
        workOrderPublicId: order.publicId,
        activityPublicId: activity.publicId,
        completed,
        notes: activity.notes,
      });
      if (result.queued) {
        onQueued();
        toast.warning("Cambio de checklist guardado para sincronizar.");
      } else await load();
    } catch (error) {
      setData((current) => current ? { ...current, activities: current.activities.map((item) => item.publicId === activity.publicId ? activity : item) } : current);
      toast.error(error instanceof Error ? error.message : "No fue posible actualizar la actividad.");
    }
  };

  const addEntry = async () => {
    const quantity = Number(entryQuantity);
    const unitCost = Number(entryUnitCost || 0);
    if (!entryDescription.trim() || !Number.isFinite(quantity) || quantity <= 0) return toast.error("Revise la descripción y la cantidad.");
    setWorking(true);
    try {
      const payload = { action: "add_entry", workOrderPublicId: order.publicId, entryType, description: entryDescription, quantity, unit: entryUnit, unitCost, entryDate };
      const result = await executeOrQueue("entry.create", payload);
      if (result.queued) {
        const pending: ExecutionEntry = { publicId: `pending:${crypto.randomUUID()}`, entryType, description: entryDescription, quantity, unit: entryUnit, unitCost: showFinancials ? unitCost : 0, total: showFinancials ? quantity * unitCost : 0, entryDate, recordedBy: "Pendiente" };
        setData((current) => current ? { ...current, entries: [pending, ...current.entries] } : current);
        onQueued();
        toast.warning("Registro guardado para sincronizar.");
      } else {
        await load();
        toast.success("Registro agregado.");
      }
      setEntryDescription("");
      setEntryQuantity("1");
      setEntryUnitCost("0");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible agregar el registro.");
    } finally {
      setWorking(false);
    }
  };

  const createFieldTemplate = async () => {
    if (!online) return toast.error("Conéctese para guardar una plantilla compartida.");
    if (!templateName.trim() || !data?.activities.length) return toast.error("Ingrese un nombre y agregue al menos una actividad.");
    setWorking(true);
    try {
      await api("/api/field-templates", { method: "POST", body: JSON.stringify({
        action: "create", name: templateName, category: templateCategory, description: `Creada desde ${order.number}`,
        activities: data.activities.map((activity) => ({ title: activity.title, required: activity.required, notes: activity.notes })),
      }) });
      setTemplateName("");
      await load();
      toast.success("Plantilla de terreno guardada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible guardar la plantilla.");
    } finally { setWorking(false); }
  };

  const applyFieldTemplate = async () => {
    if (!online) return toast.error("Conéctese para aplicar la plantilla de forma segura.");
    if (!selectedTemplate) return toast.error("Seleccione una plantilla.");
    setWorking(true);
    try {
      const result = await api<{ added: number }>("/api/field-templates", { method: "POST", body: JSON.stringify({ action: "apply", templatePublicId: selectedTemplate, workOrderPublicId: order.publicId }) });
      await load();
      toast.success(`${result.added} actividades agregadas a la orden.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible aplicar la plantilla.");
    } finally { setWorking(false); }
  };

  const createMaterialRequest = async () => {
    const quantity = Number(requestQuantity);
    const activity = data?.activities.find((item) => item.publicId === requestActivityId);
    if (!activity || activity.publicId.startsWith("pending:")) return toast.error("Seleccione una actividad sincronizada.");
    if (!requestDescription.trim() || !Number.isFinite(quantity) || quantity <= 0) return toast.error("Revise el material y la cantidad.");
    const payload = {
      action: "create", workOrderPublicId: order.publicId, activityPublicId: activity.publicId,
      urgency: requestUrgency, neededDate: requestNeededDate, justification: requestJustification,
      items: [{ description: requestDescription, quantity, unit: requestUnit, code: data?.requestOptions.find((item) => item.publicId === requestCatalogItem)?.code || "", catalogItemPublicId: requestCatalogItem }],
    };
    setWorking(true);
    try {
      const result = await executeOrQueue("material_request.create", payload);
      if (result.queued) {
        const pending: MaterialRequest = {
          publicId: `pending:${crypto.randomUUID()}`, activityPublicId: activity.publicId, activityTitle: activity.title,
          status: "Pendiente", urgency: requestUrgency, neededDate: requestNeededDate, justification: requestJustification,
          requestedBy: "Pendiente de sincronización", reviewedBy: "", reviewedAt: "", responseNotes: "", createdAt: new Date().toISOString(),
          items: [{ publicId: `pending:${crypto.randomUUID()}`, catalogItemPublicId: requestCatalogItem, description: requestDescription, quantity, unit: requestUnit, code: data?.requestOptions.find((item) => item.publicId === requestCatalogItem)?.code || "" }],
        };
        setData((current) => current ? { ...current, materialRequests: [pending, ...current.materialRequests] } : current);
        onQueued();
        toast.warning("Solicitud guardada para sincronizar.");
      } else {
        await load();
        toast.success("Solicitud enviada al supervisor.");
      }
      setRequestCatalogItem(""); setRequestDescription(""); setRequestQuantity("1"); setRequestJustification(""); setRequestNeededDate("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible crear la solicitud.");
    } finally { setWorking(false); }
  };

  const reviewMaterialRequest = async (request: MaterialRequest, status: MaterialRequestStatus) => {
    if (!online) return toast.error("Conéctese para confirmar la decisión.");
    if (request.publicId.startsWith("pending:")) return toast.error("La solicitud aún no se ha sincronizado.");
    setWorking(true);
    try {
      await api("/api/material-requests", { method: "PATCH", body: JSON.stringify({ publicId: request.publicId, status, responseNotes: "" }) });
      await load();
      toast.success(`Solicitud marcada como ${status.toLowerCase()}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible actualizar la solicitud.");
    } finally { setWorking(false); }
  };

  const uploadEvidence = async () => {
    if (!online) return toast.error("Conéctese para subir fotografías.");
    if (!evidenceFile) return toast.error("Seleccione una fotografía.");
    setWorking(true);
    try {
      const form = new FormData();
      form.set("workOrderPublicId", order.publicId);
      form.set("caption", evidenceCaption);
      form.set("file", evidenceFile);
      await apiForm("/api/order-evidence", form);
      setEvidenceFile(null);
      setEvidenceCaption("");
      if (evidenceInput.current) evidenceInput.current.value = "";
      await load();
      toast.success("Evidencia guardada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible subir la evidencia.");
    } finally {
      setWorking(false);
    }
  };

  const saveSignoff = async () => {
    if (!online) return toast.error("Conéctese para guardar la conformidad firmada.");
    if (!customerName.trim() || !signature) return toast.error("Ingrese el nombre del receptor y su firma.");
    setWorking(true);
    try {
      await api("/api/order-signoff", { method: "POST", body: JSON.stringify({ workOrderPublicId: order.publicId, customerName, customerRole, notes: signoffNotes, signatureDataUrl: signature }) });
      setCustomerName("");
      setCustomerRole("");
      setSignoffNotes("");
      setSignature("");
      await load();
      toast.success("Conformidad registrada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible guardar la conformidad.");
    } finally {
      setWorking(false);
    }
  };

  const metrics = data ? executionMetrics(data.activities, data.entries) : null;
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
      <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-slate-950"><Wrench className="size-4 text-amber-600" /> Control de ejecución en terreno</div>
          <div className="mt-1 text-xs text-slate-500">Checklist, recursos, evidencias y recepción del trabajo.</div>
        </div>
        {!online && <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">Checklist y registros en cola offline</Badge>}
      </div>
      {loading && !data ? (
        <div className="flex items-center gap-2 py-8 text-sm text-slate-500"><Loader2 className="animate-spin" /> Cargando control de terreno…</div>
      ) : (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <ExecutionMetric label="Avance obligatorio" value={`${metrics?.progressPercent || 0}%`} icon={ListChecks} />
            <ExecutionMetric label="Horas registradas" value={String(metrics?.hours || 0)} icon={BriefcaseBusiness} />
            <ExecutionMetric label="Materiales" value={String(metrics?.materialEntries || 0)} icon={PackagePlus} />
            <ExecutionMetric label="Solicitudes pendientes" value={String(pendingMaterialRequests(data?.materialRequests || []))} icon={ClipboardCheck} />
            <ExecutionMetric label="Evidencias" value={String(data?.evidence.length || 0)} icon={Camera} />
          </div>
          <Progress value={metrics?.progressPercent || 0} className="mb-5 h-2.5" />
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-5">
              <TabsTrigger value="checklist"><ListChecks /> Checklist</TabsTrigger>
              <TabsTrigger value="resources"><PackagePlus /> Recursos</TabsTrigger>
              <TabsTrigger value="requests"><ClipboardCheck /> Solicitudes</TabsTrigger>
              <TabsTrigger value="evidence"><Camera /> Evidencias</TabsTrigger>
              <TabsTrigger value="signoff"><PenLine /> Conformidad</TabsTrigger>
            </TabsList>
            <TabsContent value="checklist" className="mt-4 space-y-3">
              <div className="grid gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-3 md:grid-cols-[1fr_auto] md:items-end">
                <div className="space-y-2">
                  <Label>Plantilla de trabajo en terreno</Label>
                  <select value={selectedTemplate} onChange={(event) => setSelectedTemplate(event.target.value)} className="h-10 w-full rounded-md border bg-white px-3 text-sm">
                    <option value="">Seleccione una plantilla</option>
                    {templates.map((template) => <option key={template.publicId} value={template.publicId}>{template.category} · {template.name} ({template.activities.length})</option>)}
                  </select>
                </div>
                <Button variant="outline" onClick={() => void applyFieldTemplate()} disabled={!canWrite || working || !selectedTemplate || !online}><BookOpen /> Agregar a la orden</Button>
                {!templates.length && <div className="text-xs text-slate-500 md:col-span-2">Todavía no existen plantillas. Un supervisor puede guardar el checklist actual como plantilla reutilizable.</div>}
              </div>
              {data?.activities.length ? data.activities.map((activity) => (
                <div key={activity.publicId} className="flex items-start gap-3 rounded-xl border bg-white p-3">
                  <Checkbox checked={activity.completed} disabled={!canWrite} onCheckedChange={(checked) => void updateActivity(activity, checked === true)} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className={`text-sm font-medium ${activity.completed ? "text-slate-400 line-through" : "text-slate-900"}`}>{activity.title}</div>
                    <div className="mt-1 text-xs text-slate-500">{activity.required ? "Obligatoria" : "Opcional"}{activity.completedAt ? ` · ${activity.completedAt.slice(0, 16).replace("T", " ")} · ${activity.completedBy}` : ""}</div>
                    {activity.notes && <div className="mt-1 text-xs text-slate-600">{activity.notes}</div>}
                  </div>
                  {canWrite && !activity.publicId.startsWith("pending:") && <Button type="button" variant="ghost" size="sm" onClick={() => { setRequestActivityId(activity.publicId); setActiveTab("requests"); }}><PackagePlus /> Solicitar</Button>}
                </div>
              )) : <div className="rounded-xl border border-dashed bg-white p-6 text-center text-sm text-slate-500">Agregue las actividades que debe comprobar el técnico.</div>}
              {canWrite && (
                <div className="grid gap-2 rounded-xl border bg-white p-3 sm:grid-cols-[1fr_auto_auto] sm:items-center">
                  <Input value={activityTitle} onChange={(event) => setActivityTitle(event.target.value)} placeholder="Nueva actividad o comprobación" />
                  <label className="flex items-center gap-2 text-xs text-slate-600"><Checkbox checked={activityRequired} onCheckedChange={(checked) => setActivityRequired(checked === true)} /> Obligatoria</label>
                  <Button size="sm" onClick={() => void addActivity()} disabled={working}><Plus /> Agregar</Button>
                </div>
              )}
              {data?.canManageTemplates && canWrite && data.activities.length > 0 && (
                <div className="grid gap-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3 md:grid-cols-[1fr_180px_auto] md:items-end">
                  <div className="space-y-2"><Label>Guardar checklist actual como plantilla</Label><Input value={templateName} onChange={(event) => setTemplateName(event.target.value)} placeholder="Ej.: Mantenimiento preventivo de tablero" /></div>
                  <div className="space-y-2"><Label>Categoría</Label><select value={templateCategory} onChange={(event) => setTemplateCategory(event.target.value)} className="h-10 w-full rounded-md border bg-white px-3 text-sm"><option>Mantenimiento</option><option>Visita técnica</option><option>Levantamiento</option><option>Diagnóstico</option><option>Instrumentación</option><option>Automatización</option><option>General</option></select></div>
                  <Button onClick={() => void createFieldTemplate()} disabled={working || !online}><BookOpen /> Guardar plantilla</Button>
                </div>
              )}
            </TabsContent>
            <TabsContent value="resources" className="mt-4 space-y-4">
              {canWrite && (
                <div className="grid gap-3 rounded-xl border bg-white p-4 md:grid-cols-3">
                  <div className="space-y-2"><Label>Tipo</Label><select value={entryType} onChange={(event) => { const value = event.target.value as ExecutionEntryType; setEntryType(value); setEntryUnit(value === "hours" ? "h" : value === "note" ? "reg" : "un"); if (value === "note") setEntryQuantity("1"); }} className="h-10 w-full rounded-md border bg-white px-3 text-sm">{EXECUTION_ENTRY_TYPES.map((value) => <option key={value} value={value}>{ENTRY_LABELS[value]}</option>)}</select></div>
                  <div className="space-y-2 md:col-span-2"><Label>Descripción</Label><Input value={entryDescription} onChange={(event) => setEntryDescription(event.target.value)} placeholder={entryType === "hours" ? "Trabajo realizado" : "Material o servicio utilizado"} /></div>
                  <div className="space-y-2"><Label>Cantidad</Label><Input type="number" min="0" step="any" value={entryQuantity} onChange={(event) => setEntryQuantity(event.target.value)} /></div>
                  <div className="space-y-2"><Label>Unidad</Label><Input value={entryUnit} onChange={(event) => setEntryUnit(event.target.value)} /></div>
                  <div className="space-y-2"><Label>Fecha</Label><Input type="date" value={entryDate} onChange={(event) => setEntryDate(event.target.value)} /></div>
                  {showFinancials && <div className="space-y-2"><Label>Costo unitario interno</Label><Input type="number" min="0" value={entryUnitCost} onChange={(event) => setEntryUnitCost(event.target.value)} /></div>}
                  <div className="flex items-end"><Button onClick={() => void addEntry()} disabled={working} className="w-full"><Plus /> Registrar</Button></div>
                </div>
              )}
              <div className="overflow-hidden rounded-xl border bg-white">
                <Table><TableHeader><TableRow><TableHead>Tipo / descripción</TableHead><TableHead>Fecha</TableHead><TableHead className="text-right">Cantidad</TableHead>{showFinancials && <TableHead className="text-right">Costo</TableHead>}</TableRow></TableHeader><TableBody>
                  {data?.entries.length ? data.entries.map((entry) => <TableRow key={entry.publicId}><TableCell><div className="font-medium">{ENTRY_LABELS[entry.entryType]}</div><div className="text-xs text-slate-500">{entry.description} · {entry.recordedBy || "SOLIS"}</div></TableCell><TableCell className="text-xs">{entry.entryDate}</TableCell><TableCell className="text-right">{entry.quantity} {entry.unit}</TableCell>{showFinancials && <TableCell className="text-right">{money(entry.total, order.currency)}</TableCell>}</TableRow>) : <TableRow><TableCell colSpan={showFinancials ? 4 : 3} className="h-24 text-center text-slate-500">Sin registros de terreno.</TableCell></TableRow>}
                </TableBody></Table>
              </div>
            </TabsContent>
            <TabsContent value="requests" className="mt-4 space-y-4">
              {canWrite && (
                <div className="grid gap-3 rounded-xl border bg-white p-4 md:grid-cols-3">
                  <div className="space-y-2 md:col-span-2"><Label>Actividad asociada</Label><select value={requestActivityId} onChange={(event) => setRequestActivityId(event.target.value)} className="h-10 w-full rounded-md border bg-white px-3 text-sm"><option value="">Seleccione la tarea que necesita el material</option>{data?.activities.filter((activity) => !activity.publicId.startsWith("pending:")).map((activity) => <option key={activity.publicId} value={activity.publicId}>{activity.title}</option>)}</select></div>
                  <div className="space-y-2"><Label>Urgencia</Label><select value={requestUrgency} onChange={(event) => setRequestUrgency(event.target.value as (typeof MATERIAL_URGENCIES)[number])} className="h-10 w-full rounded-md border bg-white px-3 text-sm">{MATERIAL_URGENCIES.map((urgency) => <option key={urgency}>{urgency}</option>)}</select></div>
                  <div className="space-y-2 md:col-span-2"><Label>Material de inventario o biblioteca</Label><select value={requestCatalogItem} onChange={(event) => { const value = event.target.value; setRequestCatalogItem(value); const option = data?.requestOptions.find((item) => item.publicId === value); if (option) { setRequestDescription(option.name); setRequestUnit(option.unit); } }} className="h-10 w-full rounded-md border bg-white px-3 text-sm"><option value="">Material no catalogado / compra especial</option>{data?.requestOptions.map((item) => <option key={item.publicId} value={item.publicId}>{item.code} · {item.name} · disponible {item.available} {item.unit}</option>)}</select></div>
                  <div className="space-y-2"><Label>Descripción o especificación</Label><Input value={requestDescription} onChange={(event) => setRequestDescription(event.target.value)} placeholder="Modelo, medida o requisito técnico" /></div>
                  <div className="space-y-2"><Label>Fecha necesaria</Label><Input type="date" value={requestNeededDate} onChange={(event) => setRequestNeededDate(event.target.value)} /></div>
                  <div className="space-y-2"><Label>Cantidad</Label><Input type="number" min="0" step="any" value={requestQuantity} onChange={(event) => setRequestQuantity(event.target.value)} /></div>
                  <div className="space-y-2"><Label>Unidad</Label><Input value={requestUnit} onChange={(event) => setRequestUnit(event.target.value)} /></div>
                  <div className="space-y-2"><Label>Justificación</Label><Input value={requestJustification} onChange={(event) => setRequestJustification(event.target.value)} placeholder="Motivo o condición detectada" /></div>
                  <div className="flex items-end md:col-span-3 md:justify-end"><Button onClick={() => void createMaterialRequest()} disabled={working}><PackagePlus /> Enviar solicitud</Button></div>
                </div>
              )}
              {!online && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">Puede crear solicitudes sin conexión. La aprobación y entrega requieren conexión para evitar decisiones duplicadas.</div>}
              <div className="space-y-3">
                {data?.materialRequests.length ? data.materialRequests.map((request) => (
                  <div key={request.publicId} className="rounded-xl border bg-white p-4">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-slate-950">{request.items.map((item) => `${item.quantity} ${item.unit} · ${item.description}`).join("; ")}</span><Badge variant="outline" className={request.status === "Aprobada" || request.status === "Entregada" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : request.status === "Rechazada" || request.status === "Cancelada" ? "border-red-200 bg-red-50 text-red-700" : "border-amber-200 bg-amber-50 text-amber-700"}>{request.status}</Badge><Badge variant="outline">{request.urgency}</Badge></div>
                        <div className="mt-1 text-xs text-slate-500">Actividad: {request.activityTitle} · Solicitó {request.requestedBy}{request.neededDate ? ` · Necesario ${request.neededDate}` : ""}</div>
                        {request.justification && <div className="mt-2 text-sm text-slate-600">{request.justification}</div>}
                        {request.reviewedBy && <div className="mt-2 text-xs text-slate-500">Revisó {request.reviewedBy} · {request.reviewedAt.slice(0, 16).replace("T", " ")}{request.responseNotes ? ` · ${request.responseNotes}` : ""}</div>}
                      </div>
                      {data.canApproveMaterials && request.status === "Pendiente" && !request.publicId.startsWith("pending:") && <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => void reviewMaterialRequest(request, "Aprobada")} disabled={working || !online}>Aprobar necesidad</Button><Button size="sm" variant="outline" onClick={() => void reviewMaterialRequest(request, "Rechazada")} disabled={working || !online}>Rechazar</Button></div>}
                    </div>
                  </div>
                )) : <div className="rounded-xl border border-dashed bg-white p-6 text-center text-sm text-slate-500">No hay solicitudes de material para esta orden.</div>}
              </div>
            </TabsContent>
            <TabsContent value="evidence" className="mt-4 space-y-4">
              {canWrite && <div className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"><div className="space-y-2"><Label>Fotografía</Label><Input ref={evidenceInput} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={(event) => setEvidenceFile(event.target.files?.[0] || null)} /></div><div className="space-y-2"><Label>Descripción</Label><Input value={evidenceCaption} onChange={(event) => setEvidenceCaption(event.target.value)} placeholder="Antes, durante o después" /></div><Button onClick={() => void uploadEvidence()} disabled={working || !online}><Camera /> Subir</Button></div>}
              {!online && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">Las fotografías requieren conexión; no cierre la app hasta poder subirlas.</div>}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{data?.evidence.length ? data.evidence.map((item) => <a key={item.publicId} href={`/api/order-evidence/${item.publicId}`} target="_blank" rel="noreferrer" className="overflow-hidden rounded-xl border bg-white transition hover:border-amber-300"><Image src={`/api/order-evidence/${item.publicId}`} alt={item.caption || item.fileName} width={480} height={256} unoptimized className="h-32 w-full object-cover" /><div className="p-3"><div className="truncate text-sm font-semibold">{item.caption || item.fileName}</div><div className="mt-1 text-[11px] text-slate-500">{item.createdAt.slice(0, 16).replace("T", " ")} · {item.createdBy}</div></div></a>) : <div className="col-span-full rounded-xl border border-dashed bg-white p-6 text-center text-sm text-slate-500"><ImageIcon className="mx-auto mb-2 size-6" />Aún no hay evidencias.</div>}</div>
            </TabsContent>
            <TabsContent value="signoff" className="mt-4 space-y-4">
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">Esta aceptación deja trazabilidad operativa. No corresponde a una firma electrónica avanzada certificada.</div>
              {canWrite && <div className="grid gap-4 rounded-xl border bg-white p-4 md:grid-cols-2"><div className="space-y-3"><FieldControlled label="Nombre de quien recibe" value={customerName} onChange={setCustomerName} /><FieldControlled label="Cargo o relación" value={customerRole} onChange={setCustomerRole} placeholder="Ej.: Supervisor del cliente" /><div className="space-y-2"><Label>Observación de recepción</Label><textarea value={signoffNotes} onChange={(event) => setSignoffNotes(event.target.value)} className="min-h-20 w-full rounded-md border px-3 py-2 text-sm" /></div></div><SignaturePad value={signature} onChange={setSignature} /><div className="md:col-span-2 flex justify-end"><Button onClick={() => void saveSignoff()} disabled={working || !online}><PenLine /> Registrar conformidad</Button></div></div>}
              <div className="space-y-2">{data?.signoffs.length ? data.signoffs.map((item) => <div key={item.publicId} className="flex items-center justify-between gap-3 rounded-xl border bg-white p-3"><div><div className="text-sm font-semibold">{item.customerName}</div><div className="text-xs text-slate-500">{item.customerRole || "Receptor"} · {item.signedAt.slice(0, 16).replace("T", " ")}</div>{item.notes && <div className="mt-1 text-xs text-slate-600">{item.notes}</div>}</div><Button asChild variant="outline" size="sm"><a href={`/api/order-signoff/${item.publicId}`} target="_blank" rel="noreferrer">Ver firma</a></Button></div>) : <div className="rounded-xl border border-dashed bg-white p-6 text-center text-sm text-slate-500">La orden aún no tiene conformidad registrada.</div>}</div>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}


export function OrderDialog({
  order,
  actor,
  canEdit,
  canAssign,
  canExecute,
  canDocument,
  showFinancials,
  assignableUsers,
  online,
  onOpenChange,
  onSaved,
  onQueued,
  onExecutionQueued,
}: {
  order: WorkOrder | null;
  actor: string;
  canEdit: boolean;
  canAssign: boolean;
  canExecute: boolean;
  canDocument: boolean;
  showFinancials: boolean;
  assignableUsers: AppUser[];
  online: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  onQueued: () => void;
  onExecutionQueued: () => void;
}) {
  const [assignedUserPublicId, setAssignedUserPublicId] = useState(order?.assignedUserPublicId || "");
  const [priority, setPriority] = useState<WorkOrder["priority"]>(order?.priority || "Normal");
  const [dueDate, setDueDate] = useState(order?.dueDate || "");
  const [status, setStatus] = useState(order?.status || "Pendiente");
  const [plannedStart, setPlannedStart] = useState(order?.plannedStart || "");
  const [plannedEnd, setPlannedEnd] = useState(order?.plannedEnd || "");
  const [notes, setNotes] = useState(order?.notes || "");
  const [saving, setSaving] = useState(false);
  if (!order) return null;
  const locked = Boolean(order.closedAt || order.status === "Cerrada");
  const editable = canEdit && !locked;
  const assignmentChanged =
    assignedUserPublicId !== (order.assignedUserPublicId || "") ||
    priority !== (order.priority || "Normal") ||
    dueDate !== (order.dueDate || "");
  const hasUnsavedChanges =
    assignmentChanged ||
    status !== order.status ||
    plannedStart !== order.plannedStart ||
    plannedEnd !== order.plannedEnd ||
    notes !== order.notes;
  const save = async () => {
    if (!editable) return;
    setSaving(true);
    try {
      const payload = {
        publicId: order.publicId,
        responsible: order.responsible,
        status,
        plannedStart,
        plannedEnd,
        notes,
      };
      if (assignmentChanged && !online) {
        throw new Error("La asignación, prioridad y fecha de compromiso requieren conexión.");
      }
      if (status === "Completada" && !online) {
        throw new Error("Conéctese para validar el checklist antes de cerrar la orden.");
      }
      const result = assignmentChanged
        ? await api<{ ok: true }>("/api/orders", {
            method: "PATCH",
            body: JSON.stringify({ ...payload, assignedUserPublicId, priority, dueDate }),
          }).then(() => ({ queued: false }))
        : await executeOrQueue("order.update", payload);
      if (result.queued) {
        toast.warning("Cambios de la orden guardados en la cola offline.");
        onQueued();
      } else {
        toast.success("Orden actualizada.");
        await onSaved();
      }
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No fue posible actualizar la orden.",
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Orden de trabajo · {order.number}</DialogTitle>
          <DialogDescription>
            {order.clientName} · {order.project}
          </DialogDescription>
        </DialogHeader>
        {locked && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><LockKeyhole className="mr-2 inline size-4" />Orden cerrada por {order.closedBy || "SOLIS"}. Su ejecución y costos están congelados.</div>}
        <div className="grid gap-4 sm:grid-cols-2">
          {canAssign ? (
            <div className="space-y-2">
              <Label>Asignar a</Label>
              <select
                value={assignedUserPublicId}
                onChange={(event) => setAssignedUserPublicId(event.target.value)}
                disabled={!editable || !online}
                className="h-10 w-full rounded-md border bg-white px-3 text-sm disabled:bg-slate-100"
              >
                <option value="">Sin asignar</option>
                {order.assignedUserPublicId && !assignableUsers.some((user) => user.publicId === order.assignedUserPublicId) && (
                  <option value={order.assignedUserPublicId}>{order.responsible || order.assignedUserEmail}</option>
                )}
                {assignableUsers.map((user) => (
                  <option key={user.publicId} value={user.publicId}>{user.name} · {ROLE_LABELS[user.role]}</option>
                ))}
              </select>
              {!online && <p className="text-xs text-amber-700">Conéctese para reasignar.</p>}
            </div>
          ) : (
            <div className="space-y-2">
              <Label>Asignado a</Label>
              <Input value={order.responsible || actor} disabled className="bg-slate-100" />
            </div>
          )}
          <div className="space-y-2">
            <Label>Estado</Label>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              disabled={!editable}
              className="h-10 w-full rounded-md border bg-white px-3 text-sm disabled:bg-slate-100"
            >
              {[
                "Pendiente",
                "Planificada",
                "En ejecución",
                "Completada",
                ...(locked ? ["Cerrada"] : []),
                "Cancelada",
              ].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Prioridad</Label>
            <select
              value={priority}
              onChange={(event) => setPriority(event.target.value as WorkOrder["priority"])}
              disabled={!canAssign || !editable || !online}
              className="h-10 w-full rounded-md border bg-white px-3 text-sm disabled:bg-slate-100"
            >
              {ORDER_PRIORITIES.map((value) => <option key={value}>{value}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Fecha de compromiso</Label>
            <Input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              disabled={!canAssign || !editable || !online}
            />
          </div>
          <div className="space-y-2">
            <Label>Inicio planificado</Label>
            <Input
              type="date"
              value={plannedStart}
              onChange={(event) => setPlannedStart(event.target.value)}
              disabled={!editable}
            />
          </div>
          <div className="space-y-2">
            <Label>Fin planificado</Label>
            <Input
              type="date"
              value={plannedEnd}
              onChange={(event) => setPlannedEnd(event.target.value)}
              disabled={!editable}
            />
          </div>
        </div>
        {showFinancials && (
          <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-blue-700">
              Venta aprobada
            </div>
            <div className="mt-1 text-xl font-bold text-blue-950">
              {money(order.approvedSale, order.currency)}
            </div>
          </div>
        )}
        <div className="space-y-2">
          <Label>Instrucciones operativas</Label>
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            disabled={!editable}
            className="min-h-24 w-full rounded-md border px-3 py-2 text-sm disabled:bg-slate-100"
          />
        </div>
        {canExecute && (
          <FieldExecutionPanel
            order={order}
            online={online}
            canWrite={editable}
            showFinancials={showFinancials}
            onQueued={onExecutionQueued}
          />
        )}
        {canDocument && <OrderMaterialsPanel publicId={order.publicId} online={online} />}
        {canDocument && (
          <DocumentsPanel
            entityType="work_order"
            entityPublicId={order.publicId}
            actor={actor}
            canGenerate={!editable || !hasUnsavedChanges}
            blockedMessage="Guarde los cambios de la orden antes de emitir el PDF."
          />
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {editable ? "Cancelar" : "Cerrar"}
          </Button>
          {editable && (
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} Guardar cambios
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

