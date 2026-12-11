import { rowKey } from "./offer-compare";

type Row = { code: string; description: string; specification: string; brand: string; unit: string };
export type OfferImportResult = { prices: Record<string, string>; matched: number; unmatched: string[]; total: number };

const norm = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const PRICE = ["precio unitario", "precio unit", "p unitario", "p unit", "valor unitario", "precio neto", "precio", "valor", "neto", "unitario"];
const DESCRIPTION = ["descripcion", "material", "detalle", "articulo", "producto", "item", "nombre"];
const CODE = ["codigo", "cod", "sku", "referencia"];

// Número escrito a la chilena o a la inglesa: «$ 1.234,50», «1234.5», «1.234» (miles).
export function parsePrice(value: string): number | null {
  let text = String(value ?? "").replace(/[^\d.,-]/g, "");
  if (!text || text === "-") return null;
  if (text.includes(".") && text.includes(",")) text = text.replace(/\./g, "").replace(",", ".");
  else if (text.includes(",")) text = text.replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, "");
  const number = Number(text);
  return Number.isFinite(number) && number > 0 ? number : null;
}

const findColumn = (headers: string[], names: string[]) => {
  for (const name of names) { const exact = headers.findIndex((header) => header === name); if (exact >= 0) return exact; }
  for (const name of names) { const partial = headers.findIndex((header) => header.includes(name)); if (partial >= 0) return partial; }
  return -1;
};

// Lee el archivo del proveedor (primera fila = encabezados) y asocia cada precio a una fila de la lista:
// primero por código exacto, luego por descripción igual y, al final, por descripción contenida (mínimo 5 letras).
export function matchOfferFile(table: string[][], rows: Row[]): OfferImportResult {
  if (table.length < 2) throw new Error("El archivo no tiene filas de precios.");
  if (table.length > 501) throw new Error("Use un máximo de 500 filas.");
  const headers = table[0].map(norm);
  const priceCol = findColumn(headers, PRICE), descCol = findColumn(headers, DESCRIPTION), codeCol = findColumn(headers, CODE);
  if (priceCol < 0) throw new Error("No encontré la columna de precio. Use un encabezado como «Precio unitario».");
  if (descCol < 0 && codeCol < 0) throw new Error("Falta la columna de descripción o de código para saber a qué artículo corresponde cada precio.");
  const prices: Record<string, string> = {};
  const used = new Set<number>();
  for (const [index, line] of table.slice(1).entries()) {
    const price = parsePrice(line[priceCol]);
    if (price === null) continue;
    const code = codeCol >= 0 ? norm(line[codeCol]) : "", desc = descCol >= 0 ? norm(line[descCol]) : "";
    let found = code ? rows.findIndex((row, i) => !used.has(i) && norm(row.code) === code) : -1;
    if (found < 0 && desc) found = rows.findIndex((row, i) => !used.has(i) && norm(row.description) === desc);
    if (found < 0 && desc.length >= 5) found = rows.findIndex((row, i) => { const d = norm(row.description); return !used.has(i) && d.length >= 5 && (desc.includes(d) || d.includes(desc)); });
    if (found >= 0) { used.add(found); prices[rowKey(rows[found])] = String(price); } else void index;
  }
  const unmatched = rows.filter((_, i) => !used.has(i)).map((row) => row.description);
  return { prices, matched: used.size, unmatched, total: rows.length };
}
