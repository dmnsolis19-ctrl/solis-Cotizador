"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { money, priorityClass, statusClass } from "@/lib/app-helpers";
import { type CatalogItem, type Client, type Quote, type WorkOrder } from "@/lib/app-types";
import { isOrderOverdue } from "@/lib/work-orders";
import { LockKeyhole, PenLine } from "lucide-react";

// Read-only record tables used by several sections.
export function QuotesTable({
  quotes,
  compact = false,
  onManage,
  onEdit,
}: {
  quotes: Quote[];
  compact?: boolean;
  onManage?: (quote: Quote) => void;
  onEdit?: (quote: Quote) => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border bg-white">
      <Table className="mobile-card-table">
        <TableHeader>
          <TableRow className="bg-slate-50">
            <TableHead>Número</TableHead>
            <TableHead>Cliente / proyecto</TableHead>
            <TableHead>Estado</TableHead>
            {!compact && <TableHead className="text-right">Margen</TableHead>}
            <TableHead className="text-right">Total</TableHead>
            {(!compact || onManage || onEdit) && <TableHead />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {quotes.length ? (
            quotes.map((q) => (
              <TableRow key={q.publicId}>
                <TableCell data-label="Cotización">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {q.number}
                    </span>
                    {q.locked && (
                      <LockKeyhole className="size-3.5 text-slate-400" />
                    )}
                  </div>
                  <div className="text-xs text-slate-400">
                    {q.issueDate}
                    {q.revision
                      ? ` · R${String(q.revision).padStart(2, "0")}`
                      : ""}
                  </div>
                </TableCell>
                <TableCell data-label="Descripción">
                  <div className="font-medium">{q.clientName}</div>
                  <div className="max-w-[260px] truncate text-xs text-slate-500">
                    {q.project}
                  </div>
                </TableCell>
                <TableCell data-label="Estado">
                  <Badge variant="outline" className={statusClass(q.status)}>
                    {q.status}
                  </Badge>
                </TableCell>
                {!compact && (
                  <TableCell data-label="Margen"
                    className={`text-right font-semibold ${Number(q.marginPercent) < 0 ? "text-red-600" : "text-slate-700"}`}
                  >
                    {Number(q.marginPercent).toFixed(1)}%
                  </TableCell>
                )}
                <TableCell data-label="Total" className="text-right font-semibold">
                  {money(q.total, q.currency)}
                </TableCell>
                {(!compact || onManage || onEdit) && (
                  <TableCell data-label="Acciones" className="text-right">
                    <div className="flex justify-end gap-2">
                      {onEdit && !q.locked && q.status === "Borrador" && (
                        <Button variant="outline" size="sm" onClick={() => onEdit(q)}>
                          <PenLine /> Editar
                        </Button>
                      )}
                      {onManage && (
                        <Button variant="outline" size="sm" onClick={() => onManage(q)}>
                          Gestionar
                        </Button>
                      )}
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell
                colSpan={6}
                className="h-28 text-center text-slate-500"
              >
                Aún no hay cotizaciones.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

export function ClientsTable({ clients, onEdit, onDelete, onHistory }: { clients: Client[]; onEdit?: (client: Client) => void; onHistory?: (client: Client) => void; onDelete?: (client: Client) => void }) {
  return (
    <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
      <Table className="mobile-card-table">
        <TableHeader>
          <TableRow className="bg-slate-50">
            <TableHead>Cliente</TableHead>
            <TableHead>RUT</TableHead>
            <TableHead>Contacto</TableHead>
            <TableHead>Correo</TableHead>
            <TableHead>Teléfono</TableHead>
            {(onEdit || onHistory) && <TableHead className="text-right">Acciones</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {clients.length ? (
            clients.map((c) => (
              <TableRow key={c.publicId}>
                <TableCell data-label="Cliente" className="font-semibold">{c.name}</TableCell>
                <TableCell data-label="RUT">{c.taxId || "—"}</TableCell>
                <TableCell data-label="Contacto">{c.contactName || "—"}{c.contacts?.length ? <span className="ml-1 text-xs text-slate-500">+{c.contacts.length} más</span> : null}</TableCell>
                <TableCell data-label="Correo">{c.email || "—"}</TableCell>
                <TableCell data-label="Teléfono">{c.phone || "—"}</TableCell>
                {(onEdit || onHistory) && (
                  <TableCell data-label="Acciones" className="text-right"><div className="flex flex-wrap justify-end gap-2">
                    {onHistory && <Button variant="ghost" size="sm" onClick={() => onHistory(c)}>Historial</Button>}
                    {onEdit && <Button variant="outline" size="sm" onClick={() => onEdit(c)}>
                      <PenLine /> Editar
                    </Button>}
                    {onDelete && <Button size="sm" variant="ghost" className="text-red-700" onClick={() => onDelete(c)}>Eliminar</Button>}
                    </div></TableCell>
                )}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell
                colSpan={onEdit || onHistory ? 6 : 5}
                className="h-28 text-center text-slate-500"
              >
                Agregue su primer cliente o importe el respaldo v1.9.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

export function CatalogTable({ items, onEdit }: { items: CatalogItem[]; onEdit?: (item: CatalogItem) => void }) {
  return (
    <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
      <Table className="mobile-card-table">
        <TableHeader>
          <TableRow className="bg-slate-50">
            <TableHead>Código</TableHead>
            <TableHead>Descripción</TableHead>
            <TableHead>Tipo</TableHead>
            <TableHead>Unidad</TableHead>
            <TableHead className="text-right">Costo interno</TableHead>
            <TableHead className="text-right">Precio venta</TableHead>
            {onEdit && <TableHead />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length ? (
            items.map((i) => (
              <TableRow key={i.publicId}>
                <TableCell data-label="Código" className="font-mono text-xs font-semibold">
                  {i.code}
                </TableCell>
                <TableCell data-label="Descripción">
                  <div className="font-medium">{i.name}</div>
                  <div className="text-xs text-slate-500">
                    {i.category}
                    {i.supplier ? ` · ${i.supplier}` : ""}
                  </div>
                </TableCell>
                <TableCell data-label="Tipo">
                  <Badge variant="secondary">{i.type}</Badge>
                </TableCell>
                <TableCell data-label="Unidad">{i.unit}</TableCell>
                <TableCell data-label="Costo interno neto" className="bg-blue-50/60 text-right font-medium text-blue-800">
                  {money(i.unitCost, i.currency)}
                </TableCell>
                <TableCell data-label="Precio venta neto" className="text-right font-semibold">
                  {money(i.unitPrice, i.currency)}
                </TableCell>
                {onEdit && <TableCell data-label="Acciones" className="text-right"><Button size="sm" variant="outline" onClick={() => onEdit(i)}><PenLine />Editar</Button></TableCell>}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell
                colSpan={onEdit ? 7 : 6}
                className="h-28 text-center text-slate-500"
              >
                La biblioteca está vacía.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

export function OrdersTable({
  orders,
  onManage,
}: {
  orders: WorkOrder[];
  onManage?: (order: WorkOrder) => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
      <Table>
        <TableHeader>
          <TableRow className="bg-slate-50">
            <TableHead>Orden</TableHead>
            <TableHead>Cliente / proyecto</TableHead>
            <TableHead>Responsable</TableHead>
            <TableHead>Prioridad</TableHead>
            <TableHead>Compromiso</TableHead>
            <TableHead>Estado</TableHead>
            {onManage && <TableHead />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {orders.length ? (
            orders.map((o) => (
              <TableRow key={o.publicId}>
                <TableCell>
                  <div className="font-semibold">{o.number}</div>
                  <div className="text-xs text-slate-400">
                    {o.createdDate || "—"}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="font-medium">{o.clientName}</div>
                  <div className="text-xs text-slate-500">{o.project}</div>
                </TableCell>
                <TableCell>{o.responsible || "Sin asignar"}</TableCell>
                <TableCell>
                  <Badge variant="outline" className={priorityClass(o.priority || "Normal")}>
                    {o.priority || "Normal"}
                  </Badge>
                </TableCell>
                <TableCell className={isOrderOverdue(o.dueDate, o.status) ? "text-xs font-semibold text-red-700" : "text-xs"}>
                  {o.dueDate || o.plannedEnd || "Sin fecha"}
                  {isOrderOverdue(o.dueDate, o.status) && <div>Vencida</div>}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className={statusClass(o.status)}>
                    {o.status}
                  </Badge>
                </TableCell>
                {onManage && (
                  <TableCell className="text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onManage(o)}
                    >
                      Gestionar
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell
                colSpan={7}
                className="h-28 text-center text-slate-500"
              >
                No hay trabajos asignados en esta bandeja.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

