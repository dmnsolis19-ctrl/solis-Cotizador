import { businessDate } from "@/lib/dates";
import type { WorkOrder } from "@/lib/app-types";

// Formatting and request helpers used across the main screen.
export const today = () => businessDate();
export const numberValue = (value: unknown, fallback: number) =>
  Number.isFinite(Number(value)) ? Number(value) : fallback;
export const money = (value: unknown, currency = "CLP") =>
  new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "CLP" ? 0 : 2,
  }).format(Number(value || 0));
export const statusClass = (status: string) =>
  status === "Aprobada" || status === "Completada" || status === "Entregada"
    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
    : status === "Enviada" || status === "En ejecución" || status === "Reservada"
      ? "bg-blue-50 text-blue-700 border-blue-200"
      : status === "Rechazada" || status === "Cancelada"
        ? "bg-red-50 text-red-700 border-red-200"
        : "bg-amber-50 text-amber-700 border-amber-200";
export const priorityClass = (priority: WorkOrder["priority"]) =>
  priority === "Urgente"
    ? "bg-red-50 text-red-700 border-red-200"
    : priority === "Alta"
      ? "bg-orange-50 text-orange-700 border-orange-200"
      : priority === "Baja"
        ? "bg-slate-50 text-slate-600 border-slate-200"
        : "bg-blue-50 text-blue-700 border-blue-200";

export async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(20000),
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers ?? {}),
    },
  });
  const body = (await response.json()) as T & { error?: string };
  if (!response.ok)
    throw Object.assign(
      new Error(body.error || "La operación no pudo completarse."),
      { status: response.status },
    );
  return body;
}

export async function apiForm<T>(url: string, form: FormData): Promise<T> {
  const response = await fetch(url, { method: "POST", body: form });
  const body = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(body.error || "La carga no pudo completarse.");
  return body;
}

