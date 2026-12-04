"use client";
import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { downloadFile } from "@/components/catalog-import-panel";
import { clientImportTemplateCsv, previewClientImport, type ClientImportRow } from "@/lib/client-import";
import { executeOrQueue } from "@/lib/offline-queue";
import { readImportFile } from "@/lib/tabular-file";

export function ClientImportDialog({ clients, onImported }: { clients: { taxId: string; name: string }[]; onImported: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ClientImportRow[]>([]);
  const [busy, setBusy] = useState(false);
  const valid = rows.filter((row) => !row.errors.length && !row.duplicate);
  const invalid = rows.filter((row) => row.errors.length);
  const duplicates = rows.filter((row) => !row.errors.length && row.duplicate);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    try {
      setRows(previewClientImport(await readImportFile(file), clients));
      setOpen(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible leer el archivo.");
    } finally {
      if (input.current) input.current.value = "";
    }
  };
  const run = async () => {
    setBusy(true);
    let saved = 0, queued = 0, failed = 0;
    for (const row of valid) {
      try {
        const result = await executeOrQueue("client.create", { publicId: crypto.randomUUID(), name: row.name, taxId: row.taxId, contactName: row.contactName, email: row.email, phone: row.phone, address: row.address, contacts: [] });
        if (result.queued) queued++; else saved++;
      } catch { failed++; }
    }
    setBusy(false);
    setOpen(false);
    setRows([]);
    const parts = [`${saved} clientes importados`, queued ? `${queued} en cola offline` : "", failed ? `${failed} con error` : ""].filter(Boolean);
    (failed ? toast.warning : toast.success)(parts.join(" · ") + ".");
    onImported();
  };
  return <>
    <input ref={input} type="file" accept=".csv,.xlsx" className="sr-only" aria-label="Archivo de clientes" onChange={(event) => void choose(event.target.files?.[0])} />
    <Button type="button" variant="outline" onClick={() => input.current?.click()}><Upload /> Importar</Button>
    <Dialog open={open} onOpenChange={(next) => { if (!busy) setOpen(next); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Importar clientes</DialogTitle>
          <DialogDescription>Revise el resumen antes de crear los clientes. Los repetidos (mismo RUT o nombre) se omiten.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-1 text-sm">
          <li><strong>{valid.length}</strong> clientes nuevos listos para importar</li>
          <li>{duplicates.length} ya existen y se omitirán</li>
          <li className={invalid.length ? "font-medium text-red-700" : ""}>{invalid.length} filas con errores (no se importan)</li>
        </ul>
        {invalid.length > 0 && <ul className="max-h-40 space-y-1 overflow-y-auto rounded-md border bg-red-50 p-2 text-xs text-red-800">{invalid.slice(0, 20).map((row) => <li key={row.row}>Fila {row.row}: {row.errors.join(" ")}</li>)}</ul>}
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="button" variant="ghost" onClick={() => downloadFile(clientImportTemplateCsv(), "Plantilla_clientes_SOLIS.csv")}>Descargar plantilla</Button>
          <Button type="button" disabled={busy || !valid.length} onClick={() => void run()}>{busy ? "Importando…" : `Importar ${valid.length} clientes`}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
