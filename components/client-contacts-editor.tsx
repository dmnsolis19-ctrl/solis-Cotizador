"use client";

import { Plus, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ClientContact } from "@/lib/client-contacts";

export function newContact(): ClientContact {
  return { id: crypto.randomUUID(), name: "", role: "", email: "", phone: "", active: true };
}

// Extra people of the same company. The primary contact is edited in the main
// form; every person added here can be chosen when a quote is created.
export function ClientContactsEditor({ contacts, onChange }: { contacts: ClientContact[]; onChange: (contacts: ClientContact[]) => void }) {
  const update = (id: string, changes: Partial<ClientContact>) => onChange(contacts.map((contact) => contact.id === id ? { ...contact, ...changes } : contact));
  return <fieldset className="space-y-3 rounded-xl border bg-slate-50 p-3">
    <legend className="px-1 text-sm font-semibold">Otras personas de contacto</legend>
    <p className="text-xs text-slate-500">Agregue a cada persona de esta empresa. Al crear una cotización podrá elegir con quién se trabaja.</p>
    {!contacts.length && <p className="rounded-lg border border-dashed bg-white p-3 text-center text-xs text-slate-500">Sin contactos adicionales. El contacto principal está en el formulario de arriba.</p>}
    {contacts.map((contact, index) => <div key={contact.id} className={`grid gap-2 rounded-lg border p-3 sm:grid-cols-2 ${contact.active === false ? "border-dashed bg-slate-100 opacity-80" : "bg-white"}`}>
      <label className="space-y-1 text-xs font-medium">Nombre<Input aria-label={`Nombre del contacto ${index + 1}`} value={contact.name} maxLength={180} onChange={(event) => update(contact.id, { name: event.target.value })} /></label>
      <label className="space-y-1 text-xs font-medium">Cargo<Input aria-label={`Cargo del contacto ${index + 1}`} value={contact.role} maxLength={120} placeholder="Ej.: Jefe de mantención" onChange={(event) => update(contact.id, { role: event.target.value })} /></label>
      <label className="space-y-1 text-xs font-medium">Correo<Input aria-label={`Correo del contacto ${index + 1}`} type="email" value={contact.email} maxLength={254} onChange={(event) => update(contact.id, { email: event.target.value })} /></label>
      <label className="space-y-1 text-xs font-medium">Teléfono<Input aria-label={`Teléfono del contacto ${index + 1}`} type="tel" value={contact.phone} maxLength={60} onChange={(event) => update(contact.id, { phone: event.target.value })} /></label>
      <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={contact.active !== false} onChange={(event) => update(contact.id, { active: event.target.checked })} />Sigue trabajando allí{contact.active === false ? <span className="text-slate-500">· no aparecerá al cotizar</span> : null}</label>
        <Button type="button" size="sm" variant="ghost" aria-label={`Quitar contacto ${contact.name || index + 1}`} onClick={() => onChange(contacts.filter((item) => item.id !== contact.id))}><Trash2 /> Quitar</Button>
      </div>
    </div>)}
    <Button type="button" size="sm" variant="outline" disabled={contacts.length >= 25} onClick={() => onChange([...contacts, newContact()])}>{contacts.length ? <Plus /> : <UserRound />} Agregar persona de contacto</Button>
  </fieldset>;
}
