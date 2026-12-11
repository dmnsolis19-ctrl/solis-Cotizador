"use client";

import { ActionButton, Field, FieldControlled, FlowStep, SelectField } from "@/components/app-bits";
import { ClientContactsEditor } from "@/components/client-contacts-editor";
import { DocumentsPanel } from "@/components/finance-panels";
import { OperationsOverview } from "@/components/operations-overview";
import { QuoteMaterialsPanel } from "@/components/quote-materials-panel";
import { OrdersTable, QuotesTable } from "@/components/record-tables";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, today } from "@/lib/app-helpers";
import { CatalogItem, Client, DashboardData, Quote, QuoteEvent, Section, WorkOrder } from "@/lib/app-types";
import { APP_VERSION } from "@/lib/app-version";
import { type ClientContact } from "@/lib/client-contacts";
import { commercialOverview } from "@/lib/commercial-overview";
import { LOSS_REASONS } from "@/lib/loss-reasons";
import { type StoredOperation, executeOrQueue } from "@/lib/offline-queue";
import { syncOperationLabel } from "@/lib/sync-contract";
import { isOrderDueSoon, isOrderOverdue } from "@/lib/work-orders";
import { BellRing, BookOpen, BriefcaseBusiness, ChevronRight, CircleDollarSign, ClipboardCheck, FileJson, FilePlus2, GitBranch, HardHat, ListChecks, Loader2, LockKeyhole, PenLine, RefreshCw, RotateCcw, Stamp, Users, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

// Dashboard and dialogs for clients, catalog, offline queue and quote flow.
export function Dashboard({
  data,
  onSection,
  onOpenQuote,
  onOpenOrder,
  onNewQuote,
  onImport,
  importing,
  canCreateQuote,
  canImport,
}: {
  data: DashboardData;
  onSection: (s: Section) => void;
  onOpenQuote?: (quote: Quote) => void;
  onOpenOrder?: (order: WorkOrder) => void;
  onNewQuote: () => void;
  onImport: () => void;
  importing: boolean;
  canCreateQuote: boolean;
  canImport: boolean;
}) {
  const technician = data.session.user.role === "technician";
  const overview = commercialOverview(data.quotes);
  const pending = overview.drafts.length + overview.sent.length + overview.queued.length;
  const cards = technician
    ? [
        {
          label: "Trabajos asignados",
          value: String(data.workOrders.length),
          note: "Bandeja personal",
          icon: HardHat,
          accent: "text-blue-600 bg-blue-50",
        },
        {
          label: "Vencidos",
          value: String(data.workOrders.filter((item) => isOrderOverdue(item.dueDate, item.status)).length),
          note: "Requieren atención",
          icon: BriefcaseBusiness,
          accent: "text-red-600 bg-red-50",
        },
        {
          label: "Próximos 3 días",
          value: String(data.workOrders.filter((item) => isOrderDueSoon(item.dueDate, item.status)).length),
          note: "Fechas de compromiso",
          icon: BellRing,
          accent: "text-amber-600 bg-amber-50",
        },
        {
          label: "En ejecución",
          value: String(
            data.workOrders.filter((item) => item.status === "En ejecución")
              .length,
          ),
          note: "Trabajo activo",
          icon: ClipboardCheck,
          accent: "text-violet-600 bg-violet-50",
        },
      ]
    : [
        {
          label: "Cotizaciones actuales",
          value: String(overview.latest.length),
          note: "Una última revisión por oferta cargada",
          icon: CircleDollarSign,
          accent: "text-emerald-600 bg-emerald-50",
        },
        {
          label: "Pendientes",
          value: String(pending),
          note: "Borradores, enviadas y sin sincronizar",
          icon: BriefcaseBusiness,
          accent: "text-blue-600 bg-blue-50",
        },
        {
          label: "Clientes",
          value: String(data.clients.length),
          note: "Clientes activos cargados",
          icon: Users,
          accent: "text-violet-600 bg-violet-50",
        },
        {
          label: "Biblioteca",
          value: String(data.catalogItems.length),
          note: "Ítems cargados en biblioteca",
          icon: BookOpen,
          accent: "text-amber-600 bg-amber-50",
        },
      ];
  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-slate-950 p-6 text-white shadow-sm md:p-8">
        <div className="absolute -right-16 -top-20 size-64 rounded-full border-[38px] border-blue-500/10" />
        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div>
            <Badge className="mb-3 bg-blue-100 text-blue-950">
              PWA v{APP_VERSION} · Oficina y terreno
            </Badge>
            <h1 className="max-w-2xl text-2xl font-bold tracking-tight md:text-3xl">
              {technician ? "Tus trabajos, compromisos y avances en un solo lugar." : "Cotiza, organiza y haz seguimiento a cada proyecto."}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
              {technician ? "Revisa tus asignaciones y registra la ejecución desde terreno, incluso cuando trabajas sin conexión." : "Revisa las ofertas que requieren atención, consulta la cartera por moneda y continúa con tus clientes."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canCreateQuote && (
              <Button
                onClick={onNewQuote}
                className="bg-blue-600 text-white hover:bg-blue-700"
              >
                <FilePlus2 /> Crear cotización
              </Button>
            )}
            {canImport && (
              <Button
                onClick={onImport}
                variant="outline"
                disabled={importing}
                className="border-white/20 bg-white/5 text-white hover:bg-white/10 hover:text-white"
              >
                {importing ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <FileJson />
                )}{" "}
                Migrar respaldo v1.9
              </Button>
            )}
          </div>
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.label} className="border-0 shadow-sm">
            <CardContent className="flex items-start justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {card.label}
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-950">
                  {card.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{card.note}</p>
              </div>
              <div className={`rounded-xl p-2.5 ${card.accent}`}>
                <card.icon className="size-5" />
              </div>
            </CardContent>
          </Card>
        ))}
      </section>
      <OperationsOverview quotes={data.quotes} orders={data.workOrders} events={data.quoteEvents} canReadQuotes={data.session.permissions.includes("quotes.read")} canReadOrders={data.session.permissions.includes("orders.read")} onQuote={onOpenQuote} onOrder={onOpenOrder} onQuotes={() => onSection("quotes")} onOrders={() => onSection("orders")} />
      <section className="grid gap-5">
        <Card className="border-0 shadow-sm">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">
                {technician ? "Órdenes de trabajo" : "Cotizaciones recientes"}
              </CardTitle>
              <CardDescription>
                {technician
                  ? "Planificación y estado operativo"
                  : "Últimos documentos guardados"}
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onSection(technician ? "orders" : "quotes")}
            >
              Ver todas <ChevronRight />
            </Button>
          </CardHeader>
          <CardContent>
            {technician ? (
              <OrdersTable orders={data.workOrders.slice(0, 6)} onManage={onOpenOrder} />
            ) : (
              <QuotesTable quotes={overview.latest.slice(0, 6)} compact onManage={onOpenQuote} />
            )}
          </CardContent>
        </Card>

      </section>
    </div>
  );
}


export function ClientDialog({
  open,
  onOpenChange,
  client,
  onSaved,
  onQueued,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  client?: Client | null;
  onSaved: () => void;
  onQueued: (client: Client) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [contacts, setContacts] = useState<ClientContact[]>(() => client?.contacts ?? []);
  const save = async (form: FormData) => {
    const filled = contacts.filter((contact) => contact.name.trim());
    setSaving(true);
    try {
      const payload = {
        publicId: client?.publicId ?? crypto.randomUUID(),
        ...(client?.updatedAt ? { expectedUpdatedAt: client.updatedAt } : {}),
        ...Object.fromEntries(form),
        contacts: filled,
      } as unknown as Record<string, string>;
      const operation = client ? "client.update" : "client.create";
      const result = await executeOrQueue(operation, payload);
      if (result.queued) {
        onQueued({
          publicId: payload.publicId,
          name: payload.name,
          taxId: payload.taxId || "",
          contactName: payload.contactName || "",
          email: payload.email || "",
          phone: payload.phone || "",
          address: payload.address || "",
          contacts: filled,
          updatedAt: new Date().toISOString(),
        });
        toast.warning(client ? "Cambios del cliente guardados en la cola offline." : "Cliente guardado en la cola offline.");
      } else {
        toast.success(client ? "Cliente actualizado." : "Cliente guardado.");
        onSaved();
      }
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No fue posible guardar.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{client ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
          <DialogDescription>
            {client ? "Actualice los datos maestros sin perder su historial." : "Estos datos se reutilizarán en futuras cotizaciones."}
          </DialogDescription>
        </DialogHeader>
        <form action={save} className="grid gap-4">
          <Field name="name" label="Razón social o nombre" defaultValue={client?.name} required minLength={2} maxLength={180} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="taxId" label="RUT" defaultValue={client?.taxId} maxLength={20} />
            <Field name="contactName" label="Contacto principal" defaultValue={client?.contactName} maxLength={180} />
          </div>
          <Field name="email" label="Correo" type="email" defaultValue={client?.email} maxLength={254} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="phone" label="Teléfono" defaultValue={client?.phone} maxLength={60} />
            <Field name="address" label="Dirección" defaultValue={client?.address} maxLength={500} />
          </div>
          <ClientContactsEditor contacts={contacts} onChange={setContacts} />
          <Field name="businessActivity" label="Giro para facturación" defaultValue={client?.businessActivity} maxLength={180} />
          <div className="grid gap-4 sm:grid-cols-2"><Field name="commune" label="Comuna" defaultValue={client?.commune} maxLength={120} /><Field name="city" label="Ciudad" defaultValue={client?.city} maxLength={120} /></div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} {client ? "Guardar cambios" : "Guardar cliente"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}


export function CatalogDialog({
  item,
  open,
  onOpenChange,
  onSaved,
  onQueued,
}: {
  item?: CatalogItem | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSaved: () => void;
  onQueued: (item: CatalogItem) => void;
}) {
  const [saving, setSaving] = useState(false);
  const save = async (form: FormData) => {
    setSaving(true);
    try {
      const payload = {
        publicId: item?.publicId || crypto.randomUUID(),
        ...(item?.updatedAt ? { expectedUpdatedAt: item.updatedAt } : {}),
        description: item?.description || "",
        ...Object.fromEntries(form),
      } as Record<string, string>;
      const result = await executeOrQueue("catalog.create", payload);
      if (result.queued) {
        onQueued({
          publicId: payload.publicId,
          code: payload.code,
          type: payload.type,
          category: payload.category || "General",
          name: payload.name,
          description: payload.description || "",
          unit: payload.unit,
          unitCost: payload.unitCost,
          unitPrice: payload.unitPrice,
          currency: payload.currency,
          supplier: payload.supplier || "",
        });
        toast.warning("Ítem guardado en la cola offline.");
      } else {
        toast.success(item ? "Costo y precio actualizados." : "Ítem agregado a la biblioteca.");
        onSaved();
      }
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No fue posible guardar.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{item ? "Editar material y precios" : "Nuevo ítem de biblioteca"}</DialogTitle>
          <DialogDescription>
            El costo interno nunca se mostrará al cliente.
          </DialogDescription>
        </DialogHeader>
        <form action={save} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field name="code" label="Código" defaultValue={item?.code} required />
            <SelectField
              name="type"
              label="Tipo"
              defaultValue={item?.type}
              options={["Material", "Mano de obra", "Servicio"]}
            />
            <Field name="category" label="Categoría" defaultValue={item?.category || "General"} />
          </div>
          <Field name="name" label="Descripción corta" defaultValue={item?.name} required />
          <div className="grid gap-4 sm:grid-cols-4">
            <Field name="unit" label="Unidad" defaultValue={item?.unit || "un"} required />
            <Field
              name="unitCost"
              label="Costo interno"
              type="number"
              defaultValue={item?.unitCost || "0"}
              required
            />
            <Field
              name="unitPrice"
              label="Precio venta"
              type="number"
              defaultValue={item?.unitPrice || "0"}
              required
            />
            <SelectField
              name="currency"
              label="Moneda"
              defaultValue={item?.currency}
              options={["CLP", "USD", "EUR", "UF"]}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="supplier" label="Proveedor" defaultValue={item?.supplier} />
            <Field name="reference" label="Referencia / URL" defaultValue={item?.reference} />
          </div>
          <Field name="priceDate" label="Fecha de confirmación del costo" type="date" defaultValue={today()} />
          <p className="text-xs text-slate-500">Costo y venta son netos por la unidad indicada. Las cotizaciones guardadas conservan sus valores; los nuevos materiales toman este costo.</p>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} Guardar ítem
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}


export function QueueDialog({
  open,
  operations,
  online,
  syncing,
  onOpenChange,
  onRetry,
  onDiscard,
  onSync,
}: {
  open: boolean;
  operations: StoredOperation[];
  online: boolean;
  syncing: boolean;
  onOpenChange: (open: boolean) => void;
  onRetry: (id: string) => void;
  onDiscard: (id: string) => void;
  onSync: () => void;
}) {
  const [discarding, setDiscarding] = useState<StoredOperation | null>(null);
  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ListChecks className="size-5 text-amber-600" /> Cola de trabajo offline
            </DialogTitle>
            <DialogDescription>
              Cambios guardados en este dispositivo para el usuario actual. Los elementos con error pueden reintentarse o descartarse.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {operations.length ? operations.map((operation) => (
              <div key={operation.id} className="rounded-xl border bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {syncOperationLabel(operation.type)}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {new Date(operation.createdAt).toLocaleString("es-CL")} · {operation.attempts} intento{operation.attempts === 1 ? "" : "s"}
                    </div>
                    {operation.lastError && (
                      <div className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                        {operation.lastError}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!online || syncing}
                      onClick={() => onRetry(operation.id)}
                    >
                      <RotateCcw /> Reintentar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => setDiscarding(operation)}
                    >
                      Descartar
                    </Button>
                  </div>
                </div>
              </div>
            )) : (
              <div className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">
                No hay cambios pendientes para este usuario.
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cerrar</Button>
            <Button disabled={!online || syncing || !operations.length} onClick={onSync}>
              <RefreshCw className={syncing ? "animate-spin" : ""} /> Sincronizar todo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={Boolean(discarding)} onOpenChange={(next) => { if (!next) setDiscarding(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Descartar este cambio pendiente?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará del dispositivo y no se enviará al servidor. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (discarding) onDiscard(discarding.id);
                setDiscarding(null);
              }}
            >
              Descartar cambio
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}



export function QuoteFlowDialog({
  quote,
  company,
  events,
  actor,
  canFlow,
  canApprove,
  canDocument,
  onEdit,
  onOpenChange,
  onSaved,
}: {
  quote: Quote | null;
  company: Record<string, unknown>;
  events: QuoteEvent[];
  actor: string;
  canFlow: boolean;
  canApprove: boolean;
  canDocument: boolean;
  onEdit: (quote: Quote) => void;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [detail, setDetail] = useState("");
  const [responsible, setResponsible] = useState("");
  const [lossReason, setLossReason] = useState("");
  const [working, setWorking] = useState<string | null>(null);
  if (!quote) return null;
  const orderCreated = events.some(
    (event) => event.eventType === "ORDEN_TRABAJO_CREADA",
  );
  const run = async (
    action: "lock" | "revision" | "approve" | "create_order" | "lose" | "reopen",
  ) => {
    if (action === "lose" && !lossReason) {
      toast.error("Elija el motivo de la pérdida.");
      return;
    }
    if (action === "revision" && !detail.trim()) {
      toast.error("Indique el motivo de la revisión.");
      return;
    }
    setWorking(action);
    try {
      const result = await api<{ message: string }>("/api/quote-flow", {
        method: "POST",
        body: JSON.stringify({
          action,
          quotePublicId: quote.publicId,
          actor,
          detail,
          responsible,
          ...(action === "lose" ? { reason: lossReason } : {}),
        }),
      });
      toast.success(result.message);
      onOpenChange(false);
      await onSaved();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No fue posible completar la acción.",
      );
    } finally {
      setWorking(null);
    }
  };
  // Dos pasos del servidor en un clic: si el primero falla no se intenta el segundo.
  const approveAndCreate = async () => {
    setWorking("approve_order");
    try {
      const post = (action: "approve" | "create_order") => api<{ message: string }>("/api/quote-flow", { method: "POST", body: JSON.stringify({ action, quotePublicId: quote.publicId, actor, detail, responsible }) });
      await post("approve");
      try {
        const order = await post("create_order");
        toast.success(`Aprobación registrada. ${order.message}`);
      } catch (error) {
        toast.warning(`Aprobada, pero la orden no se creó: ${error instanceof Error ? error.message : "intente de nuevo"}`);
      }
      onOpenChange(false);
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible completar la acción.");
    } finally {
      setWorking(null);
    }
  };
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Flujo comercial · {quote.number}</DialogTitle>
          <DialogDescription>
            {quote.clientName} · {quote.project}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-4">
          <FlowStep icon={FilePlus2} label="Borrador" active />
          <FlowStep
            icon={LockKeyhole}
            label="Congelada"
            active={quote.locked}
          />
          <FlowStep
            icon={Stamp}
            label="Aprobada"
            active={quote.status === "Aprobada"}
          />
          <FlowStep
            icon={ClipboardCheck}
            label="Orden creada"
            active={orderCreated}
          />
        </div>
        <div className="grid gap-4 md:grid-cols-[1fr_280px]">
          <div className="space-y-4">
            <div className="rounded-xl border bg-slate-50 p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Usuario que ejecuta la acción</Label>
                  <Input value={actor} disabled className="bg-slate-100" />
                </div>
                <FieldControlled
                  label="Referencia operativa (opcional)"
                  value={responsible}
                  onChange={setResponsible}
                  placeholder="Ej.: Taller eléctrico"
                />
              </div>
              {quote.status === "Aprobada" && !orderCreated && (
                <p className="mt-3 text-xs text-slate-500">Después de crear la orden, asígnela a un usuario activo desde Órdenes de trabajo.</p>
              )}
              <div className="mt-4 space-y-2">
                <Label>Motivo, referencia u observación</Label>
                <textarea
                  value={detail}
                  onChange={(event) => setDetail(event.target.value)}
                  placeholder="Ej.: OC-2026-045 o cambios solicitados por el cliente"
                  className="min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {canFlow && !quote.locked && quote.status === "Borrador" && (
                <ActionButton
                  icon={PenLine}
                  title="Editar borrador"
                  note="Modifique partidas y condiciones antes de congelar."
                  working={false}
                  onClick={() => onEdit(quote)}
                />
              )}
              {canFlow && !quote.locked && (
                <ActionButton
                  icon={LockKeyhole}
                  title="Congelar versión"
                  note="Bloquea el documento enviado."
                  working={working === "lock"}
                  onClick={() => run("lock")}
                />
              )}
              {canFlow && quote.locked && (
                <ActionButton
                  icon={GitBranch}
                  title="Crear revisión"
                  note="Genera una copia R01, R02…"
                  working={working === "revision"}
                  onClick={() => run("revision")}
                />
              )}
              {canApprove && quote.locked && quote.status !== "Aprobada" && (
                <ActionButton
                  icon={Stamp}
                  title="Registrar aprobación"
                  note="Guarda identidad y referencia."
                  working={working === "approve"}
                  onClick={() => run("approve")}
                />
              )}
              {canApprove && quote.locked && quote.status === "Enviada" && !orderCreated && (
                <ActionButton
                  icon={ClipboardCheck}
                  title="Aprobar y crear orden"
                  note="Registra la aprobación y abre la orden de trabajo en un paso."
                  working={working === "approve_order"}
                  onClick={() => void approveAndCreate()}
                />
              )}
              {canApprove && quote.locked && quote.status === "Enviada" && (
                <div className="space-y-2 rounded-xl border border-red-200 bg-red-50/50 p-3 sm:col-span-2">
                  <Label htmlFor="loss-reason">Si el cliente no aceptó la oferta</Label>
                  <select id="loss-reason" value={lossReason} onChange={(event) => setLossReason(event.target.value)} className="h-10 w-full rounded-md border bg-white px-3 text-sm">
                    <option value="">Motivo de la pérdida…</option>
                    {LOSS_REASONS.map((reason) => <option key={reason.code} value={reason.code}>{reason.label}</option>)}
                  </select>
                  <ActionButton
                    icon={XCircle}
                    title="Marcar como perdida"
                    note="Queda en el historial y en el panel de conversión."
                    working={working === "lose"}
                    onClick={() => run("lose")}
                  />
                </div>
              )}
              {canApprove && quote.locked && quote.status === "Rechazada" && (
                <ActionButton
                  icon={RotateCcw}
                  title="Reabrir oferta"
                  note="Vuelve a «Enviada» (por ejemplo, si fue un error)."
                  working={working === "reopen"}
                  onClick={() => run("reopen")}
                />
              )}
              {canApprove && quote.status === "Aprobada" && !orderCreated && (
                <ActionButton
                  icon={ClipboardCheck}
                  title="Crear orden de trabajo"
                  note="Usa esta revisión aprobada."
                  working={working === "create_order"}
                  onClick={() => run("create_order")}
                />
              )}
            </div>
          </div>
          <div className="space-y-4">
            <div className="rounded-xl border p-4">
              <div className="mb-3 text-sm font-semibold">Trazabilidad</div>
              <div className="space-y-3">
                {events.length ? (
                  events.map((event) => (
                    <div key={event.publicId} className="flex gap-3 text-sm">
                      <div className="mt-1 size-2 shrink-0 rounded-full bg-amber-400" />
                      <div>
                        <div className="font-medium">
                          {event.eventType.replaceAll("_", " ")}
                        </div>
                        <div className="text-xs text-slate-500">
                          {event.actor || "Sistema"} ·{" "}
                          {event.createdAt.slice(0, 16).replace("T", " ")}
                        </div>
                        {event.detail && (
                          <div className="mt-1 text-xs text-slate-600">
                            {event.detail}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-sm text-slate-500">
                    Aún no existen eventos para esta versión.
                  </div>
                )}
              </div>
            </div>
            {canDocument && <QuoteMaterialsPanel key={quote.publicId} quotePublicId={quote.publicId} quoteNumber={quote.number} project={quote.project} company={company} />}
            {canDocument && (
              <DocumentsPanel
                entityType="quote"
                entityPublicId={quote.publicId}
                actor={actor}
                canGenerate={quote.locked}
                blockedMessage="Congele la versión para emitir un PDF controlado."
              />
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

