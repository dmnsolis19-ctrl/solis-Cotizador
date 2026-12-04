"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { Bookmark, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { QuoteFilters } from "@/lib/commercial-overview";
import { addSavedView, BUILT_IN_VIEWS, parseSavedViews, removeSavedView, SAVED_VIEWS_KEY, type SavedView } from "@/lib/saved-views";

// localStorage as an external store: same-tab saves and other tabs both update it.
const listeners = new Set<() => void>();
const subscribe = (callback: () => void) => { listeners.add(callback); window.addEventListener("storage", callback); return () => { listeners.delete(callback); window.removeEventListener("storage", callback); }; };
const snapshot = () => { try { return localStorage.getItem(SAVED_VIEWS_KEY); } catch { return null; } };
function store(views: SavedView[]) { try { localStorage.setItem(SAVED_VIEWS_KEY, JSON.stringify(views)); } catch { /* private mode: the view only lasts this session */ } listeners.forEach((callback) => callback()); }

export function SavedViewsBar({ filters, active, onApply }: { filters: QuoteFilters; active: boolean; onApply: (filters: QuoteFilters) => void }) {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const saved = useMemo(() => parseSavedViews(raw), [raw]);
  const [name, setName] = useState("");
  return <div className="space-y-2" aria-label="Vistas guardadas">
    <div className="flex flex-wrap items-center gap-2">
      <span className="flex items-center gap-1 text-xs font-semibold text-slate-600"><Bookmark className="size-3.5" aria-hidden /> Vistas</span>
      {BUILT_IN_VIEWS.map((view) => <Button key={view.id} size="sm" variant="outline" onClick={() => onApply({ ...view.filters })}>{view.name}</Button>)}
      {saved.map((view) => <span key={view.id} className="inline-flex items-center rounded-md border bg-white">
        <Button size="sm" variant="ghost" onClick={() => onApply({ ...view.filters })}>{view.name}</Button>
        <Button size="icon-xs" variant="ghost" aria-label={`Quitar la vista ${view.name}`} onClick={() => store(removeSavedView(saved, view.id))}><X /></Button>
      </span>)}
    </div>
    {active && <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); store(addSavedView(saved, name, filters)); setName(""); }}>
      <label className="sr-only" htmlFor="saved-view-name">Nombre de la vista</label>
      <Input id="saved-view-name" className="h-9 w-56" value={name} maxLength={60} placeholder="Guardar estos filtros como…" onChange={(event) => setName(event.target.value)} />
      <Button type="submit" size="sm" variant="outline" disabled={!name.trim()}>Guardar vista</Button>
    </form>}
  </div>;
}
