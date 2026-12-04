"use client";

import { Field } from "@/components/app-bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/app-helpers";
import { type AppUser, type AuditEvent } from "@/lib/app-types";
import { ROLES, ROLE_LABELS } from "@/lib/permissions";
import { Loader2, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

// Users, roles and audit screens (administrators only).
export function UsersPanel({
  users,
  loading,
  currentUserId,
  onNew,
  onEdit,
}: {
  users: AppUser[];
  loading: boolean;
  currentUserId: string;
  onNew: () => void;
  onEdit: (user: AppUser) => void;
}) {
  return (
    <section className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            Usuarios y roles
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Cuentas de acceso y permisos internos de cada persona.
          </p>
        </div>
        <Button onClick={onNew}>
          <Plus /> Agregar usuario
        </Button>
      </div>
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <strong>Importante:</strong> entregue la contraseña inicial de forma privada. El usuario podrá ingresar inmediatamente mientras su cuenta permanezca activa.
      </div>
      <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50">
              <TableHead>Persona</TableHead>
              <TableHead>Correo</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Actualizado</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="h-28 text-center text-slate-500"
                >
                  <Loader2 className="mx-auto size-5 animate-spin" />
                </TableCell>
              </TableRow>
            ) : users.length ? (
              users.map((user) => (
                <TableRow key={user.publicId}>
                  <TableCell className="font-semibold">
                    {user.name}
                    {user.publicId === currentUserId && (
                      <span className="ml-2 text-xs font-normal text-slate-400">
                        Usted
                      </span>
                    )}
                  </TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={
                        user.active
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-slate-200 bg-slate-50 text-slate-500"
                      }
                    >
                      {user.active ? "Activo" : "Desactivado"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-slate-500">
                    {user.updatedAt.slice(0, 16).replace("T", " ")}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onEdit(user)}
                    >
                      Editar
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="h-28 text-center text-slate-500"
                >
                  No existen usuarios registrados.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}


const AUDIT_LABELS: Record<string, string> = {
  USER_CREATED: "Usuario creado",
  USER_UPDATED: "Usuario actualizado",
  CLIENT_CREATED: "Cliente creado",
  CLIENT_UPDATED: "Cliente actualizado",
  CATALOG_CREATED: "Ítem creado",
  CATALOG_UPDATED: "Ítem actualizado",
  QUOTE_CREATED: "Cotización creada",
  QUOTE_LOCKED: "Cotización congelada",
  QUOTE_REVISION_CREATED: "Revisión creada",
  QUOTE_APPROVED: "Cotización aprobada",
  WORK_ORDER_CREATED: "Orden creada",
  WORK_ORDER_UPDATED: "Orden actualizada",
  QUOTE_PDF_GENERATED: "PDF de cotización",
  WORK_ORDER_PDF_GENERATED: "PDF de orden",
  BACKUP_IMPORTED: "Respaldo importado",
};


export function AuditPanel({
  events,
  loading,
}: {
  events: AuditEvent[];
  loading: boolean;
}) {
  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">
          Auditoría
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Quién realizó cada cambio sensible, cuándo y sobre qué registro.
        </p>
      </div>
      <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50">
              <TableHead>Fecha UTC</TableHead>
              <TableHead>Usuario</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>Acción</TableHead>
              <TableHead>Registro</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="h-28 text-center text-slate-500"
                >
                  <Loader2 className="mx-auto size-5 animate-spin" />
                </TableCell>
              </TableRow>
            ) : events.length ? (
              events.map((event) => (
                <TableRow key={event.publicId}>
                  <TableCell className="whitespace-nowrap text-xs text-slate-500">
                    {event.createdAt.slice(0, 19).replace("T", " ")}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{event.actorName}</div>
                    <div className="text-xs text-slate-500">
                      {event.actorEmail}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">
                      {ROLE_LABELS[event.actorRole] || event.actorRole}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-medium">
                    {AUDIT_LABELS[event.action] ||
                      event.action.replaceAll("_", " ")}
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{event.entityType}</div>
                    <div className="max-w-48 truncate font-mono text-[10px] text-slate-400">
                      {event.entityPublicId || "—"}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="h-28 text-center text-slate-500"
                >
                  La auditoría comenzará a registrar acciones con esta versión.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}


export function UserDialog({
  open,
  user,
  currentUserId,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  user: AppUser | null;
  currentUserId: string;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void | Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const isSelf = user?.publicId === currentUserId;
  const save = async (form: FormData) => {
    setSaving(true);
    try {
      const payload = user
        ? {
            publicId: user.publicId,
            name: String(form.get("name") || ""),
            role: isSelf ? user.role : String(form.get("role")),
            active: isSelf ? user.active : form.get("active") === "on",
          }
          : {
            name: String(form.get("name") || ""),
            email: String(form.get("email") || ""),
            role: String(form.get("role")),
            password: String(form.get("password") || ""),
          };
      await api("/api/users", {
        method: user ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      toast.success(
        user
          ? "Usuario actualizado."
          : "Usuario creado y listo para iniciar sesión.",
      );
      await onSaved();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No fue posible guardar el usuario.",
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{user ? "Editar usuario" : "Nuevo usuario"}</DialogTitle>
          <DialogDescription>
            El rol se valida en cada operación del servidor.
          </DialogDescription>
        </DialogHeader>
        <form action={save} className="space-y-4">
          <Field
            name="name"
            label="Nombre completo"
            defaultValue={user?.name || ""}
            required
          />
          {user ? (
            <div className="space-y-2">
              <Label>Correo autenticado</Label>
              <Input value={user.email} disabled />
            </div>
          ) : (
            <>
              <Field name="email" label="Correo electrónico" type="email" required />
              <Field name="password" label="Contraseña inicial" type="password" required minLength={10} maxLength={128} />
            </>
          )}
          <div className="space-y-2">
            <Label htmlFor="role">Rol</Label>
            <select
              id="role"
              name="role"
              defaultValue={user?.role || "technician"}
              disabled={isSelf}
              className="h-10 w-full rounded-md border bg-white px-3 text-sm disabled:bg-slate-100"
            >
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          </div>
          {user && (
            <label className="flex items-center gap-3 rounded-xl border p-3 text-sm">
              <input
                type="checkbox"
                name="active"
                defaultChecked={user.active}
                disabled={isSelf}
                className="size-4"
              />
              <span>
                <strong>Usuario activo</strong>
                <span className="block text-xs text-slate-500">
                  Al desactivarlo, las operaciones pendientes serán rechazadas
                  al sincronizar.
                </span>
              </span>
            </label>
          )}
          {isSelf && (
            <div className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600">
              Por seguridad, no puede cambiar ni desactivar su propio rol.
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} Guardar usuario
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

