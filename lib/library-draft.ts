// Helpers to turn a line typed by hand into a reusable library item.
export const MANUAL_CODE_PREFIX = "MAN-";

// Next free code such as MAN-001 for items created from a quote.
export function nextManualCode(existingCodes: string[]) {
  let highest = 0;
  for (const code of existingCodes) {
    const match = /^MAN-(\d+)$/i.exec(code.trim());
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `${MANUAL_CODE_PREFIX}${String(highest + 1).padStart(3, "0")}`;
}

export type LibraryDraft = { name: string; detail: string; unit: string; unitCost: number; unitPrice: number; supplier?: string };

// A library item with the same name and unit means the line is probably already saved.
export function findSimilarLibraryItem<T extends { name: string; unit: string; currency: string }>(items: T[], draft: Pick<LibraryDraft, "name" | "unit">, currency: string) {
  const key = (value: string) => value.trim().normalize("NFKC").toLocaleLowerCase("es-CL");
  return items.find((item) => item.currency === currency && key(item.name) === key(draft.name) && key(item.unit) === key(draft.unit));
}
