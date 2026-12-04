"use client";

import { useState } from "react";
import { Loader2, BookmarkPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { executeOrQueue } from "@/lib/offline-queue";
import { findSimilarLibraryItem, nextManualCode, type LibraryDraft } from "@/lib/library-draft";

type LibraryItemLike = { code: string; name: string; unit: string; currency: string };
export type SavedLibraryItem = { publicId: string; code: string; queued: boolean };
const selectClass = "h-10 w-full rounded-md border bg-white px-3 text-sm";

// Saves a line that was typed by hand as a reusable library item. The cost and
// price shown to the user are exactly the ones typed in the quote.
export function SaveToLibraryDialog({ draft, currency, catalog, onOpenChange, onSaved }: {
  draft: LibraryDraft | null;
  currency: string;
  catalog: LibraryItemLike[];
  onOpenChange: (open: boolean) => void;
  onSaved: (item: SavedLibraryItem) => void;
}) {
  return <Dialog open={Boolean(draft)} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
      {draft && <SaveToLibraryForm key={`${draft.name}|${draft.unit}`} draft={draft} currency={currency} catalog={catalog} onCancel={() => onOpenChange(false)} onSaved={(item) => { onSaved(item); onOpenChange(false); }} />}
    </DialogContent>
  </Dialog>;
}

function SaveToLibraryForm({ draft, currency, catalog, onCancel, onSaved }: { draft: LibraryDraft; currency: string; catalog: LibraryItemLike[]; onCancel: () => void; onSaved: (item: SavedLibraryItem) => void }) {
  const [code, setCode] = useState(() => nextManualCode(catalog.map((item) => item.code)));
  const [type, setType] = useState("Material");
  const [category, setCategory] = useState("General");
  const [name, setName] = useState(draft.name);
  const [description, setDescription] = useState(draft.detail);
  const [unit, setUnit] = useState(draft.unit);
  const [unitCost, setUnitCost] = useState(String(draft.unitCost));
  const [unitPrice, setUnitPrice] = useState(String(draft.unitPrice));
  const [supplier, setSupplier] = useState(draft.supplier || "");
  const [saving, setSaving] = useState(false);
  const similar = findSimilarLibraryItem(catalog, { name, unit }, currency);
  const codeTaken = catalog.some((item) => item.code.trim().toLocaleUpperCase("es-CL") === code.trim().toLocaleUpperCase("es-CL"));
  const invalid = name.trim().length < 2 || !code.trim() || !unit.trim() || codeTaken;
  const save = async () => {
    const publicId = crypto.randomUUID();
    setSaving(true);
    try {
      const result = await executeOrQueue("catalog.create", { publicId, code: code.trim(), type, category: category.trim() || "General", name: name.trim(), description, unit: unit.trim(), unitCost, unitPrice, currency, supplier, reference: "", priceDate: "" });
      toast[result.queued ? "warning" : "success"](result.queued ? "Ítem guardado en la cola offline; estará en la biblioteca al sincronizar." : `«${name.trim()}» ya está en la biblioteca.`);
      onSaved({ publicId, code: code.trim(), queued: result.queued });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible guardar en la biblioteca.");
    } finally { setSaving(false); }
  };
  return <>
    <DialogHeader>
      <DialogTitle>Guardar en la biblioteca</DialogTitle>
      <DialogDescription>Podrá reutilizarlo en otras cotizaciones y modificar su costo y precio desde Biblioteca.</DialogDescription>
    </DialogHeader>
    <div className="grid gap-4">
      {similar && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Ya existe «{similar.name}» ({similar.code}) con la misma unidad. Revise si necesita guardarlo otra vez.</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2"><Label htmlFor="lib-code">Código</Label><Input id="lib-code" value={code} maxLength={80} aria-invalid={codeTaken} onChange={(event) => setCode(event.target.value)} />{codeTaken && <p className="text-xs text-red-700">Ese código ya existe. Use otro.</p>}</div>
        <div className="space-y-2"><Label htmlFor="lib-type">Tipo</Label><select id="lib-type" className={selectClass} value={type} onChange={(event) => setType(event.target.value)}>{["Material", "Mano de obra", "Servicio"].map((option) => <option key={option}>{option}</option>)}</select></div>
        <div className="space-y-2"><Label htmlFor="lib-category">Categoría</Label><Input id="lib-category" value={category} onChange={(event) => setCategory(event.target.value)} /></div>
      </div>
      <div className="space-y-2"><Label htmlFor="lib-name">Nombre</Label><Input id="lib-name" value={name} maxLength={240} onChange={(event) => setName(event.target.value)} /></div>
      <div className="space-y-2"><Label htmlFor="lib-description">Descripción</Label><Input id="lib-description" value={description} onChange={(event) => setDescription(event.target.value)} /></div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2"><Label htmlFor="lib-unit">Unidad</Label><Input id="lib-unit" value={unit} onChange={(event) => setUnit(event.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="lib-cost">Costo neto ({currency})</Label><Input id="lib-cost" type="number" min="0" step="any" value={unitCost} onChange={(event) => setUnitCost(event.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="lib-price">Venta neta ({currency})</Label><Input id="lib-price" type="number" min="0" step="any" value={unitPrice} onChange={(event) => setUnitPrice(event.target.value)} /></div>
      </div>
      <div className="space-y-2"><Label htmlFor="lib-supplier">Proveedor (opcional)</Label><Input id="lib-supplier" value={supplier} onChange={(event) => setSupplier(event.target.value)} /></div>
    </div>
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
      <Button type="button" onClick={() => void save()} disabled={saving || invalid}>{saving ? <Loader2 className="animate-spin" /> : <BookmarkPlus />} Guardar en biblioteca</Button>
    </DialogFooter>
  </>;
}
