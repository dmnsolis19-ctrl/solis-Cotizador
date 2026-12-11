"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Settings2, BarChart3, Bell, BellRing, CircleDollarSign, Cloud, CloudOff, FilePlus2, HardHat, LibraryBig, ListChecks, LogOut, Menu, Warehouse, Plus, RefreshCw, ScrollText, Search, UserCog, Users, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

import { Button } from "@/components/ui/button";


import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";


import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";

import { Toaster } from "@/components/ui/sonner";

import { cacheResource, activateOfflineScope, clearOfflineSessionData, discardOperation, flushOfflineQueue, getQueueStatus, listOperations, loadDashboardSnapshot, migrateLegacyQuoteDraft, retryOperation, saveDashboardSnapshot, type QueueStatus, type StoredOperation } from "@/lib/offline-queue";

import { calculateQuote, type QuoteLine } from "@/lib/pricing";
import { cachedQuoteDetail } from "@/lib/offline-records";


import { CatalogImportPanel } from "@/components/catalog-import-panel";
import { ClientHistoryDialog } from "@/components/client-history-dialog";
import { CommandPalette } from "@/components/command-palette";
import { ClientImportDialog } from "@/components/client-import-dialog";
import { CatalogBundlesPanel } from "@/components/catalog-bundles-panel";
import { MetalconPanel } from "@/components/metalcon-panel";
import { LaborPanel } from "@/components/labor-panel";

import { PriceReferencePanel } from "@/components/price-reference-panel";
import { CompanySettingsPanel } from "@/components/company-settings-panel";
import { APP_VERSION } from "@/lib/app-version";
import { matchesCommercialSearch } from "@/lib/commercial-overview";
import { QuoteWorkspace } from "@/components/quote-workspace";

import { RecycleBin, type ArchiveTarget } from "@/components/recycle-bin";

import { composeQuoteLines, materialGroupsSchema } from "@/lib/material-groups";



import { LoadingState, AccessDenied } from "@/components/app-bits";
import { Client, CatalogItem, Quote, WorkOrder, UserNotification, AppUser, AuditEvent, DashboardData, Section } from "@/lib/app-types";
import { today, numberValue, api } from "@/lib/app-helpers";
import { UsersPanel, AuditPanel, UserDialog } from "@/components/admin-panels";
import { ClientsTable, CatalogTable, OrdersTable } from "@/components/record-tables";
import { OrderDialog } from "@/components/order-panels";
import { BillingPanel, ProfitabilityPanel, InventoryPanel } from "@/components/finance-panels";
import { Dashboard, ClientDialog, CatalogDialog, QueueDialog, QuoteFlowDialog } from "@/components/record-dialogs";
import { QuoteDialog } from "@/components/quote-dialog";

import { QuoteTemplatesPanel } from "@/components/quote-template-controls";


import { type ClientContact } from "@/lib/client-contacts";



import { isOrderOverdue } from "@/lib/work-orders";


import {
  ROLE_LABELS,
  type Permission,
} from "@/lib/permissions";

const EMPTY_DATA: DashboardData = {
  company: {},
  economicSettings: {},
  clients: [],
  catalogItems: [],
  quotes: [],
  workOrders: [],
  quoteEvents: [],
  sourceSchemaVersion: 0,
  settingsUpdatedAt: "",
  session: {
    user: { publicId: "", email: "", name: "", role: "technician" },
    permissions: [
      "dashboard.view",
      "orders.read",
      "orders.write",
      "orders.execute",
      "inventory.read",
      "documents.order",
      "notifications.read",
    ],
  },
};
function overlayPendingOperations(
  base: DashboardData,
  operations: StoredOperation[],
): DashboardData {
  const next: DashboardData = {
    ...base,
    clients: [...base.clients],
    catalogItems: [...base.catalogItems],
    quotes: [...base.quotes],
    workOrders: [...base.workOrders],
  };
  for (const operation of operations) {
    const payload = operation.payload as Record<string, unknown>;
    if (operation.type === "client.create" || operation.type === "client.update") {
      const client: Client = {
        publicId: String(payload.publicId),
        name: String(payload.name || "Cliente pendiente"),
        taxId: String(payload.taxId || ""),
        contactName: String(payload.contactName || ""),
        email: String(payload.email || ""),
        phone: String(payload.phone || ""),
        address: String(payload.address || ""),
        contacts: Array.isArray(payload.contacts) ? (payload.contacts as ClientContact[]) : undefined,
        updatedAt: String(payload.expectedUpdatedAt || operation.createdAt),
      };
      next.clients = [
        ...next.clients.filter((item) => item.publicId !== client.publicId),
        client,
      ];
    } else if (operation.type === "catalog.create") {
      const item: CatalogItem = {
        publicId: String(payload.publicId),
        code: String(payload.code || "PEND"),
        type: String(payload.type || "Material"),
        category: String(payload.category || "General"),
        name: String(payload.name || "Ítem pendiente"),
        description: String(payload.description || ""),
        unit: String(payload.unit || "un"),
        unitCost: String(payload.unitCost || 0),
        unitPrice: String(payload.unitPrice || 0),
        currency: String(payload.currency || "CLP"),
        supplier: String(payload.supplier || ""),
      };
      next.catalogItems = [
        ...next.catalogItems.filter(
          (entry) => entry.publicId !== item.publicId,
        ),
        item,
      ];
    } else if (operation.type === "quote.create" || operation.type === "quote.update") {
      const lines = Array.isArray(payload.items)
        ? (payload.items as QuoteLine[])
        : [];
      const economic = {
        overheadPercent: numberValue(payload.overheadPercent, 10),
        contingencyPercent: numberValue(payload.contingencyPercent, 5),
        targetMarginPercent: numberValue(payload.targetMarginPercent, 25),
        discountPercent: numberValue(payload.discountPercent, 0),
        taxPercent: numberValue(payload.taxPercent, 19),
        roundingMultiple: numberValue(payload.roundingMultiple, 1000),
      };
      const groups = materialGroupsSchema.safeParse(payload.materialGroups || []);
      const composed = composeQuoteLines(lines, groups.success ? groups.data : [], economic);
      const calculated = calculateQuote(composed, economic);
      const publicId = String(payload.publicId);
      const existingQuote = next.quotes.find((entry) => entry.publicId === publicId);
      const quote: Quote = {
        publicId,
        number: existingQuote?.number || `Pendiente · ${publicId.slice(0, 8)}`,
        rootPublicId: existingQuote?.rootPublicId || publicId,
        parentPublicId: existingQuote?.parentPublicId || "",
        clientPublicId: String(payload.clientPublicId || existingQuote?.clientPublicId || ""),
        clientName: String(payload.clientName || "Cliente"),
        project: String(payload.project || "Proyecto"),
        issueDate: String(payload.issueDate || today()),
        status: "Pendiente de sincronizar",
        currency: String(payload.currency || "CLP"),
        total: String(calculated.total),
        netSubtotal: String(calculated.netSubtotal),
        internalCost: String(calculated.internalCost),
        estimatedProfit: String(calculated.estimatedProfit),
        marginPercent: String(calculated.marginPercent),
        revision: existingQuote?.revision || 0,
        locked: false,
        lockedAt: "",
        approvedAt: "",
        approvedBy: "",
        approvalNotes: "",
        updatedAt: String(payload.expectedUpdatedAt || existingQuote?.updatedAt || operation.createdAt),
        payloadJson: JSON.stringify(payload),
      };
      next.quotes = [
        quote,
        ...next.quotes.filter((entry) => entry.publicId !== publicId),
      ];
    } else if (operation.type === "order.update") {
      next.workOrders = next.workOrders.map((order) =>
        order.publicId === payload.publicId
          ? {
              ...order,
              responsible: String(payload.responsible || ""),
              status: String(payload.status || order.status),
              plannedStart: String(payload.plannedStart || ""),
              plannedEnd: String(payload.plannedEnd || ""),
              notes: String(payload.notes || ""),
            }
          : order,
      );
    }
  }
  return next;
}

export default function CotizadorApp() {
  const [data, setData] = useState<DashboardData>(EMPTY_DATA);
  const [section, setSection] = useState<Section>("dashboard");
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(true);
  const [query, setQuery] = useState("");
  const [clientOpen, setClientOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [historyClient, setHistoryClient] = useState<Client | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ArchiveTarget | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [editingCatalog, setEditingCatalog] = useState<CatalogItem | null>(null);
  const [bundlesRevision, setBundlesRevision] = useState(0);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [editingQuote, setEditingQuote] = useState<Quote | null>(null);
  const [templateToUse, setTemplateToUse] = useState("");
  const [copyFromId, setCopyFromId] = useState("");
  const [templatesVersion, setTemplatesVersion] = useState(0);
  const handleQuoteOpenChange = useCallback((open: boolean) => {
    setQuoteOpen(open);
    if (!open) { setEditingQuote(null); setTemplateToUse(""); setCopyFromId(""); }
  }, []);
  const [selectedQuote, setSelectedQuote] = useState<Quote | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<WorkOrder | null>(null);
  const [usersData, setUsersData] = useState<AppUser[]>([]);
  const [assignableUsers, setAssignableUsers] = useState<AppUser[]>([]);
  const [auditData, setAuditData] = useState<AuditEvent[]>([]);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<AppUser | null>(null);
  const [adminLoading, setAdminLoading] = useState(false);
  const [accessError, setAccessError] = useState("");
  const [importing, setImporting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [queueStatus, setQueueStatus] = useState<QueueStatus>({
    pending: 0,
    failed: 0,
  });
  const [queueOpen, setQueueOpen] = useState(false);
  const [queueOperations, setQueueOperations] = useState<StoredOperation[]>([]);
  const syncingRef = useRef(false);
  const importRef = useRef<HTMLInputElement>(null);
  const can = useCallback(
    (permission: Permission) => data.session.permissions.includes(permission),
    [data.session.permissions],
  );

  const requestArchive = async (target: ArchiveTarget) => {
    if (!online) { toast.error("Conéctese para enviar registros a la papelera."); return; }
    try {
      const operations = await listOperations();
      if (operations.some(operation => operation.type.startsWith(`${target.kind}.`) && operation.payload.publicId === target.publicId)) {
        toast.error("Sincronice o resuelva primero los cambios pendientes de este registro.");
        return;
      }
      setArchiveTarget(target);
    } catch { toast.error("No fue posible comprobar los cambios pendientes. Reintente antes de eliminar."); }
  };

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const serverData = await api<DashboardData>("/api/dashboard");
      await activateOfflineScope(serverData.session.user.publicId);
      await migrateLegacyQuoteDraft();
      const operations = await listOperations();
      setData(overlayPendingOperations(serverData, operations));
      await saveDashboardSnapshot(serverData.session.user.publicId, serverData).catch(() => undefined);
      await Promise.all(serverData.quotes.filter((quote) => !quote.locked).map(async (quote) => {
        try { const detail = cachedQuoteDetail(quote); if (detail) await cacheResource(`/api/quotes?publicId=${encodeURIComponent(quote.publicId)}`, detail); } catch { /* Older imports may require opening the quote once online. */ }
      }));
      if (serverData.session.permissions.includes("notifications.read")) {
        const notificationData = await api<{ notifications: UserNotification[]; unreadCount: number }>("/api/notifications").catch(() => null);
        if (notificationData) {
          setNotifications(notificationData.notifications);
          setUnreadNotifications(notificationData.unreadCount);
        }
      }
      setOnline(navigator.onLine);
      setAccessError("");
    } catch (error) {
      const [snapshot, operations] = await Promise.all([
        loadDashboardSnapshot<DashboardData>().catch(() => null),
        listOperations().catch(() => []),
      ]);
      setData((current) => overlayPendingOperations(snapshot || current, operations));
      setOnline(navigator.onLine);
      const status = Number((error as { status?: number })?.status || 0);
      if (status === 401 || status === 403)
        setAccessError(
          error instanceof Error ? error.message : "Acceso denegado.",
        );
      toast.error(
        error instanceof Error
          ? error.message
          : "Sin conexión con el servidor.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    const status = await getQueueStatus().catch(() => ({ pending: 0, failed: 0 }));
    if (status.pending) {
      toast.error("Sincronice o descarte los cambios pendientes antes de cerrar sesión.");
      return;
    }
    await fetch("/api/auth", { method: "DELETE" });
    await clearOfflineSessionData();
    navigator.serviceWorker?.controller?.postMessage({ type: "SOLIS_CLEAR_PRIVATE_CACHE" });
    window.location.replace("/login");
  }, []);

  const refreshAssignableUsers = useCallback(async () => {
    try {
      setAssignableUsers((await api<{ users: AppUser[] }>("/api/assignable-users")).users);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible cargar los responsables.");
    }
  }, []);

  useEffect(() => {
    if (!selectedOrder || !can("orders.assign") || !navigator.onLine) return;
    const timer = window.setTimeout(() => void refreshAssignableUsers(), 0);
    return () => window.clearTimeout(timer);
  }, [selectedOrder, can, refreshAssignableUsers]);

  const markNotificationsRead = useCallback(async (publicId?: string) => {
    try {
      await api("/api/notifications", {
        method: "PATCH",
        body: JSON.stringify(publicId ? { publicId } : { markAll: true }),
      });
      setNotifications((current) => current.map((item) =>
        !publicId || item.publicId === publicId ? { ...item, readAt: item.readAt || new Date().toISOString() } : item,
      ));
      setUnreadNotifications((current) => publicId ? Math.max(0, current - 1) : 0);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No fue posible actualizar las notificaciones.");
    }
  }, []);

  const updateQueueStatus = useCallback(async () => {
    setQueueStatus(await getQueueStatus());
  }, []);

  const syncNow = useCallback(
    async (showFeedback = false) => {
      if (!navigator.onLine || syncingRef.current) return;
      syncingRef.current = true;
      setSyncing(true);
      try {
        const result = await flushOfflineQueue();
        setQueueStatus({ pending: result.pending, failed: result.failed });
        if (result.synced) {
          await refresh();
          if (showFeedback)
            toast.success(
              `${result.synced} operación${result.synced === 1 ? "" : "es"} sincronizada${result.synced === 1 ? "" : "s"}.`,
            );
        } else if (showFeedback && !result.pending)
          toast.success("No existen cambios pendientes.");
        if (result.failed)
          toast.error(
            `${result.failed} operación${result.failed === 1 ? " requiere" : "es requieren"} revisión.`,
          );
      } catch (error) {
        if (showFeedback)
          toast.error(
            error instanceof Error
              ? error.message
              : "No fue posible sincronizar.",
          );
      } finally {
        syncingRef.current = false;
        setSyncing(false);
      }
    },
    [refresh],
  );

  const openQueueDialog = useCallback(async () => {
    setQueueOperations(await listOperations().catch(() => []));
    setQueueOpen(true);
  }, []);

  const discardQueuedOperation = useCallback(async (id: string) => {
    await discardOperation(id);
    const operations = await listOperations();
    setQueueOperations(operations);
    setQueueStatus({ pending: operations.length, failed: operations.filter((item) => Boolean(item.lastError)).length });
    await refresh();
  }, [refresh]);

  const retryQueuedOperation = useCallback(async (id: string) => {
    await retryOperation(id);
    await syncNow(true);
    setQueueOperations(await listOperations());
  }, [syncNow]);

  const syncQueueFromDialog = useCallback(async () => {
    await syncNow(true);
    setQueueOperations(await listOperations());
  }, [syncNow]);

  useEffect(() => {
    const initialRefresh = window.setTimeout(() => {
      void (async () => {
        await updateQueueStatus();
        await refresh();
        if (navigator.onLine) await syncNow();
      })();
    }, 0);
    const handleOnline = () => {
      setOnline(true);
      void syncNow(true).then(() => refresh());
    };
    const handleOffline = () => setOnline(false);
    const handleWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type === "SOLIS_SYNC_REQUEST") void updateQueueStatus().then(() => syncNow()).then(() => refresh());
    };
    const handleVisible = () => { if (!document.hidden && navigator.onLine) void syncNow(); };
    const interval = window.setInterval(handleVisible, 30000);
    document.addEventListener("visibilitychange", handleVisible);
    window.addEventListener("focus", handleVisible);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then(async (registration) => { await registration.update(); const ready = await navigator.serviceWorker.ready; ready.active?.postMessage({ type: "SOLIS_CACHE_SHELL" }); }).catch(() => undefined);
      navigator.serviceWorker.addEventListener("message", handleWorkerMessage);
    }
    return () => {
      window.clearTimeout(initialRefresh);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisible);
      window.removeEventListener("focus", handleVisible);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      if ("serviceWorker" in navigator)
        navigator.serviceWorker.removeEventListener(
          "message",
          handleWorkerMessage,
        );
    };
  }, [refresh, syncNow, updateQueueStatus]);

  const refreshAdministration = useCallback(
    async (target: "users" | "audit") => {
      if (!navigator.onLine) return;
      setAdminLoading(true);
      try {
        if (target === "users")
          setUsersData((await api<{ users: AppUser[] }>("/api/users")).users);
        else
          setAuditData(
            (await api<{ events: AuditEvent[] }>("/api/audit")).events,
          );
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "No fue posible cargar la administración.",
        );
      } finally {
        setAdminLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (section !== "users" && section !== "audit") return;
    const timer = window.setTimeout(
      () => void refreshAdministration(section),
      0,
    );
    return () => window.clearTimeout(timer);
  }, [section, refreshAdministration]);

  const clientQueued = (client: Client) => {
    setData((current) => ({
      ...current,
      clients: [
        ...current.clients.filter((item) => item.publicId !== client.publicId),
        client,
      ],
    }));
    void updateQueueStatus();
  };
  const catalogQueued = (item: CatalogItem) => {
    setData((current) => ({
      ...current,
      catalogItems: [
        ...current.catalogItems.filter(
          (entry) => entry.publicId !== item.publicId,
        ),
        item,
      ],
    }));
    void updateQueueStatus();
  };
  const operationQueued = () => {
    void updateQueueStatus();
    void refresh();
  };

  const filteredClients = useMemo(
    () =>
      data.clients.filter((c) =>
        matchesCommercialSearch(`${c.name} ${c.taxId} ${c.contactName} ${c.email} ${c.phone} ${(c.contacts || []).map((contact) => `${contact.name} ${contact.role} ${contact.email}`).join(" ")}`, query),
      ),
    [data.clients, query],
  );
  const filteredCatalog = useMemo(
    () =>
      data.catalogItems.filter((i) =>
        matchesCommercialSearch(`${i.code} ${i.name} ${i.type} ${i.category} ${i.supplier}`, query),
      ),
    [data.catalogItems, query],
  );
  const filteredOrders = useMemo(() => {
    const priorityRank: Record<string, number> = { Urgente: 0, Alta: 1, Normal: 2, Baja: 3 };
    return data.workOrders
      .filter((order) => `${order.number} ${order.clientName} ${order.project} ${order.responsible} ${order.status} ${order.priority}`.toLowerCase().includes(query.toLowerCase()))
      .sort((left, right) => {
        const leftOverdue = isOrderOverdue(left.dueDate, left.status) ? 0 : 1;
        const rightOverdue = isOrderOverdue(right.dueDate, right.status) ? 0 : 1;
        return leftOverdue - rightOverdue || (priorityRank[left.priority] ?? 2) - (priorityRank[right.priority] ?? 2) || (left.dueDate || "9999").localeCompare(right.dueDate || "9999");
      });
  }, [data.workOrders, query]);
  const companyName = String(
    data.company.commercial_name || data.company.name || "SOLIS",
  );

  const importBackup = async (file?: File) => {
    if (!file) return;
    setImporting(true);
    try {
      const result = await api<{ summary: Record<string, number> }>(
        "/api/import",
        { method: "POST", body: JSON.stringify(JSON.parse(await file.text())) },
      );
      toast.success(
        `Migración completada: ${result.summary.quotes} cotizaciones y ${result.summary.workOrders} órdenes.`,
      );
      await refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "El respaldo no es válido.",
      );
    } finally {
      setImporting(false);
      if (importRef.current) importRef.current.value = "";
    }
  };

  const allNav: Array<{
    id: Section;
    label: string;
    icon: typeof BarChart3;
    permission: Permission;
  }> = [
    {
      id: "dashboard",
      label: "Resumen",
      icon: BarChart3,
      permission: "dashboard.view",
    },
    {
      id: "quotes",
      label: "Cotizaciones",
      icon: FilePlus2,
      permission: "quotes.read",
    },
    {
      id: "clients",
      label: "Clientes",
      icon: Users,
      permission: "clients.read",
    },
    {
      id: "catalog",
      label: "Biblioteca de precios",
      icon: LibraryBig,
      permission: "catalog.read",
    },
    {
      id: "orders",
      label: data.session.user.role === "technician" ? "Mis trabajos" : "Órdenes de trabajo",
      icon: HardHat,
      permission: "orders.read",
    },
    {
      id: "profitability",
      label: "Rentabilidad y cierre",
      icon: CircleDollarSign,
      permission: "orders.profitability",
    },
    {
      id: "billing",
      label: "Cobranza y caja",
      icon: CircleDollarSign,
      permission: "billing.read",
    },
    {
      id: "inventory",
      label: "Inventario y compras",
      icon: Warehouse,
      permission: "inventory.read",
    },
    {
      id: "users",
      label: "Usuarios y roles",
      icon: UserCog,
      permission: "users.manage",
    },
    { id: "settings", label: "Empresa y documentos", icon: Settings2, permission: "settings.manage" },
    {
      id: "audit",
      label: "Auditoría",
      icon: ScrollText,
      permission: "audit.read",
    },
  ];
  const nav = allNav.filter((item) => can(item.permission));

  return (
    <SidebarProvider>
      <Sidebar
        collapsible="offcanvas"
        className="border-r-0 bg-slate-950 text-white"
      >
        <SidebarHeader className="border-b border-white/10 p-5">
          <div className="space-y-3">
            <div className="overflow-hidden rounded-xl border border-white/10 bg-white p-2 shadow-sm">
              <Image src={String(data.company.logo_jpeg || "/solis-logo.png")} alt={companyName} width={1080} height={1080} priority unoptimized className="h-24 w-full object-contain" />
            </div>
            <div className="px-1">
              <div className="text-sm font-bold tracking-wide">
                {companyName}
              </div>
              <div className="text-xs text-slate-400">Cotizador PWA · v{APP_VERSION}</div>
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent className="bg-slate-950 px-3 py-4">
          <SidebarGroup>
            <SidebarGroupLabel className="text-[11px] uppercase tracking-[.16em] text-slate-500">
              Operación comercial
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {nav.map((item) => (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      isActive={section === item.id}
                      onClick={() => {
                        setSection(item.id);
                        setQuery("");
                      }}
                      className="text-slate-300 hover:bg-white/10 hover:text-white data-[active=true]:bg-blue-600 data-[active=true]:font-semibold data-[active=true]:text-white"
                    >
                      <item.icon />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="border-t border-white/10 bg-slate-950 p-4">
          <div className="mb-3 rounded-xl border border-white/10 p-3">
            <div className="truncate text-xs font-semibold text-white">
              {data.session.user.name || "Usuario SOLIS"}
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="truncate">{data.session.user.email}</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-amber-300">
                {ROLE_LABELS[data.session.user.role]}
              </span>
            </div>
          </div>
          <Button
            variant="ghost"
            className="mb-3 w-full justify-start text-slate-300 hover:bg-white/10 hover:text-white"
            onClick={() => void logout()}
          >
            <LogOut /> Cerrar sesión
          </Button>
          <div className="rounded-xl bg-white/5 p-3 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              {online ? (
                <Cloud className="size-4 text-emerald-400" />
              ) : (
                <CloudOff className="size-4 text-amber-400" />
              )}
              <span>
                {queueStatus.pending
                  ? `${queueStatus.pending} cambio${queueStatus.pending === 1 ? "" : "s"} pendiente${queueStatus.pending === 1 ? "" : "s"}`
                  : online
                    ? "Datos sincronizados"
                    : "Modo sin conexión"}
              </span>
            </div>
            {queueStatus.failed > 0 && (
              <div className="mt-1 text-red-300">
                {queueStatus.failed} con error de validación
              </div>
            )}
            {queueStatus.pending > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!online || syncing}
                onClick={() => void syncNow(true)}
                className="mt-2 h-7 w-full justify-start px-2 text-xs text-amber-300 hover:bg-white/10 hover:text-amber-200"
              >
                <RefreshCw className={syncing ? "animate-spin" : ""} />{" "}
                Sincronizar ahora
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void openQueueDialog()}
              className="mt-1 h-7 w-full justify-start px-2 text-xs text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <ListChecks /> Revisar cola offline
            </Button>
            <div className="mt-2 text-slate-500">
              Cola persistente · IndexedDB
            </div>
          </div>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0 bg-[#f4f6f8]">
        <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center gap-2 py-2 justify-between border-b bg-white/95 px-4 backdrop-blur md:px-7">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <SidebarTrigger>
              <Menu />
            </SidebarTrigger>
            <div>
              <div className="max-w-28 truncate text-sm font-semibold text-slate-900 sm:max-w-none">
                {nav.find((item) => item.id === section)?.label}
              </div>
              <div className="hidden text-xs text-slate-500 sm:block">
                {ROLE_LABELS[data.session.user.role]} · {companyName}
              </div>
            </div>
          </div>
          <div className="flex max-w-full flex-wrap items-center justify-end gap-2">
            {can("notifications.read") && (
              <Button
                variant="outline"
                size="icon-sm"
                className="relative"
                onClick={() => setNotificationsOpen(true)}
                aria-label={`${unreadNotifications} notificaciones sin leer`}
              >
                {unreadNotifications ? <BellRing /> : <Bell />}
                {unreadNotifications > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-red-600 px-1 text-[10px] font-bold leading-5 text-white">
                    {unreadNotifications > 9 ? "9+" : unreadNotifications}
                  </span>
                )}
              </Button>
            )}
            <CommandPalette
              sources={{
                quotes: can("quotes.read") ? data.quotes : [],
                clients: can("clients.read") ? data.clients : [],
                catalog: can("catalog.read") ? data.catalogItems : [],
                orders: can("orders.read") ? data.workOrders : [],
              }}
              onPick={(hit) => {
                if (hit.kind === "quote") {
                  const quote = data.quotes.find((item) => item.publicId === hit.id);
                  setSection("quotes");
                  setQuery(quote?.number ?? "");
                  if (quote && (can("quotes.flow") || can("documents.quote"))) setSelectedQuote(quote);
                } else if (hit.kind === "client") {
                  setSection("clients"); setQuery(hit.title);
                } else if (hit.kind === "catalog") {
                  setSection("catalog"); setQuery(data.catalogItems.find((item) => item.publicId === hit.id)?.name ?? "");
                } else {
                  const order = data.workOrders.find((item) => item.publicId === hit.id);
                  setSection("orders");
                  setQuery(order?.number ?? "");
                  if (order && (can("orders.write") || can("documents.order"))) setSelectedOrder(order);
                }
              }}
            />
            <Badge
              variant="outline"
              className={
                queueStatus.failed
                  ? "border-red-200 bg-red-50 text-red-700"
                  : online
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-amber-200 bg-amber-50 text-amber-700"
              }
            >
              {online ? <Cloud /> : <WifiOff />}
              <span className="sr-only">{online ? "Conexión en línea. " : "Sin conexión. "}</span>
              {queueStatus.pending
                ? `${online ? "En línea" : "Offline"} · ${queueStatus.pending} pendiente${queueStatus.pending === 1 ? "" : "s"}`
                : online
                  ? "En línea"
                  : "Offline"}
            </Badge>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() =>
                queueStatus.pending ? void syncNow(true) : void refresh()
              }
              aria-label={queueStatus.pending ? "Sincronizar" : "Actualizar"}
            >
              <RefreshCw className={loading || syncing ? "animate-spin" : ""} />
            </Button>
            {can("quotes.write") && (
              <Button
                onClick={() => { setEditingQuote(null); setQuoteOpen(true); }}
                className="bg-blue-600 text-white hover:bg-blue-700"
                aria-label="Nueva cotización"
              >
                <Plus />
                <span className="hidden sm:inline">Nueva cotización</span>
              </Button>
            )}
          </div>
        </header>
        <main className="p-4 md:p-7">
          {!online && <div role="status" className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"><span><WifiOff className="mr-2 inline size-4" />Trabajando sin conexión. Los cambios se guardan en este dispositivo y se sincronizan al recuperar internet.</span><Button variant="ghost" size="sm" onClick={() => void openQueueDialog()}>Revisar {queueStatus.pending} pendientes</Button></div>}
          {accessError ? (
            <AccessDenied message={accessError} />
          ) : loading && !data.session.user.email ? (
            <LoadingState />
          ) : section === "dashboard" ? (
            <Dashboard
              data={data}
              onSection={(next) => { setQuery(""); setSection(next); }}
              onOpenQuote={can("quotes.flow") || can("documents.quote") ? setSelectedQuote : undefined}
              onOpenOrder={can("orders.write") || can("documents.order") ? setSelectedOrder : undefined}
              onNewQuote={() => { setEditingQuote(null); setQuoteOpen(true); }}
              onImport={() => importRef.current?.click()}
              importing={importing}
              canCreateQuote={can("quotes.write")}
              canImport={can("imports.execute")}
            />
          ) : section === "profitability" ? (
            <ProfitabilityPanel online={online} actor={data.session.user.name || data.session.user.email} onClosed={refresh} />
          ) : section === "billing" ? (
            <BillingPanel online={online} actor={data.session.user.name || data.session.user.email} />
          ) : section === "users" ? (
            <UsersPanel
              users={usersData}
              loading={adminLoading}
              currentUserId={data.session.user.publicId}
              onNew={() => {
                setSelectedUser(null);
                setUserOpen(true);
              }}
              onEdit={(user) => {
                setSelectedUser(user);
                setUserOpen(true);
              }}
            />
          ) : section === "settings" ? (
            <CompanySettingsPanel key={data.settingsUpdatedAt} company={data.company} updatedAt={data.settingsUpdatedAt} online={online} onSaved={refresh} />
          ) : section === "audit" ? (
            <AuditPanel events={auditData} loading={adminLoading} />
          ) : (
            <section className="space-y-5">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-950">
                    {nav.find((item) => item.id === section)?.label}
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    {section === "catalog"
                      ? "Costos internos y precios de venta separados."
                      : section === "clients"
                        ? "Contactos reutilizables para completar cotizaciones."
                        : section === "quotes"
                          ? "Congelamiento, revisiones y aprobación con trazabilidad."
                          : data.session.user.role === "technician"
                            ? "Bandeja personal ordenada por vencimiento y prioridad."
                            : "Asigne responsables, prioridad y compromiso a cada orden."}
                  </p>
                </div>
                <div className="flex gap-2">
                  {["quotes", "clients", "catalog", "orders"].includes(section) && (
                    <div className="relative">
                      <Search className="absolute left-3 top-2.5 size-4 text-slate-400" />
                      <Input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Buscar…"
                        className="w-full bg-white pl-9 sm:w-72"
                      />
                    </div>
                  )}
                  {section === "clients" && can("clients.write") && (
                    <>
                      <ClientImportDialog clients={data.clients} onImported={refresh} />
                      <Button onClick={() => { setEditingClient(null); setClientOpen(true); }}>
                        <Plus /> Cliente
                      </Button>
                    </>
                  )}
                  {section === "catalog" && can("catalog.write") && (
                    <Button onClick={() => { setEditingCatalog(null); setCatalogOpen(true); }}>
                      <Plus /> Ítem
                    </Button>
                  )}
                </div>
              </div>
              {section === "quotes" && (
                <QuoteWorkspace
                  quotes={data.quotes}
                  clients={data.clients}
                  query={query}
                  online={online}
                  onClearSearch={() => setQuery("")}
                  onDelete={can("quotes.write") ? (quote) => void requestArchive({ kind: "quote", publicId: quote.publicId, title: quote.number, updatedAt: quote.updatedAt }) : undefined}
                  onManage={
                    can("quotes.flow") || can("documents.quote")
                      ? setSelectedQuote
                      : undefined
                  }
                  onEdit={can("quotes.write") ? (quote) => { setEditingQuote(quote); setQuoteOpen(true); } : undefined}
                  onDuplicate={can("quotes.write") ? (quote) => { setEditingQuote(null); setTemplateToUse(""); setCopyFromId(quote.publicId); setQuoteOpen(true); } : undefined}
                  onFollowupLogged={refresh}
                />
              )}
              {section === "clients" && (
                <ClientsTable
                  clients={filteredClients}
                  onDelete={can("clients.write") ? (client) => void requestArchive({ kind: "client", publicId: client.publicId, title: client.name, updatedAt: client.updatedAt }) : undefined}
                  onEdit={can("clients.write") ? (client) => { setEditingClient(client); setClientOpen(true); } : undefined}
                  onHistory={can("quotes.read") ? setHistoryClient : undefined}
                />
              )}
              {historyClient && (
                <ClientHistoryDialog
                  client={historyClient}
                  quotes={data.quotes}
                  onClose={() => setHistoryClient(null)}
                  onOpenQuote={can("quotes.flow") || can("documents.quote") ? (quote) => { setHistoryClient(null); setSection("quotes"); setSelectedQuote(quote); } : undefined}
                />
              )}
              {section === "quotes" && can("quotes.read") && <QuoteTemplatesPanel version={templatesVersion} online={online} canWrite={can("quotes.write")} onUse={(id) => { setEditingQuote(null); setTemplateToUse(id); setQuoteOpen(true); }} />}
              {(section === "quotes" && can("quotes.write") || section === "clients" && can("clients.write")) && <RecycleBin kind={section === "quotes" ? "quote" : "client"} online={online} target={archiveTarget} onClose={() => setArchiveTarget(null)} onChanged={refresh} />}
              {section === "catalog" && (
                <div className="space-y-5">{can("catalog.write") && <CatalogImportPanel online={online} onImported={refresh} />}<MetalconPanel online={online} canWrite={can("catalog.write")} catalog={data.catalogItems} onImported={refresh} onQueued={() => void updateQueueStatus()} onBundleSaved={() => setBundlesRevision(value => value + 1)} /><CatalogBundlesPanel refreshKey={bundlesRevision} catalog={data.catalogItems} canWrite={can("catalog.write")} onQueued={() => void updateQueueStatus()} /><LaborPanel canWrite={can("catalog.write")} existingCodes={data.catalogItems.map(i => i.code)} onSaved={refresh} onQueued={() => void updateQueueStatus()} /><PriceReferencePanel online={online} canImport={can("catalog.write")} existingCodes={data.catalogItems.map((item) => item.code)} onImported={refresh} /><CatalogTable items={filteredCatalog} onEdit={can("catalog.write") ? (item) => { setEditingCatalog(item); setCatalogOpen(true); } : undefined} /></div>
              )}
              {section === "orders" && (
                <OrdersTable
                  orders={filteredOrders}
                  onManage={
                    can("orders.write") || can("documents.order")
                      ? setSelectedOrder
                      : undefined
                  }
                />
              )}
              {section === "inventory" && <InventoryPanel online={online} onQueued={() => void updateQueueStatus()} />}
            </section>
          )}
        </main>
      </SidebarInset>
      <input
        ref={importRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(event) => importBackup(event.target.files?.[0])}
      />
      {can("clients.write") && (
        <ClientDialog
          key={`client-${editingClient?.publicId || "new"}`}
          open={clientOpen}
          onOpenChange={(open) => {
            setClientOpen(open);
            if (!open) setEditingClient(null);
          }}
          client={editingClient}
          onSaved={refresh}
          onQueued={clientQueued}
        />
      )}
      {can("catalog.write") && (
        <CatalogDialog
          key={`${editingCatalog?.publicId || "new"}-${catalogOpen}`}
          item={editingCatalog}
          open={catalogOpen}
          onOpenChange={setCatalogOpen}
          onSaved={refresh}
          onQueued={catalogQueued}
        />
      )}
      {quoteOpen && can("quotes.write") && (
        <QuoteDialog
          key={`quote-${data.session.user.publicId}-${editingQuote?.publicId || "new"}`}
          open={quoteOpen}
          onOpenChange={handleQuoteOpenChange}
          data={data}
          quote={editingQuote}
          online={online}
          canSaveToLibrary={can("catalog.write")}
          onLibraryChanged={refresh}
          initialTemplateId={templateToUse}
          copyFromId={copyFromId}
          templatesVersion={templatesVersion}
          onTemplateSaved={() => setTemplatesVersion((value) => value + 1)}
          onSaved={() => {
            refresh();
            setSection("quotes");
          }}
          onQueued={() => {
            operationQueued();
            setSection("quotes");
          }}
        />
      )}
      <QuoteFlowDialog
        key={selectedQuote?.publicId || "quote-flow"}
        quote={selectedQuote}
        company={data.company}
        events={data.quoteEvents.filter(
          (event) => event.quotePublicId === selectedQuote?.publicId,
        )}
        actor={data.session.user.name || data.session.user.email}
        canFlow={can("quotes.flow")}
        canApprove={can("quotes.approve")}
        canDocument={can("documents.quote")}
        onEdit={(quote) => {
          setSelectedQuote(null);
          setEditingQuote(quote);
          setQuoteOpen(true);
        }}
        onOpenChange={(open) => {
          if (!open) setSelectedQuote(null);
        }}
        onSaved={refresh}
      />
      <OrderDialog
        key={selectedOrder?.publicId || "order-flow"}
        order={selectedOrder}
        actor={data.session.user.name || data.session.user.email}
        canEdit={can("orders.write")}
        canAssign={can("orders.assign")}
        canExecute={can("orders.execute")}
        canDocument={can("documents.order")}
        showFinancials={data.session.user.role !== "technician"}
        assignableUsers={assignableUsers}
        online={online}
        onOpenChange={(open) => {
          if (!open) setSelectedOrder(null);
        }}
        onSaved={refresh}
        onQueued={operationQueued}
        onExecutionQueued={() => void updateQueueStatus()}
      />
      <NotificationDialog
        open={notificationsOpen}
        notifications={notifications}
        onOpenChange={setNotificationsOpen}
        onMarkAll={() => void markNotificationsRead()}
        onOpenNotification={(notification) => {
          if (!notification.readAt) void markNotificationsRead(notification.publicId);
          if (notification.entityType === "work_order") {
            const order = data.workOrders.find((item) => item.publicId === notification.entityPublicId);
            if (order) {
              setSelectedOrder(order);
              setSection("orders");
              setNotificationsOpen(false);
            }
          }
        }}
      />
      <QueueDialog
        open={queueOpen}
        operations={queueOperations}
        online={online}
        syncing={syncing}
        onOpenChange={setQueueOpen}
        onRetry={(id) => void retryQueuedOperation(id)}
        onDiscard={(id) => void discardQueuedOperation(id)}
        onSync={() => void syncQueueFromDialog()}
      />
      <UserDialog
        key={selectedUser?.publicId || "new-user"}
        open={userOpen}
        user={selectedUser}
        currentUserId={data.session.user.publicId}
        onOpenChange={(open) => {
          setUserOpen(open);
          if (!open) setSelectedUser(null);
        }}
        onSaved={async () => {
          setUserOpen(false);
          setSelectedUser(null);
          await refreshAdministration("users");
          await refresh();
        }}
      />
      <Toaster richColors position="top-right" />
    </SidebarProvider>
  );
}

function NotificationDialog({
  open,
  notifications,
  onOpenChange,
  onMarkAll,
  onOpenNotification,
}: {
  open: boolean;
  notifications: UserNotification[];
  onOpenChange: (open: boolean) => void;
  onMarkAll: () => void;
  onOpenNotification: (notification: UserNotification) => void;
}) {
  const unread = notifications.filter((item) => !item.readAt).length;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><BellRing className="size-5 text-amber-600" /> Notificaciones</DialogTitle>
          <DialogDescription>Avisos internos de asignaciones y trabajo pendiente.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {notifications.length ? notifications.map((notification) => (
            <button
              key={notification.publicId}
              type="button"
              onClick={() => onOpenNotification(notification)}
              className={`w-full rounded-xl border p-4 text-left transition hover:border-amber-300 hover:bg-amber-50/40 ${notification.readAt ? "bg-white" : "border-amber-200 bg-amber-50"}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{notification.title}</div>
                  <div className="mt-1 text-xs leading-5 text-slate-600">{notification.message}</div>
                  <div className="mt-2 text-[11px] text-slate-400">{notification.createdAt.slice(0, 16).replace("T", " ")}</div>
                </div>
                {!notification.readAt && <span className="mt-1 size-2 shrink-0 rounded-full bg-amber-500" />}
              </div>
            </button>
          )) : (
            <div className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">No hay notificaciones todavía.</div>
          )}
        </div>
        <DialogFooter>
          {unread > 0 && <Button variant="outline" onClick={onMarkAll}>Marcar todas como leídas</Button>}
          <Button onClick={() => onOpenChange(false)}>Cerrar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

