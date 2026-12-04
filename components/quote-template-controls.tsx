"use client";

import { useEffect, useState } from "react";
import { CopyPlus, Loader2, LayoutTemplate, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cachedApi } from "@/lib/offline-queue";
import type { TemplateContent, TemplateSummary } from "@/lib/quote-templates";

function plural(count: number, one: string, many: string) { return `${count} ${count === 1 ? one : many}`; }

export async function fetchTemplates() {
  return (await cachedApi<{ templates: TemplateSummary[] }>("/api/quote-templates")).templates;
}
export async function fetchTemplate(publicId: string) {
  return (await cachedApi<{ template: TemplateSummary & { content: TemplateContent } }>(`/api/quote-templates?publicId=${encodeURIComponent(publicId)}`)).template;
}

// Picker shown inside the quote form: choose a saved template and load it.
export function TemplatePicker({ version, onApply }: { version: number; onApply: (template: TemplateSummary & { content: TemplateContent }) => void }) {
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void fetchTemplates().then((list) => { if (!cancelled) setTemplates(list); }).catch(() => { if (!cancelled) setTemplates([]); });
    return () => { cancelled = true; };
  }, [version]);
  if (!templates.length) return null;
  const load = async () => {
    setLoading(true);
    try { onApply(await fetchTemplate(selected)); setSelected(""); }
    catch (error) { toast.error(error instanceof Error ? error.message : "No fue posible cargar la plantilla."); }
    finally { setLoading(false); }
  };
  return <div className="flex flex-col gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 p-3 sm:flex-row sm:items-center">
    <LayoutTemplate className="hidden size-4 shrink-0 text-blue-700 sm:block" aria-hidden />
    <label className="sr-only" htmlFor="quote-template-picker">Plantilla de cotización</label>
    <select id="quote-template-picker" value={selected} onChange={(event) => setSelected(event.target.value)} className="h-10 flex-1 rounded-md border bg-white px-3 text-sm">
      <option value="">Empezar desde una plantilla guardada…</option>
      {templates.map((template) => <option key={template.publicId} value={template.publicId}>{template.name} · {plural(template.lineCount + template.materialCount, "ítem", "ítems")} ({template.currency})</option>)}
    </select>
    <Button type="button" variant="outline" disabled={!selected || loading} onClick={() => void load()}>{loading ? <Loader2 className="animate-spin" /> : <CopyPlus />} Usar plantilla</Button>
  </div>;
}

export function SaveTemplateDialog({ open, onOpenChange, online, suggestedName, buildContent, onSaved }: {
  open: boolean; onOpenChange: (open: boolean) => void; online: boolean; suggestedName: string;
  buildContent: () => TemplateContent; onSaved: () => void;
}) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-lg">
      {/* The form mounts on every opening, so it starts from the suggested name. */}
      {open && <SaveTemplateForm online={online} suggestedName={suggestedName} buildContent={buildContent} onCancel={() => onOpenChange(false)} onSaved={() => { onSaved(); onOpenChange(false); }} />}
    </DialogContent>
  </Dialog>;
}

function SaveTemplateForm({ online, suggestedName, buildContent, onCancel, onSaved }: { online: boolean; suggestedName: string; buildContent: () => TemplateContent; onCancel: () => void; onSaved: () => void }) {
  const [name, setName] = useState(suggestedName);
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      const response = await fetch("/api/quote-templates", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, description, content: buildContent() }) });
      const body = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(body.error || "No fue posible guardar la plantilla.");
      toast.success(`Plantilla «${name.trim()}» guardada. Ya puede usarla en cotizaciones nuevas.`);
      onSaved();
    } catch (error) { toast.error(error instanceof Error ? error.message : "No fue posible guardar la plantilla."); }
    finally { setSaving(false); }
  };
  return <>
    <DialogHeader>
      <DialogTitle>Guardar como plantilla</DialogTitle>
      <DialogDescription>Se guardan las partidas, listas de materiales, precios y condiciones. No se guarda el cliente, el número ni la fecha.</DialogDescription>
    </DialogHeader>
    <div className="grid gap-4">
      <div className="space-y-2"><Label htmlFor="template-name">Nombre de la plantilla</Label><Input id="template-name" value={name} maxLength={120} placeholder="Ej.: Mantención mensual de tablero" onChange={(event) => setName(event.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="template-description">Descripción (opcional)</Label><Input id="template-description" value={description} maxLength={500} placeholder="Cuándo usarla" onChange={(event) => setDescription(event.target.value)} /></div>
      {!online && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Guardar plantillas requiere conexión. Puede guardar la cotización ahora y crear la plantilla después.</p>}
    </div>
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>Cancelar</Button>
      <Button type="button" onClick={() => void save()} disabled={!online || saving || name.trim().length < 2}>{saving && <Loader2 className="animate-spin" />} Guardar plantilla</Button>
    </DialogFooter>
  </>;
}

// List of templates in the quotes screen: start a quote from one, or delete it.
export function QuoteTemplatesPanel({ version, online, canWrite, onUse }: { version: number; online: boolean; canWrite: boolean; onUse: (publicId: string) => void }) {
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);
  const [confirming, setConfirming] = useState<TemplateSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let cancelled = false;
    void fetchTemplates().then((list) => { if (!cancelled) setTemplates(list); }).catch(() => { if (!cancelled) setTemplates([]); });
    return () => { cancelled = true; };
  }, [version, reload]);
  if (!templates.length) return null;
  const remove = async () => {
    if (!confirming) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/quote-templates?publicId=${encodeURIComponent(confirming.publicId)}`, { method: "DELETE" });
      const body = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(body.error || "No fue posible eliminar la plantilla.");
      toast.success(`Plantilla «${confirming.name}» eliminada. Las cotizaciones ya creadas no cambian.`);
      setConfirming(null); setReload((value) => value + 1);
    } catch (error) { toast.error(error instanceof Error ? error.message : "No fue posible eliminar la plantilla."); }
    finally { setBusy(false); }
  };
  return <section aria-labelledby="templates-title" className="space-y-2 rounded-xl border bg-white p-4">
    <h2 id="templates-title" className="flex items-center gap-2 text-sm font-semibold"><LayoutTemplate className="size-4 text-blue-700" aria-hidden /> Plantillas de cotización</h2>
    <ul className="divide-y">
      {templates.map((template) => <li key={template.publicId} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <div className="min-w-0"><div className="truncate text-sm font-medium">{template.name}</div><div className="text-xs text-slate-500">{template.description ? `${template.description} · ` : ""}{plural(template.lineCount, "partida", "partidas")} · {plural(template.materialCount, "material", "materiales")} · {template.currency}</div></div>
        <div className="flex gap-2">
          {canWrite && <Button size="sm" onClick={() => onUse(template.publicId)}><CopyPlus /> Nueva cotización</Button>}
          {canWrite && <Button size="sm" variant="ghost" aria-label={`Eliminar plantilla ${template.name}`} disabled={!online} onClick={() => setConfirming(template)}><Trash2 /></Button>}
        </div>
      </li>)}
    </ul>
    <Dialog open={Boolean(confirming)} onOpenChange={(next) => { if (!next && !busy) setConfirming(null); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Eliminar plantilla «{confirming?.name}»</DialogTitle><DialogDescription>Dejará de aparecer al crear cotizaciones. Las cotizaciones que ya hizo con ella no cambian.</DialogDescription></DialogHeader>
        <DialogFooter><Button variant="outline" onClick={() => setConfirming(null)} disabled={busy}>Cancelar</Button><Button variant="destructive" onClick={() => void remove()} disabled={busy}>{busy && <Loader2 className="animate-spin" />} Eliminar plantilla</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </section>;
}
