import { EMPTY_QUOTE_FILTERS, type QuoteFilters } from "@/lib/commercial-overview";

// Named filter combinations for the quotes list, kept on the device.
export type SavedView = { id: string; name: string; filters: QuoteFilters };
export const SAVED_VIEWS_KEY = "solis.quote-views.v1";
export const MAX_SAVED_VIEWS = 12;

// Ready-made views that need no setup. They use the same filters as the panel.
export const BUILT_IN_VIEWS: SavedView[] = [
  { id: "built-in:expiring", name: "Por vencer", filters: { ...EMPTY_QUOTE_FILTERS, status: "Enviada", validity: "expiring", sort: "expiry" } },
  { id: "built-in:expired", name: "Vencidas", filters: { ...EMPTY_QUOTE_FILTERS, status: "Enviada", validity: "expired", sort: "expiry" } },
  { id: "built-in:drafts", name: "Borradores", filters: { ...EMPTY_QUOTE_FILTERS, status: "Borrador" } },
];

const text = (value: unknown, max: number) => typeof value === "string" ? value.slice(0, max) : "";
function cleanFilters(value: unknown): QuoteFilters {
  const raw = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const sort = ["recent", "oldest", "amount", "expiry"].includes(String(raw.sort)) ? raw.sort as QuoteFilters["sort"] : "recent";
  return { status: text(raw.status, 40), currency: text(raw.currency, 8), clientId: text(raw.clientId, 120), validity: text(raw.validity, 20), from: text(raw.from, 10), to: text(raw.to, 10), sort, history: raw.history === true };
}

// Anything stored by hand or by an older build is validated; garbage is dropped.
export function parseSavedViews(raw: string | null): SavedView[] {
  try {
    const list = JSON.parse(raw || "[]");
    if (!Array.isArray(list)) return [];
    return list.filter((item) => item && typeof item.id === "string" && typeof item.name === "string" && item.name.trim())
      .slice(0, MAX_SAVED_VIEWS).map((item) => ({ id: item.id.slice(0, 80), name: item.name.trim().slice(0, 60), filters: cleanFilters(item.filters) }));
  } catch { return []; }
}

// Saving with an existing name replaces that view instead of duplicating it.
export function addSavedView(views: SavedView[], name: string, filters: QuoteFilters, id = crypto.randomUUID()): SavedView[] {
  const clean = name.trim().slice(0, 60);
  if (!clean) return views;
  const others = views.filter((view) => view.name.toLocaleLowerCase("es-CL") !== clean.toLocaleLowerCase("es-CL"));
  return [...others, { id, name: clean, filters: cleanFilters(filters) }].slice(-MAX_SAVED_VIEWS);
}
export const removeSavedView = (views: SavedView[], id: string) => views.filter((view) => view.id !== id);
