import { isValidChileRut, normalizeChileRut } from "./clients";

export const CLIENT_IMPORT_COLUMNS = ["nombre", "rut", "contacto", "correo", "telefono", "direccion"] as const;
export type ClientImportRow = { row: number; name: string; taxId: string; contactName: string; email: string; phone: string; address: string; errors: string[]; duplicate: boolean };

const strip = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const ALIASES: Record<string, (typeof CLIENT_IMPORT_COLUMNS)[number]> = { nombre: "nombre", "razon social": "nombre", cliente: "nombre", rut: "rut", contacto: "contacto", correo: "correo", email: "correo", telefono: "telefono", fono: "telefono", direccion: "direccion" };

export function clientImportTemplateCsv() {
  const rows = [CLIENT_IMPORT_COLUMNS as readonly string[], ["Empresa Ejemplo SpA", "76.123.456-0", "Ana Pérez", "ana@ejemplo.cl", "+56 9 1234 5678", "Av. Principal 123"]];
  return "\uFEFF" + rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(";")).join("\r\n");
}

export function previewClientImport(table: string[][], existing: { taxId: string; name: string }[]): ClientImportRow[] {
  if (table.length < 2) throw new Error("El archivo no tiene filas de clientes.");
  if (table.length > 301) throw new Error("Use un máximo de 300 clientes por archivo.");
  const headers = table[0].map((header) => ALIASES[strip(header)]);
  if (!headers.includes("nombre")) throw new Error("Falta la columna «nombre». Use la plantilla.");
  const knownRuts = new Set(existing.map((item) => normalizeChileRut(item.taxId)).filter(Boolean));
  const knownNames = new Set(existing.map((item) => strip(item.name)));
  const seen = new Set<string>();
  return table.slice(1).map((values, index) => {
    const pick = (column: (typeof CLIENT_IMPORT_COLUMNS)[number]) => (values[headers.indexOf(column)] ?? "").trim();
    const name = pick("nombre"), taxId = normalizeChileRut(pick("rut")), email = pick("correo");
    const errors: string[] = [];
    if (name.length < 2) errors.push("Falta el nombre.");
    if (taxId && !isValidChileRut(taxId)) errors.push("El RUT no es válido.");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("El correo no es válido.");
    const key = taxId || strip(name);
    const duplicate = (taxId ? knownRuts.has(taxId) : knownNames.has(strip(name))) || seen.has(key);
    seen.add(key);
    return { row: index + 2, name, taxId, contactName: pick("contacto"), email, phone: pick("telefono"), address: pick("direccion"), errors, duplicate };
  });
}
