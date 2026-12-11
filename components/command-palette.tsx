"use client";
import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { KIND_LABEL, searchAll, type SearchHit } from "@/lib/global-search";

type Sources = Parameters<typeof searchAll>[1];

// Buscador global: Ctrl/⌘+K o el botón de la barra. Se monta solo al abrirse.
export function CommandPalette({ sources, onPick }: { sources: Sources; onPick: (hit: SearchHit) => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setOpen((value) => !value); } };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
  return <>
    <button type="button" onClick={() => setOpen(true)} className="inline-flex h-9 items-center gap-2 rounded-md border bg-white px-3 text-sm text-slate-600 hover:bg-slate-50" aria-label="Buscar en todo (Ctrl+K)">
      <Search className="size-4" /><span className="hidden sm:inline">Buscar en todo</span><kbd className="hidden rounded border bg-slate-50 px-1.5 text-[10px] sm:inline">Ctrl K</kbd>
    </button>
    {open && <PaletteDialog sources={sources} onClose={() => setOpen(false)} onPick={(hit) => { setOpen(false); onPick(hit); }} />}
  </>;
}

function PaletteDialog({ sources, onClose, onPick }: { sources: Sources; onClose: () => void; onPick: (hit: SearchHit) => void }) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const hits = searchAll(query, sources);
  const active = Math.min(index, Math.max(0, hits.length - 1));
  const onKey = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") { event.preventDefault(); setIndex(Math.min(active + 1, hits.length - 1)); list.current?.children[Math.min(active + 1, hits.length - 1)]?.scrollIntoView({ block: "nearest" }); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setIndex(Math.max(active - 1, 0)); list.current?.children[Math.max(active - 1, 0)]?.scrollIntoView({ block: "nearest" }); }
    else if (event.key === "Enter" && hits[active]) { event.preventDefault(); onPick(hits[active]); }
  };
  return <Dialog open onOpenChange={(next) => { if (!next) onClose(); }}>
    <DialogContent className="top-[12%] translate-y-0 gap-3 sm:max-w-xl">
      <DialogHeader><DialogTitle>Buscar en todo</DialogTitle><DialogDescription>Cotizaciones, clientes, biblioteca y órdenes. Use las flechas y Enter.</DialogDescription></DialogHeader>
      <input autoFocus value={query} onChange={(event) => { setQuery(event.target.value); setIndex(0); }} onKeyDown={onKey} placeholder="Número, cliente, proyecto o material…" aria-label="Buscar" className="h-11 w-full rounded-md border bg-white px-3 text-sm" role="combobox" aria-expanded={hits.length > 0} aria-controls="palette-results" />
      {query.trim() && !hits.length && <p className="text-sm text-slate-500">Sin resultados para «{query.trim()}».</p>}
      {hits.length > 0 && <ul id="palette-results" ref={list} role="listbox" className="max-h-80 overflow-y-auto rounded-md border">
        {hits.map((hit, position) => <li key={`${hit.kind}-${hit.id}`} role="option" aria-selected={position === active}>
          <button type="button" onClick={() => onPick(hit)} onMouseMove={() => setIndex(position)} className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm ${position === active ? "bg-blue-50" : ""}`}>
            <span className="min-w-0"><span className="block truncate font-medium">{hit.title}</span><span className="block truncate text-xs text-slate-500">{hit.subtitle}</span></span>
            <span className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] text-slate-600">{KIND_LABEL[hit.kind]}</span>
          </button>
        </li>)}
      </ul>}
    </DialogContent>
  </Dialog>;
}
