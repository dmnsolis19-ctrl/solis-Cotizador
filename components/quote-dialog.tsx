"use client";

import { FieldControlled, Metric } from "@/components/app-bits";
import { BundlePicker } from "@/components/catalog-bundles-panel";
import { MaterialGroupsEditor } from "@/components/material-groups-editor";
import { SaveTemplateDialog, TemplatePicker, fetchTemplate } from "@/components/quote-template-controls";
import { SaveToLibraryDialog } from "@/components/save-to-library-dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { money, numberValue, today } from "@/lib/app-helpers";
import { Client, DashboardData, Quote, QuoteDetail } from "@/lib/app-types";
import { EMPTY_QUOTE_CONTACT, type QuoteContact, allClientContacts } from "@/lib/client-contacts";
import { type LibraryDraft } from "@/lib/library-draft";
import { type MaterialGroup, materialGroupsSchema, materialLines } from "@/lib/material-groups";
import { cachedApi, executeOrQueue } from "@/lib/offline-queue";
import { type AutoPricingMode, type QuoteLine, calculateQuote, priceFromCost } from "@/lib/pricing";
import { type TemplateContent, type TemplateSummary, instantiateMaterialGroups } from "@/lib/quote-templates";
import { ArrowDown, ArrowUp, BookmarkPlus, Cloud, Copy, LayoutTemplate, Loader2, PackagePlus, Plus, Smartphone, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

type QuoteLineDraft = QuoteLine & { rowId: string };

// Quote editor dialog: lines, materials, contact, templates and save flow.
export function contactFor(client: Client | undefined, contactId?: string, fallback: QuoteContact | null = null): QuoteContact {
  const options = allClientContacts(client);
  const chosen = options.find((option) => option.id === contactId) ?? (contactId && fallback?.contactId === contactId ? { id: fallback.contactId, name: fallback.contactName, role: fallback.contactRole, email: fallback.contactEmail, phone: fallback.contactPhone } : contactId ? undefined : options[0]);
  return chosen ? { contactId: chosen.id, contactName: chosen.name, contactRole: chosen.role, contactEmail: chosen.email, contactPhone: chosen.phone } : EMPTY_QUOTE_CONTACT;
}

export function QuoteDialog({
  open,
  onOpenChange,
  data,
  quote,
  online,
  canSaveToLibrary,
  onLibraryChanged,
  initialTemplateId,
  copyFromId,
  templatesVersion,
  onTemplateSaved,
  onSaved,
  onQueued,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  data: DashboardData;
  quote: Quote | null;
  online: boolean;
  canSaveToLibrary: boolean;
  onLibraryChanged: () => void;
  initialTemplateId: string;
  copyFromId: string;
  templatesVersion: number;
  onTemplateSaved: () => void;
  onSaved: () => void;
  onQueued: () => void;
}) {
  const settings = data.economicSettings;
  const quotePublicId = quote?.publicId || "";
  const [clientId, setClientId] = useState("");
  const [contact, setContact] = useState<QuoteContact>(EMPTY_QUOTE_CONTACT);
  const [libraryTarget, setLibraryTarget] = useState<{ draft: LibraryDraft; kind: "line"; rowId: string } | { draft: LibraryDraft; kind: "material"; groupId: string; materialId: string } | null>(null);
  const [project, setProject] = useState("");
  const [issueDate, setIssueDate] = useState(today());
  const [quoteCurrency, setQuoteCurrency] = useState("CLP");
  const [lines, setLines] = useState<QuoteLineDraft[]>([]);
  const [materialGroups, setMaterialGroups] = useState<MaterialGroup[]>([]);
  const [catalogId, setCatalogId] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(Boolean(quote));
  const [discount, setDiscount] = useState(() => numberValue(settings.discount_percent, 0));
  const [taxPercent, setTaxPercent] = useState(19);
  const [overheadPercent, setOverheadPercent] = useState(() => numberValue(settings.overhead_percent, 10));
  const [contingencyPercent, setContingencyPercent] = useState(() => numberValue(settings.contingency_percent, 5));
  const [targetMarginPercent, setTargetMarginPercent] = useState(() => numberValue(settings.target_margin_percent, 25));
  const [roundingMultiple, setRoundingMultiple] = useState(() => numberValue(settings.rounding_multiple, 1000));
  const [validityDays, setValidityDays] = useState(20);
  const [paymentTerms, setPaymentTerms] = useState("50% anticipo / 50% contra entrega");
  const [deliveryTerms, setDeliveryTerms] = useState("Por definir");
  const [notes, setNotes] = useState("");
  const [technicalValidation, setTechnicalValidation] = useState("");
  const [scopeExclusions, setScopeExclusions] = useState("");
  const client = data.clients.find((item) => item.publicId === clientId);
  // A saved contact that was later removed from the client stays selectable so
  // editing a draft never silently changes who the quote was addressed to.
  const savedContact = contact.contactId && contact.contactName ? contact : null;
  const contactOptions = (() => {
    const options = allClientContacts(client);
    if (savedContact && !options.some((option) => option.id === savedContact.contactId)) options.push({ id: savedContact.contactId, name: savedContact.contactName, role: savedContact.contactRole, email: savedContact.contactEmail, phone: savedContact.contactPhone, active: true });
    return options;
  })();
  const economic = {
    overheadPercent,
    contingencyPercent,
    targetMarginPercent,
    discountPercent: discount,
    taxPercent,
    roundingMultiple,
  };
  let groupLines: QuoteLine[] = [];
  let materialCalculationError = "";
  try { groupLines = materialLines(materialGroups, economic); } catch (error) { materialCalculationError = error instanceof Error ? error.message : "Revise los materiales."; }
  const calculated = calculateQuote([...lines, ...groupLines], economic);
  const [autoMode, setAutoMode] = useState<AutoPricingMode>("margin");
  const [autoPercent, setAutoPercent] = useState(() => targetMarginPercent);
  const missingPrice = lines.filter((line) => line.unitPrice <= 0 && line.unitCost > 0).length;
  const lowMargin = calculated.total > 0 && calculated.marginPercent < targetMarginPercent;
  const applyAutoPrice = () => {
    const percent = Math.max(0, Math.min(99, autoPercent));
    setLines((current) => current.map((line) => line.unitPrice <= 0 && line.unitCost > 0 ? { ...line, unitPrice: priceFromCost(line.unitCost, autoMode, percent, economic) } : line));
    toast.success(`Precio calculado en ${missingPrice} ${missingPrice === 1 ? "partida" : "partidas"}. Revíselo antes de enviar.`);
  };

  // A new dialog mounts for every opening. Background refreshes update the
  // library around it without replacing the user's in-progress form state.
  useEffect(() => {
    if (!open || !quotePublicId) return;
    let cancelled = false;
    void (async () => {
      try {
        const detail = await cachedApi<QuoteDetail>(`/api/quotes?publicId=${encodeURIComponent(quotePublicId)}`);
        if (cancelled) return;
        setClientId(detail.quote.clientPublicId || "");
        setContact(detail.contact ?? EMPTY_QUOTE_CONTACT);
        setProject(detail.quote.project);
        setIssueDate(detail.quote.issueDate);
        setQuoteCurrency(detail.quote.currency);
        setLines((detail.manualItems ?? detail.items).map((item) => ({ ...item, rowId: crypto.randomUUID() })));
        setMaterialGroups(detail.materialGroups ?? []);
        setDiscount(detail.commercial.discountPercent);
        setTaxPercent(detail.commercial.taxPercent);
        setOverheadPercent(detail.commercial.overheadPercent);
        setContingencyPercent(detail.commercial.contingencyPercent);
        setTargetMarginPercent(detail.commercial.targetMarginPercent);
        setRoundingMultiple(detail.commercial.roundingMultiple);
        setValidityDays(detail.commercial.validityDays);
        setPaymentTerms(detail.commercial.paymentTerms);
        setDeliveryTerms(detail.commercial.deliveryTerms);
        setNotes(detail.commercial.notes);
        setTechnicalValidation(detail.commercial.technicalValidation || ""); setScopeExclusions(detail.commercial.scopeExclusions || "");
      } catch (error) {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : "No fue posible cargar el borrador.");
          onOpenChange(false);
        }
      } finally {
        if (!cancelled) setLoadingDetails(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, quotePublicId, onOpenChange]);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  // Closing by mistake (Escape, a click outside) must not throw away a long quote.
  // A ref, not state: re-rendering during the capture phase swallows the first keystroke.
  const touched = useRef(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const requestClose = (next: boolean) => {
    if (!next && touched.current && !saving) setConfirmClose(true);
    else onOpenChange(next);
  };
  const [pendingTemplate, setPendingTemplate] = useState<(TemplateSummary & { content: TemplateContent }) | null>(null);
  const hasContent = lines.length > 0 || materialGroups.length > 0;
  const applyContent = (content: TemplateContent, notice: string) => {
    setQuoteCurrency(content.currency);
    setLines(content.items.map((item) => ({ ...item, rowId: crypto.randomUUID() })));
    setMaterialGroups(instantiateMaterialGroups(content.materialGroups));
    setDiscount(content.discountPercent); setTaxPercent(content.taxPercent); setOverheadPercent(content.overheadPercent);
    setContingencyPercent(content.contingencyPercent); setTargetMarginPercent(content.targetMarginPercent);
    setRoundingMultiple(content.roundingMultiple); setValidityDays(content.validityDays);
    setPaymentTerms(content.paymentTerms); setDeliveryTerms(content.deliveryTerms); setNotes(content.notes);
    setTechnicalValidation(content.technicalValidation); setScopeExclusions(content.scopeExclusions);
    toast.success(notice);
  };
  const loadTemplate = (template: TemplateSummary & { content: TemplateContent }) => applyContent(template.content, `Plantilla «${template.name}» cargada. Revise cantidades y precios antes de guardar.`);
  // "Repeat for another client": copy an earlier quote's content, never its client, number or status.
  useEffect(() => {
    if (!open || quotePublicId || !copyFromId) return;
    let cancelled = false;
    void cachedApi<QuoteDetail>(`/api/quotes?publicId=${encodeURIComponent(copyFromId)}`).then((detail) => {
      if (cancelled) return;
      const c = detail.commercial;
      applyContent({
        currency: detail.quote.currency as TemplateContent["currency"], taxPercent: c.taxPercent, overheadPercent: c.overheadPercent, contingencyPercent: c.contingencyPercent,
        targetMarginPercent: c.targetMarginPercent, discountPercent: c.discountPercent, roundingMultiple: c.roundingMultiple, validityDays: c.validityDays,
        paymentTerms: c.paymentTerms, deliveryTerms: c.deliveryTerms, notes: c.notes, technicalValidation: c.technicalValidation || "", scopeExclusions: c.scopeExclusions || "",
        materialGroups: detail.materialGroups ?? [], items: (detail.manualItems ?? detail.items).map((item) => ({ name: item.name, detail: item.detail || "", quantity: item.quantity, unit: item.unit, unitCost: item.unitCost, unitPrice: item.unitPrice, sourceCatalogItemPublicId: item.sourceCatalogItemPublicId })),
      }, `Copia de ${detail.quote.number} lista. Elija el cliente y revise los precios.`);
      setProject(`${detail.quote.project} (copia)`);
    }).catch((error) => { if (!cancelled) toast.error(error instanceof Error ? error.message : "No fue posible copiar la cotización."); });
    return () => { cancelled = true; };
  }, [open, quotePublicId, copyFromId]);
  const requestTemplate = (template: TemplateSummary & { content: TemplateContent }) => {
    if (hasContent) setPendingTemplate(template); else loadTemplate(template);
  };
  useEffect(() => {
    if (!open || quotePublicId || !initialTemplateId) return;
    let cancelled = false;
    void fetchTemplate(initialTemplateId).then((template) => { if (!cancelled) loadTemplate(template); }).catch((error) => { if (!cancelled) toast.error(error instanceof Error ? error.message : "No fue posible cargar la plantilla."); });
    return () => { cancelled = true; };
    // The template is loaded once per opening of the dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, quotePublicId, initialTemplateId]);
  const templateContent = (): TemplateContent => ({
    currency: quoteCurrency as TemplateContent["currency"], taxPercent, overheadPercent, contingencyPercent, targetMarginPercent,
    discountPercent: discount, roundingMultiple, validityDays, paymentTerms, deliveryTerms, notes, technicalValidation, scopeExclusions,
    materialGroups, items: lines.map((line) => ({ name: line.name, detail: line.detail || "", quantity: line.quantity, unit: line.unit, unitCost: line.unitCost, unitPrice: line.unitPrice, sourceCatalogItemPublicId: line.sourceCatalogItemPublicId })),
  });
  const addCatalog = () => {
    const item = data.catalogItems.find(
      (entry) => entry.publicId === catalogId,
    );
    if (!item) return;
    if (lines.some(line => line.sourceCatalogItemPublicId === item.publicId || (line.name === item.name && line.unit === item.unit)) || materialGroups.some(group => group.materials.some(material => material.catalogItemPublicId === item.publicId))) {
      toast.error("Ese código ya está incluido. Edite su cantidad para evitar cobrarlo dos veces.");
      return;
    }
    if (item.currency !== quoteCurrency) {
      toast.error(
        `El ítem está en ${item.currency}; la cotización está en ${quoteCurrency}. No se realizará una conversión automática.`,
      );
      return;
    }
    setLines((current) => [
      ...current,
      {
        rowId: crypto.randomUUID(),
        name: item.name,
        detail: item.description,
        quantity: 1,
        sourceCatalogItemPublicId: item.publicId,
        unit: item.unit,
        unitCost: Number(item.unitCost),
        unitPrice: Number(item.unitPrice),
      },
    ]);
    setCatalogId("");
  };
  const addManualLine = () => {
    setLines((current) => [...current, { rowId: crypto.randomUUID(), name: "Nueva partida", detail: "", quantity: 1, unit: "un", unitCost: 0, unitPrice: 0 }]);
  };
  const updateLine = (index: number, changes: Partial<QuoteLine>) => {
    setLines((current) => current.map((item, position) => position === index ? { ...item, ...changes } : item));
  };
  const duplicateLine = (index: number) => {
    setLines((current) => {
      const source = current[index];
      if (!source) return current;
      const next = [...current];
      next.splice(index + 1, 0, { ...source, rowId: crypto.randomUUID() });
      return next;
    });
  };
  const moveLine = (index: number, direction: -1 | 1) => {
    setLines((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };
  const save = async () => {
    const missing = [!client && "elija un cliente", !project.trim() && "escriba el nombre del proyecto", !lines.length && !materialGroups.length && "agregue al menos una partida o lista de materiales"].filter(Boolean);
    if (!client || missing.length) {
      toast.error(`Falta completar: ${missing.join(", ")}.`);
      return;
    }
    const validatedGroups = materialGroupsSchema.safeParse(materialGroups);
    if (!validatedGroups.success) {
      toast.error(`Revise las listas: ${validatedGroups.error.issues[0]?.message || "Datos incompletos"}`);
      return;
    }
    if (materialCalculationError) return toast.error(materialCalculationError);
    const payload = {
      publicId: quote?.publicId || crypto.randomUUID(),
      ...(quote ? { expectedUpdatedAt: quote.updatedAt } : {}),
      clientPublicId: client.publicId,
      clientName: client.name,
      ...contact,
      project,
      issueDate,
      currency: quoteCurrency,
      ...economic,
      validityDays,
      paymentTerms,
      deliveryTerms,
      notes,
      technicalValidation, scopeExclusions,
      materialGroups: validatedGroups.data,
      items: lines.map((line) => ({
        name: line.name,
        detail: line.detail,
        quantity: line.quantity,
        unit: line.unit,
        unitCost: line.unitCost,
        unitPrice: line.unitPrice,
        sourceBundleId: line.sourceBundleId,
        sourceCatalogItemPublicId: line.sourceCatalogItemPublicId,
      })),
    };
    setSaving(true);
    try {
      const result = await executeOrQueue(quote ? "quote.update" : "quote.create", payload);
      if (result.queued) {
        toast.warning(
          quote ? "Edición guardada en la cola offline." : "Cotización guardada en la cola offline; recibirá su número al sincronizar.",
        );
        onQueued();
      } else {
        toast.success(quote ? "Borrador actualizado." : "Cotización guardada en la base compartida.");
        onSaved();
      }
      setLines([]);
      setProject("");
      setClientId("");
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No fue posible guardar.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={requestClose}>
      <DialogContent className="max-h-[92vh] grid-cols-[minmax(0,1fr)] overflow-x-hidden overflow-y-auto sm:max-w-6xl">
        <DialogHeader>
          <DialogTitle>{quote ? `Editar ${quote.number}` : "Nueva cotización"}</DialogTitle>
          <DialogDescription>
            {quote ? "Los cambios conservan el número y la trazabilidad de esta revisión." : "Los valores azules son internos; no se mostrarán al cliente."}
          </DialogDescription>
        </DialogHeader>
        {loadingDetails ? <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 className="animate-spin" /> Cargando borrador…</div> : <div className="contents" onInputCapture={() => { touched.current = true; }} onClickCapture={(event) => { if ((event.target as HTMLElement).closest("button")) touched.current = true; }}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_130px_150px]">
          <div className="space-y-2">
            <Label>Cliente</Label>
            <select
              value={clientId}
              onChange={(e) => { setClientId(e.target.value); setContact(contactFor(data.clients.find((item) => item.publicId === e.target.value))); }}
              className="h-10 w-full rounded-md border bg-white px-3 text-sm"
            >
              <option value="">Seleccione un cliente</option>
              {data.clients.map((i) => (
                <option key={i.publicId} value={i.publicId}>
                  {i.name}
                </option>
              ))}
            </select>
            {contactOptions.length > 0 && <div className="space-y-2 pt-1">
              <Label htmlFor="quote-contact">Persona de contacto</Label>
              <select
                id="quote-contact"
                value={contact.contactId}
                onChange={(e) => setContact(contactFor(client, e.target.value, savedContact))}
                className="h-10 w-full rounded-md border bg-white px-3 text-sm"
              >
                {!contact.contactId && <option value="">Contacto principal del cliente</option>}
                {contactOptions.map((option) => <option key={option.id} value={option.id}>{option.name}{option.role ? ` · ${option.role}` : ""}</option>)}
              </select>
              {contact.contactEmail || contact.contactPhone ? <p className="text-xs text-slate-500">{[contact.contactEmail, contact.contactPhone].filter(Boolean).join(" · ")}</p> : null}
            </div>}
          </div>
          <FieldControlled
            label="Proyecto"
            value={project}
            onChange={setProject}
            placeholder="Ej.: Modernización tablero MCC"
          />
          <div className="space-y-2">
            <Label>Moneda</Label>
            <select
              value={quoteCurrency}
              onChange={(event) => {
                if (!lines.length && !materialGroups.length) setQuoteCurrency(event.target.value);
                else
                  toast.error("Quite las partidas y listas antes de cambiar la moneda.");
              }}
              className="h-10 w-full rounded-md border bg-white px-3 text-sm"
            >
              {["CLP", "USD", "EUR", "UF"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </div>
          <FieldControlled label="Fecha de emisión" value={issueDate} onChange={setIssueDate} type="date" />
        </div>
        {!quote && <TemplatePicker version={templatesVersion} onApply={requestTemplate} />}
        <div className="rounded-xl border bg-slate-50 p-4">
          <div className="mb-3 flex flex-col gap-2 sm:flex-row">
            <select
              value={catalogId}
              onChange={(e) => setCatalogId(e.target.value)}
              className="h-10 flex-1 rounded-md border bg-white px-3 text-sm"
            >
              <option value="">Agregar desde biblioteca…</option>
              {data.catalogItems.map((i) => (
                <option key={i.publicId} value={i.publicId}>
                  {i.code} · {i.name} ({i.currency})
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="outline"
              onClick={addCatalog}
              disabled={!catalogId}
            >
              <PackagePlus /> Agregar partida
            </Button>
            <Button type="button" variant="outline" onClick={addManualLine}>
              <Plus /> Partida manual
            </Button>
          </div>
          {missingPrice > 0 && (
            <div className="flex flex-wrap items-end gap-2 rounded-xl border border-blue-200 bg-blue-50/60 p-3 text-xs" role="group" aria-label="Precio automático">
              <span className="basis-full font-medium">{missingPrice} {missingPrice === 1 ? "partida tiene costo y no precio" : "partidas tienen costo y no precio"}. Calcule el precio a partir del costo:</span>
              <label className="space-y-1">Método
                <select className="h-9 rounded-md border bg-white px-2" value={autoMode} onChange={(event) => setAutoMode(event.target.value as AutoPricingMode)}>
                  <option value="margin">Margen sobre la venta (incluye gastos generales)</option>
                  <option value="markup">Recargo simple sobre el costo</option>
                </select>
              </label>
              <label className="space-y-1">Porcentaje
                <Input type="number" min="0" max="99" step="any" className="h-9 w-24 bg-white" value={autoPercent} onChange={(event) => setAutoPercent(Number(event.target.value))} />
              </label>
              <Button type="button" size="sm" variant="outline" onClick={applyAutoPrice}>Calcular precios faltantes</Button>
            </div>
          )}
          {lines.length ? (
            <Table className="quote-lines-table min-w-[1020px] table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[330px]">Partida</TableHead>
                  <TableHead className="w-[85px]">Cant.</TableHead>
                  <TableHead className="w-[90px]">Unidad</TableHead>
                  <TableHead className="w-[135px]">Costo unit.</TableHead>
                  <TableHead className="w-[135px]">Venta unit.</TableHead>
                  <TableHead className="w-[120px] text-right">Subtotal</TableHead>
                  <TableHead className="w-[125px] text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.map((line, index) => (
                  <TableRow key={line.rowId}>
                    <TableCell data-label="Partida" className="whitespace-normal">
                      <Input
                        value={line.name}
                        onChange={(event) => updateLine(index, { name: event.target.value })}
                        className="w-full min-w-0 bg-white font-medium"
                        aria-label={`Nombre de partida ${index + 1}`}
                      />
                      <Input
                        value={line.detail || ""}
                        onChange={(event) => updateLine(index, { detail: event.target.value })}
                        className="mt-2 w-full min-w-0 bg-white text-xs"
                        placeholder="Descripción o alcance"
                        aria-label={`Detalle de partida ${index + 1}`}
                      />
                    </TableCell>
                    <TableCell data-label="Cantidad">
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        aria-label={`Cantidad de partida ${index + 1}`}
                        value={line.quantity}
                        onChange={(e) => updateLine(index, { quantity: Number(e.target.value) })}
                        className="w-full min-w-0 bg-white"
                      />
                    </TableCell>
                    <TableCell data-label="Unidad">
                      <Input value={line.unit} onChange={(event) => updateLine(index, { unit: event.target.value })} className="w-full min-w-0 bg-white" aria-label={`Unidad de partida ${index + 1}`} />
                    </TableCell>
                    <TableCell data-label="Costo neto" className="bg-blue-50 text-blue-800">
                      <Input type="number" min="0" step="0.01" value={line.unitCost} onChange={(event) => updateLine(index, { unitCost: Number(event.target.value) })} className="w-full min-w-0 bg-white" aria-label={`Costo unitario de partida ${index + 1}`} />
                    </TableCell>
                    <TableCell data-label="Venta neta">
                      <Input type="number" min="0" step="0.01" value={line.unitPrice} onChange={(event) => updateLine(index, { unitPrice: Number(event.target.value) })} className="w-full min-w-0 bg-white" aria-label={`Precio unitario de partida ${index + 1}`} />
                    </TableCell>
                    <TableCell data-label="Subtotal" className="text-right font-medium">
                      {money(line.quantity * line.unitPrice, quoteCurrency)}
                    </TableCell>
                    <TableCell data-label="Acciones">
                      <div className="flex justify-end gap-1">
                        <Button type="button" variant="ghost" size="icon-xs" onClick={() => moveLine(index, -1)} disabled={index === 0} aria-label="Mover partida arriba"><ArrowUp /></Button>
                        <Button type="button" variant="ghost" size="icon-xs" onClick={() => moveLine(index, 1)} disabled={index === lines.length - 1} aria-label="Mover partida abajo"><ArrowDown /></Button>
                        <Button type="button" variant="ghost" size="icon-xs" onClick={() => duplicateLine(index)} aria-label="Duplicar partida"><Copy /></Button>
                        {canSaveToLibrary && !line.sourceCatalogItemPublicId && <Button type="button" variant="ghost" size="icon-xs" title="Guardar en la biblioteca" aria-label={`Guardar partida ${index + 1} en la biblioteca`} onClick={() => setLibraryTarget({ kind: "line", rowId: line.rowId, draft: { name: line.name, detail: line.detail || "", unit: line.unit, unitCost: line.unitCost, unitPrice: line.unitPrice } })}><BookmarkPlus /></Button>}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => setLines((current) => current.filter((_, position) => position !== index))}
                          aria-label="Quitar partida"
                        >
                          <X />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="py-8 text-center text-sm text-slate-500">
              Agregue partidas desde la biblioteca de precios.
            </div>
          )}
        </div>
        <BundlePicker currency={quoteCurrency} existing={lines} groupedCatalogIds={materialGroups.flatMap(g => g.materials.map(m => m.catalogItemPublicId))} onApply={copies => setLines(current => [...current, ...copies.map(line => ({ ...line, rowId: crypto.randomUUID() }))])} />
        <MaterialGroupsEditor onSaveToLibrary={canSaveToLibrary ? (group, material) => setLibraryTarget({ kind: "material", groupId: group.id, materialId: material.id, draft: { name: material.description, detail: material.specification, unit: material.unit, unitCost: material.unitCost, unitPrice: material.unitCost, supplier: material.supplier } }) : undefined} groups={materialGroups} onChange={setMaterialGroups} catalog={data.catalogItems.filter(item => !lines.some(line => line.sourceCatalogItemPublicId === item.publicId))} currency={quoteCurrency} economic={economic} />
        {materialCalculationError && <p role="alert" className="text-sm text-red-700">{materialCalculationError}</p>}
        <SaveToLibraryDialog
          draft={libraryTarget?.draft ?? null}
          currency={quoteCurrency}
          catalog={data.catalogItems}
          onOpenChange={(next) => { if (!next) setLibraryTarget(null); }}
          onSaved={(saved) => {
            const target = libraryTarget;
            if (target?.kind === "line") setLines((current) => current.map((line) => line.rowId === target.rowId ? { ...line, sourceCatalogItemPublicId: saved.publicId } : line));
            if (target?.kind === "material") setMaterialGroups((current) => current.map((group) => group.id === target.groupId ? { ...group, materials: group.materials.map((item) => item.id === target.materialId ? { ...item, catalogItemPublicId: saved.publicId, code: item.code || saved.code } : item) } : group));
            onLibraryChanged();
          }}
        />
        <div className="grid gap-4 md:grid-cols-[1fr_320px]">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Metric
              label="Costo directo"
              value={money(calculated.directCost, quoteCurrency)}
            />
            <Metric
              label="Costo interno"
              value={money(calculated.internalCost, quoteCurrency)}
            />
            <Metric
              label="Utilidad"
              value={money(calculated.estimatedProfit, quoteCurrency)}
            />
            <Metric
              label="Margen"
              value={`${calculated.marginPercent.toFixed(1)}%`}
              negative={calculated.marginPercent < 0}
            />
          </div>
          {lowMargin && (
            <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              El margen ({calculated.marginPercent.toFixed(1)}%) está bajo el objetivo ({targetMarginPercent}%). Revise precios y costos antes de enviar.
            </p>
          )}
          <div className="rounded-xl bg-slate-950 p-4 text-white">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="text-xs uppercase tracking-wider text-slate-400">
                  Total con IVA
                </div>
                <div className="mt-1 text-2xl font-bold">
                  {money(calculated.total, quoteCurrency)}
                </div>
              </div>
              <div className="w-24">
                <Label className="text-xs text-slate-400">Descuento %</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={discount}
                  onChange={(e) => setDiscount(Number(e.target.value))}
                  className="mt-1 border-white/20 bg-white/10 text-white"
                />
              </div>
            </div>
          </div>
        </div>
        <Card className="border-slate-200 bg-slate-50/70">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Condiciones y cálculo comercial</CardTitle>
            <CardDescription>Estos parámetros quedan congelados con cada versión de la cotización.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FieldControlled label="IVA (%)" value={String(taxPercent)} onChange={(value) => setTaxPercent(Number(value))} type="number" />
            <FieldControlled label="Gastos generales (%)" value={String(overheadPercent)} onChange={(value) => setOverheadPercent(Number(value))} type="number" />
            <FieldControlled label="Contingencia (%)" value={String(contingencyPercent)} onChange={(value) => setContingencyPercent(Number(value))} type="number" />
            <FieldControlled label="Margen objetivo (%)" value={String(targetMarginPercent)} onChange={(value) => setTargetMarginPercent(Number(value))} type="number" />
            <FieldControlled label="Redondeo" value={String(roundingMultiple)} onChange={(value) => setRoundingMultiple(Number(value))} type="number" />
            <FieldControlled label="Validez (días)" value={String(validityDays)} onChange={(value) => setValidityDays(Number(value))} type="number" />
            <div className="sm:col-span-2 lg:col-span-3 grid gap-4 md:grid-cols-2">
              <div className="space-y-2"><Label>Condición de pago</Label><textarea value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)} className="min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm" /></div>
              <div className="space-y-2"><Label>Plazo o condición de entrega</Label><textarea value={deliveryTerms} onChange={(event) => setDeliveryTerms(event.target.value)} className="min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm" /></div>
            </div>
            <div className="space-y-2 sm:col-span-2 lg:col-span-3"><Label>Validación técnica</Label><textarea value={technicalValidation} maxLength={4000} onChange={(event) => setTechnicalValidation(event.target.value)} placeholder="Condiciones que deben verificarse antes del suministro o montaje…" className="min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm" /></div>
            <div className="space-y-2 sm:col-span-2 lg:col-span-3"><Label>Alcance y exclusiones</Label><textarea value={scopeExclusions} maxLength={4000} onChange={(event) => setScopeExclusions(event.target.value)} placeholder="Qué incluye y qué queda fuera de la oferta…" className="min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm" /></div>
            <div className="space-y-2 sm:col-span-2 lg:col-span-3"><Label>Observaciones comerciales</Label><textarea value={notes} onChange={(event) => setNotes(event.target.value)} className="min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm" /></div>
          </CardContent>
        </Card>
        <SaveTemplateDialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen} online={online} suggestedName={project} buildContent={templateContent} onSaved={onTemplateSaved} />
        <AlertDialog open={Boolean(pendingTemplate)} onOpenChange={(next) => { if (!next) setPendingTemplate(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Reemplazar el contenido por «{pendingTemplate?.name}»?</AlertDialogTitle>
              <AlertDialogDescription>Las partidas, listas de materiales y condiciones de este borrador se reemplazarán por las de la plantilla. El cliente y el proyecto se mantienen.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Mantener mi borrador</AlertDialogCancel>
              <AlertDialogAction onClick={() => { if (pendingTemplate) loadTemplate(pendingTemplate); setPendingTemplate(null); }}>Reemplazar con la plantilla</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <DialogFooter>
          <Button variant="outline" onClick={() => setTemplateDialogOpen(true)} disabled={!hasContent || Boolean(materialCalculationError)} className="sm:mr-auto">
            <LayoutTemplate /> Guardar como plantilla
          </Button>
          <Button variant="outline" onClick={() => requestClose(false)}>
            Cancelar
          </Button>
          <Button
            onClick={save}
            disabled={saving || (!lines.length && !materialGroups.length) || Boolean(materialCalculationError)}
            className="bg-blue-600 text-white hover:bg-blue-700"
          >
            {saving ? (
              <Loader2 className="animate-spin" />
            ) : online ? (
              <Cloud />
            ) : (
              <Smartphone />
            )}
            {online ? (quote ? "Actualizar borrador" : "Guardar cotización") : "Guardar para sincronizar"}
          </Button>
        </DialogFooter>
        <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Descartar los cambios de esta cotización?</AlertDialogTitle>
              <AlertDialogDescription>Todavía no están guardados. Si sale ahora, se perderán las partidas, listas y condiciones que ingresó.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Seguir editando</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={() => { setConfirmClose(false); onOpenChange(false); }}>Descartar cambios</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        </div>}
      </DialogContent>
    </Dialog>
  );
}

