"use client";

import { Loader2, LockKeyhole, type LucideIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Small presentational pieces shared by the main screen. They hold no business
// logic, which makes them the first safe cut when splitting the large app file.
export function LoadingState() {
  return (
    <div className="grid min-h-[65vh] place-items-center">
      <div className="flex items-center gap-3 text-sm text-slate-500">
        <Loader2 className="animate-spin text-amber-500" /> Preparando el
        espacio de trabajo…
      </div>
    </div>
  );
}


export function AccessDenied({ message }: { message: string }) {
  return (
    <div className="grid min-h-[65vh] place-items-center">
      <Card className="w-full max-w-lg border-red-200 shadow-sm">
        <CardHeader>
          <div className="mb-2 grid size-11 place-items-center rounded-xl bg-red-50 text-red-700">
            <LockKeyhole className="size-5" />
          </div>
          <CardTitle>Acceso no habilitado</CardTitle>
          <CardDescription>{message}</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-slate-600">
          Un administrador debe activar este correo en Usuarios y roles, además
          de autorizarlo en el acceso privado del sitio.
        </CardContent>
      </Card>
    </div>
  );
}


export function FlowStep({
  icon: Icon,
  label,
  active,
}: {
  icon: LucideIcon;
  label: string;
  active: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-semibold ${active ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "bg-slate-50 text-slate-400"}`}
    >
      <Icon className="size-4" />
      {label}
    </div>
  );
}

export function ActionButton({
  icon: Icon,
  title,
  note,
  working,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  note: string;
  working: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={working}
      className="flex items-start gap-3 rounded-xl border bg-white p-4 text-left transition hover:border-amber-300 hover:bg-amber-50 disabled:opacity-50"
    >
      {working ? (
        <Loader2 className="mt-0.5 size-5 animate-spin" />
      ) : (
        <Icon className="mt-0.5 size-5 text-amber-600" />
      )}
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-1 block text-xs text-slate-500">{note}</span>
      </span>
    </button>
  );
}


export function Field({
  name,
  label,
  type = "text",
  defaultValue = "",
  required = false,
  minLength,
  maxLength,
}: {
  name: string;
  label: string;
  type?: string;
  defaultValue?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        type={type}
        defaultValue={defaultValue}
        required={required}
        minLength={minLength}
        maxLength={maxLength}
        min={type === "number" ? 0 : undefined}
        step={type === "number" ? "any" : undefined}
      />
    </div>
  );
}

export function FieldControlled({
  label,
  value,
  onChange,
  placeholder,
  disabled = false,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  type?: "text" | "number" | "date" | "email";
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        type={type}
      />
    </div>
  );
}

export function SelectField({
  name,
  label,
  options,
  defaultValue,
}: {
  name: string;
  label: string;
  options: string[];
  defaultValue?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <select
        id={name}
        name={name}
        defaultValue={defaultValue}
        className="h-9 w-full rounded-md border bg-white px-3 text-sm"
      >
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </div>
  );
}

export function Metric({
  label,
  value,
  negative,
}: {
  label: string;
  value: string;
  negative?: boolean;
}) {
  return (
    <div className="rounded-xl border border-blue-100 bg-blue-50 p-3">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </div>
      <div
        className={`mt-1 text-sm font-bold ${negative ? "text-red-600" : "text-blue-900"}`}
      >
        {value}
      </div>
    </div>
  );
}


export function ExecutionMetric({ label, value, icon: Icon }: { label: string; value: string; icon: LucideIcon }) {
  return <div className="flex items-center justify-between rounded-xl border bg-white p-3"><div><div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</div><div className="mt-1 text-xl font-bold text-slate-950">{value}</div></div><Icon className="size-5 text-amber-600" /></div>;
}

