"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Settings2, ArrowDown, ArrowUp, BarChart3, Bell, BellRing, BookOpen, BriefcaseBusiness, ChevronRight, CircleDollarSign, ClipboardCheck, Cloud, CloudOff, BookmarkPlus, LayoutTemplate, Copy, FileJson, FilePlus2, GitBranch, HardHat, LibraryBig, ListChecks, Loader2, LockKeyhole, LogOut, Menu, PackagePlus, Warehouse, RotateCcw, PenLine, Plus, RefreshCw, ScrollText, Search, Smartphone, Stamp, UserCog, Users, WifiOff, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Toaster } from "@/components/ui/sonner";

import {
  cacheResource,
  cachedApi,
  activateOfflineScope,
  clearOfflineSessionData,
  discardOperation,
  executeOrQueue,
  flushOfflineQueue,
  getQueueStatus,
  listOperations,
  loadDashboardSnapshot,
  migrateLegacyQuoteDraft,
  retryOperation,
  saveDashboardSnapshot,
  type QueueStatus,
  type StoredOperation,
} from "@/lib/offline-queue";
import { syncOperationLabel } from "@/lib/sync-contract";
import { calculateQuote, type QuoteLine } from "@/lib/pricing";
import { cachedQuoteDetail } from "@/lib/offline-records";


import { CatalogImportPanel } from "@/components/catalog-import-panel";
import { CatalogBundlesPanel, BundlePicker } from "@/components/catalog-bundles-panel";
import { MetalconPanel } from "@/components/metalcon-panel";
import { LaborPanel } from "@/components/labor-panel";

import { PriceReferencePanel } from "@/components/price-reference-panel";
import { CompanySettingsPanel } from "@/components/company-settings-panel";
import { APP_VERSION } from "@/lib/app-version";
import { commercialOverview, matchesCommercialSearch } from "@/lib/commercial-overview";
import { QuoteWorkspace } from "@/components/quote-workspace";
import { OperationsOverview } from "@/components/operations-overview";
import { RecycleBin, type ArchiveTarget } from "@/components/recycle-bin";

import { composeQuoteLines, materialGroupsSchema, materialLines, type MaterialGroup } from "@/lib/material-groups";
import { MaterialGroupsEditor } from "@/components/material-groups-editor";
import { QuoteMaterialsPanel } from "@/components/quote-materials-panel";
import { ClientContactsEditor } from "@/components/client-contacts-editor";
import { LoadingState, AccessDenied, FlowStep, ActionButton, Field, FieldControlled, SelectField, Metric } from "@/components/app-bits";
import { Client, CatalogItem, Quote, QuoteDetail, WorkOrder, UserNotification, QuoteEvent, AppUser, AuditEvent, DashboardData, Section } from "@/lib/app-types";
import { today, numberValue, money, api } from "@/lib/app-helpers";
import { UsersPanel, AuditPanel, UserDialog } from "@/components/admin-panels";
import { QuotesTable, ClientsTable, CatalogTable, OrdersTable } from "@/components/record-tables";
import { OrderDialog } from "@/components/order-panels";
import { BillingPanel, ProfitabilityPanel, DocumentsPanel, InventoryPanel } from "@/components/finance-panels";
import { SaveToLibraryDialog } from "@/components/save-to-library-dialog";
import { fetchTemplate, QuoteTemplatesPanel, SaveTemplateDialog, TemplatePicker } from "@/components/quote-template-controls";
import { instantiateMaterialGroups, type TemplateContent, type TemplateSummary } from "@/lib/quote-templates";
import type { LibraryDraft } from "@/lib/library-draft";
import { allClientContacts, EMPTY_QUOTE_CONTACT, type ClientContact, type QuoteContact } from "@/lib/client-contacts";



import { isOrderDueSoon, isOrderOverdue } from "@/lib/work-orders";


import {
  ROLE_LABELS,
  type Permission,
} from "@/lib/permissions";

type QuoteLineDraft = QuoteLine & { rowId: string };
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
                    <Button onClick={() => { setEditingClient(null); setClientOpen(true); }}>
                      <Plus /> Cliente
                    </Button>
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

function Dashboard({
  data,
  onSection,
  onOpenQuote,
  onOpenOrder,
  onNewQuote,
  onImport,
  importing,
  canCreateQuote,
  canImport,
}: {
  data: DashboardData;
  onSection: (s: Section) => void;
  onOpenQuote?: (quote: Quote) => void;
  onOpenOrder?: (order: WorkOrder) => void;
  onNewQuote: () => void;
  onImport: () => void;
  importing: boolean;
  canCreateQuote: boolean;
  canImport: boolean;
}) {
  const technician = data.session.user.role === "technician";
  const overview = commercialOverview(data.quotes);
  const pending = overview.drafts.length + overview.sent.length + overview.queued.length;
  const cards = technician
    ? [
        {
          label: "Trabajos asignados",
          value: String(data.workOrders.length),
          note: "Bandeja personal",
          icon: HardHat,
          accent: "text-blue-600 bg-blue-50",
        },
        {
          label: "Vencidos",
          value: String(data.workOrders.filter((item) => isOrderOverdue(item.dueDate, item.status)).length),
          note: "Requieren atención",
          icon: BriefcaseBusiness,
          accent: "text-red-600 bg-red-50",
        },
        {
          label: "Próximos 3 días",
          value: String(data.workOrders.filter((item) => isOrderDueSoon(item.dueDate, item.status)).length),
          note: "Fechas de compromiso",
          icon: BellRing,
          accent: "text-amber-600 bg-amber-50",
        },
        {
          label: "En ejecución",
          value: String(
            data.workOrders.filter((item) => item.status === "En ejecución")
              .length,
          ),
          note: "Trabajo activo",
          icon: ClipboardCheck,
          accent: "text-violet-600 bg-violet-50",
        },
      ]
    : [
        {
          label: "Cotizaciones actuales",
          value: String(overview.latest.length),
          note: "Una última revisión por oferta cargada",
          icon: CircleDollarSign,
          accent: "text-emerald-600 bg-emerald-50",
        },
        {
          label: "Pendientes",
          value: String(pending),
          note: "Borradores, enviadas y sin sincronizar",
          icon: BriefcaseBusiness,
          accent: "text-blue-600 bg-blue-50",
        },
        {
          label: "Clientes",
          value: String(data.clients.length),
          note: "Clientes activos cargados",
          icon: Users,
          accent: "text-violet-600 bg-violet-50",
        },
        {
          label: "Biblioteca",
          value: String(data.catalogItems.length),
          note: "Ítems cargados en biblioteca",
          icon: BookOpen,
          accent: "text-amber-600 bg-amber-50",
        },
      ];
  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-slate-950 p-6 text-white shadow-sm md:p-8">
        <div className="absolute -right-16 -top-20 size-64 rounded-full border-[38px] border-blue-500/10" />
        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div>
            <Badge className="mb-3 bg-blue-100 text-blue-950">
              PWA v{APP_VERSION} · Oficina y terreno
            </Badge>
            <h1 className="max-w-2xl text-2xl font-bold tracking-tight md:text-3xl">
              {technician ? "Tus trabajos, compromisos y avances en un solo lugar." : "Cotiza, organiza y haz seguimiento a cada proyecto."}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
              {technician ? "Revisa tus asignaciones y registra la ejecución desde terreno, incluso cuando trabajas sin conexión." : "Revisa las ofertas que requieren atención, consulta la cartera por moneda y continúa con tus clientes."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canCreateQuote && (
              <Button
                onClick={onNewQuote}
                className="bg-blue-600 text-white hover:bg-blue-700"
              >
                <FilePlus2 /> Crear cotización
              </Button>
            )}
            {canImport && (
              <Button
                onClick={onImport}
                variant="outline"
                disabled={importing}
                className="border-white/20 bg-white/5 text-white hover:bg-white/10 hover:text-white"
              >
                {importing ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <FileJson />
                )}{" "}
                Migrar respaldo v1.9
              </Button>
            )}
          </div>
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.label} className="border-0 shadow-sm">
            <CardContent className="flex items-start justify-between p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {card.label}
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-950">
                  {card.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{card.note}</p>
              </div>
              <div className={`rounded-xl p-2.5 ${card.accent}`}>
                <card.icon className="size-5" />
              </div>
            </CardContent>
          </Card>
        ))}
      </section>
      <OperationsOverview quotes={data.quotes} orders={data.workOrders} events={data.quoteEvents} canReadQuotes={data.session.permissions.includes("quotes.read")} canReadOrders={data.session.permissions.includes("orders.read")} onQuote={onOpenQuote} onOrder={onOpenOrder} onQuotes={() => onSection("quotes")} onOrders={() => onSection("orders")} />
      <section className="grid gap-5">
        <Card className="border-0 shadow-sm">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">
                {technician ? "Órdenes de trabajo" : "Cotizaciones recientes"}
              </CardTitle>
              <CardDescription>
                {technician
                  ? "Planificación y estado operativo"
                  : "Últimos documentos guardados"}
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onSection(technician ? "orders" : "quotes")}
            >
              Ver todas <ChevronRight />
            </Button>
          </CardHeader>
          <CardContent>
            {technician ? (
              <OrdersTable orders={data.workOrders.slice(0, 6)} onManage={onOpenOrder} />
            ) : (
              <QuotesTable quotes={overview.latest.slice(0, 6)} compact onManage={onOpenQuote} />
            )}
          </CardContent>
        </Card>

      </section>
    </div>
  );
}

function ClientDialog({
  open,
  onOpenChange,
  client,
  onSaved,
  onQueued,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  client?: Client | null;
  onSaved: () => void;
  onQueued: (client: Client) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [contacts, setContacts] = useState<ClientContact[]>(() => client?.contacts ?? []);
  const save = async (form: FormData) => {
    const filled = contacts.filter((contact) => contact.name.trim());
    setSaving(true);
    try {
      const payload = {
        publicId: client?.publicId ?? crypto.randomUUID(),
        ...(client?.updatedAt ? { expectedUpdatedAt: client.updatedAt } : {}),
        ...Object.fromEntries(form),
        contacts: filled,
      } as unknown as Record<string, string>;
      const operation = client ? "client.update" : "client.create";
      const result = await executeOrQueue(operation, payload);
      if (result.queued) {
        onQueued({
          publicId: payload.publicId,
          name: payload.name,
          taxId: payload.taxId || "",
          contactName: payload.contactName || "",
          email: payload.email || "",
          phone: payload.phone || "",
          address: payload.address || "",
          contacts: filled,
          updatedAt: new Date().toISOString(),
        });
        toast.warning(client ? "Cambios del cliente guardados en la cola offline." : "Cliente guardado en la cola offline.");
      } else {
        toast.success(client ? "Cliente actualizado." : "Cliente guardado.");
        onSaved();
      }
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No fue posible guardar.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{client ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
          <DialogDescription>
            {client ? "Actualice los datos maestros sin perder su historial." : "Estos datos se reutilizarán en futuras cotizaciones."}
          </DialogDescription>
        </DialogHeader>
        <form action={save} className="grid gap-4">
          <Field name="name" label="Razón social o nombre" defaultValue={client?.name} required minLength={2} maxLength={180} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="taxId" label="RUT" defaultValue={client?.taxId} maxLength={20} />
            <Field name="contactName" label="Contacto principal" defaultValue={client?.contactName} maxLength={180} />
          </div>
          <Field name="email" label="Correo" type="email" defaultValue={client?.email} maxLength={254} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="phone" label="Teléfono" defaultValue={client?.phone} maxLength={60} />
            <Field name="address" label="Dirección" defaultValue={client?.address} maxLength={500} />
          </div>
          <ClientContactsEditor contacts={contacts} onChange={setContacts} />
          <Field name="businessActivity" label="Giro para facturación" defaultValue={client?.businessActivity} maxLength={180} />
          <div className="grid gap-4 sm:grid-cols-2"><Field name="commune" label="Comuna" defaultValue={client?.commune} maxLength={120} /><Field name="city" label="Ciudad" defaultValue={client?.city} maxLength={120} /></div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} {client ? "Guardar cambios" : "Guardar cliente"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CatalogDialog({
  item,
  open,
  onOpenChange,
  onSaved,
  onQueued,
}: {
  item?: CatalogItem | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSaved: () => void;
  onQueued: (item: CatalogItem) => void;
}) {
  const [saving, setSaving] = useState(false);
  const save = async (form: FormData) => {
    setSaving(true);
    try {
      const payload = {
        publicId: item?.publicId || crypto.randomUUID(),
        ...(item?.updatedAt ? { expectedUpdatedAt: item.updatedAt } : {}),
        description: item?.description || "",
        ...Object.fromEntries(form),
      } as Record<string, string>;
      const result = await executeOrQueue("catalog.create", payload);
      if (result.queued) {
        onQueued({
          publicId: payload.publicId,
          code: payload.code,
          type: payload.type,
          category: payload.category || "General",
          name: payload.name,
          description: payload.description || "",
          unit: payload.unit,
          unitCost: payload.unitCost,
          unitPrice: payload.unitPrice,
          currency: payload.currency,
          supplier: payload.supplier || "",
        });
        toast.warning("Ítem guardado en la cola offline.");
      } else {
        toast.success(item ? "Costo y precio actualizados." : "Ítem agregado a la biblioteca.");
        onSaved();
      }
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No fue posible guardar.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{item ? "Editar material y precios" : "Nuevo ítem de biblioteca"}</DialogTitle>
          <DialogDescription>
            El costo interno nunca se mostrará al cliente.
          </DialogDescription>
        </DialogHeader>
        <form action={save} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field name="code" label="Código" defaultValue={item?.code} required />
            <SelectField
              name="type"
              label="Tipo"
              defaultValue={item?.type}
              options={["Material", "Mano de obra", "Servicio"]}
            />
            <Field name="category" label="Categoría" defaultValue={item?.category || "General"} />
          </div>
          <Field name="name" label="Descripción corta" defaultValue={item?.name} required />
          <div className="grid gap-4 sm:grid-cols-4">
            <Field name="unit" label="Unidad" defaultValue={item?.unit || "un"} required />
            <Field
              name="unitCost"
              label="Costo interno"
              type="number"
              defaultValue={item?.unitCost || "0"}
              required
            />
            <Field
              name="unitPrice"
              label="Precio venta"
              type="number"
              defaultValue={item?.unitPrice || "0"}
              required
            />
            <SelectField
              name="currency"
              label="Moneda"
              defaultValue={item?.currency}
              options={["CLP", "USD", "EUR", "UF"]}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="supplier" label="Proveedor" defaultValue={item?.supplier} />
            <Field name="reference" label="Referencia / URL" defaultValue={item?.reference} />
          </div>
          <Field name="priceDate" label="Fecha de confirmación del costo" type="date" defaultValue={today()} />
          <p className="text-xs text-slate-500">Costo y venta son netos por la unidad indicada. Las cotizaciones guardadas conservan sus valores; los nuevos materiales toman este costo.</p>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} Guardar ítem
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function contactFor(client: Client | undefined, contactId?: string, fallback: QuoteContact | null = null): QuoteContact {
  const options = allClientContacts(client);
  const chosen = options.find((option) => option.id === contactId) ?? (contactId && fallback?.contactId === contactId ? { id: fallback.contactId, name: fallback.contactName, role: fallback.contactRole, email: fallback.contactEmail, phone: fallback.contactPhone } : contactId ? undefined : options[0]);
  return chosen ? { contactId: chosen.id, contactName: chosen.name, contactRole: chosen.role, contactEmail: chosen.email, contactPhone: chosen.phone } : EMPTY_QUOTE_CONTACT;
}
function QuoteDialog({
  open,
  onOpenChange,
  data,
  quote,
  online,
  canSaveToLibrary,
  onLibraryChanged,
  initialTemplateId,
  copyFromId,
  templatesVersion,
  onTemplateSaved,
  onSaved,
  onQueued,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  data: DashboardData;
  quote: Quote | null;
  online: boolean;
  canSaveToLibrary: boolean;
  onLibraryChanged: () => void;
  initialTemplateId: string;
  copyFromId: string;
  templatesVersion: number;
  onTemplateSaved: () => void;
  onSaved: () => void;
  onQueued: () => void;
}) {
  const settings = data.economicSettings;
  const quotePublicId = quote?.publicId || "";
  const [clientId, setClientId] = useState("");
  const [contact, setContact] = useState<QuoteContact>(EMPTY_QUOTE_CONTACT);
  const [libraryTarget, setLibraryTarget] = useState<{ draft: LibraryDraft; kind: "line"; rowId: string } | { draft: LibraryDraft; kind: "material"; groupId: string; materialId: string } | null>(null);
  const [project, setProject] = useState("");
  const [issueDate, setIssueDate] = useState(today());
  const [quoteCurrency, setQuoteCurrency] = useState("CLP");
  const [lines, setLines] = useState<QuoteLineDraft[]>([]);
  const [materialGroups, setMaterialGroups] = useState<MaterialGroup[]>([]);
  const [catalogId, setCatalogId] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(Boolean(quote));
  const [discount, setDiscount] = useState(() => numberValue(settings.discount_percent, 0));
  const [taxPercent, setTaxPercent] = useState(19);
  const [overheadPercent, setOverheadPercent] = useState(() => numberValue(settings.overhead_percent, 10));
  const [contingencyPercent, setContingencyPercent] = useState(() => numberValue(settings.contingency_percent, 5));
  const [targetMarginPercent, setTargetMarginPercent] = useState(() => numberValue(settings.target_margin_percent, 25));
  const [roundingMultiple, setRoundingMultiple] = useState(() => numberValue(settings.rounding_multiple, 1000));
  const [validityDays, setValidityDays] = useState(20);
  const [paymentTerms, setPaymentTerms] = useState("50% anticipo / 50% contra entrega");
  const [deliveryTerms, setDeliveryTerms] = useState("Por definir");
  const [notes, setNotes] = useState("");
  const [technicalValidation, setTechnicalValidation] = useState("");
  const [scopeExclusions, setScopeExclusions] = useState("");
  const client = data.clients.find((item) => item.publicId === clientId);
  // A saved contact that was later removed from the client stays selectable so
  // editing a draft never silently changes who the quote was addressed to.
  const savedContact = contact.contactId && contact.contactName ? contact : null;
  const contactOptions = (() => {
    const options = allClientContacts(client);
    if (savedContact && !options.some((option) => option.id === savedContact.contactId)) options.push({ id: savedContact.contactId, name: savedContact.contactName, role: savedContact.contactRole, email: savedContact.contactEmail, phone: savedContact.contactPhone, active: true });
    return options;
  })();
  const economic = {
    overheadPercent,
    contingencyPercent,
    targetMarginPercent,
    discountPercent: discount,
    taxPercent,
    roundingMultiple,
  };
  let groupLines: QuoteLine[] = [];
  let materialCalculationError = "";
  try { groupLines = materialLines(materialGroups, economic); } catch (error) { materialCalculationError = error instanceof Error ? error.message : "Revise los materiales."; }
  const calculated = calculateQuote([...lines, ...groupLines], economic);

  // A new dialog mounts for every opening. Background refreshes update the
  // library around it without replacing the user's in-progress form state.
  useEffect(() => {
    if (!open || !quotePublicId) return;
    let cancelled = false;
    void (async () => {
      try {
        const detail = await cachedApi<QuoteDetail>(`/api/quotes?publicId=${encodeURIComponent(quotePublicId)}`);
        if (cancelled) return;
        setClientId(detail.quote.clientPublicId || "");
        setContact(detail.contact ?? EMPTY_QUOTE_CONTACT);
        setProject(detail.quote.project);
        setIssueDate(detail.quote.issueDate);
        setQuoteCurrency(detail.quote.currency);
        setLines((detail.manualItems ?? detail.items).map((item) => ({ ...item, rowId: crypto.randomUUID() })));
        setMaterialGroups(detail.materialGroups ?? []);
        setDiscount(detail.commercial.discountPercent);
        setTaxPercent(detail.commercial.taxPercent);
        setOverheadPercent(detail.commercial.overheadPercent);
        setContingencyPercent(detail.commercial.contingencyPercent);
        setTargetMarginPercent(detail.commercial.targetMarginPercent);
        setRoundingMultiple(detail.commercial.roundingMultiple);
        setValidityDays(detail.commercial.validityDays);
        setPaymentTerms(detail.commercial.paymentTerms);
        setDeliveryTerms(detail.commercial.deliveryTerms);
        setNotes(detail.commercial.notes);
        setTechnicalValidation(detail.commercial.technicalValidation || ""); setScopeExclusions(detail.commercial.scopeExclusions || "");
      } catch (error) {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : "No fue posible cargar el borrador.");
          onOpenChange(false);
        }
      } finally {
        if (!cancelled) setLoadingDetails(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, quotePublicId, onOpenChange]);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  // Closing by mistake (Escape, a click outside) must not throw away a long quote.
  // A ref, not state: re-rendering during the capture phase swallows the first keystroke.
  const touched = useRef(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const requestClose = (next: boolean) => {
    if (!next && touched.current && !saving) setConfirmClose(true);
    else onOpenChange(next);
  };
  const [pendingTemplate, setPendingTemplate] = useState<(TemplateSummary & { content: TemplateContent }) | null>(null);
  const hasContent = lines.length > 0 || materialGroups.length > 0;
  const applyContent = (content: TemplateContent, notice: string) => {
    setQuoteCurrency(content.currency);
    setLines(content.items.map((item) => ({ ...item, rowId: crypto.randomUUID() })));
    setMaterialGroups(instantiateMaterialGroups(content.materialGroups));
    setDiscount(content.discountPercent); setTaxPercent(content.taxPercent); setOverheadPercent(content.overheadPercent);
    setContingencyPercent(content.contingencyPercent); setTargetMarginPercent(content.targetMarginPercent);
    setRoundingMultiple(content.roundingMultiple); setValidityDays(content.validityDays);
    setPaymentTerms(content.paymentTerms); setDeliveryTerms(content.deliveryTerms); setNotes(content.notes);
    setTechnicalValidation(content.technicalValidation); setScopeExclusions(content.scopeExclusions);
    toast.success(notice);
  };
  const loadTemplate = (template: TemplateSummary & { content: TemplateContent }) => applyContent(template.content, `Plantilla «${template.name}» cargada. Revise cantidades y precios antes de guardar.`);
  // "Repeat for another client": copy an earlier quote's content, never its client, number or status.
  useEffect(() => {
    if (!open || quotePublicId || !copyFromId) return;
    let cancelled = false;
    void cachedApi<QuoteDetail>(`/api/quotes?publicId=${encodeURIComponent(copyFromId)}`).then((detail) => {
      if (cancelled) return;
      const c = detail.commercial;
      applyContent({
        currency: detail.quote.currency as TemplateContent["currency"], taxPercent: c.taxPercent, overheadPercent: c.overheadPercent, contingencyPercent: c.contingencyPercent,
        targetMarginPercent: c.targetMarginPercent, discountPercent: c.discountPercent, roundingMultiple: c.roundingMultiple, validityDays: c.validityDays,
        paymentTerms: c.paymentTerms, deliveryTerms: c.deliveryTerms, notes: c.notes, technicalValidation: c.technicalValidation || "", scopeExclusions: c.scopeExclusions || "",
        materialGroups: detail.materialGroups ?? [], items: (detail.manualItems ?? detail.items).map((item) => ({ name: item.name, detail: item.detail || "", quantity: item.quantity, unit: item.unit, unitCost: item.unitCost, unitPrice: item.unitPrice, sourceCatalogItemPublicId: item.sourceCatalogItemPublicId })),
      }, `Copia de ${detail.quote.number} lista. Elija el cliente y revise los precios.`);
      setProject(`${detail.quote.project} (copia)`);
    }).catch((error) => { if (!cancelled) toast.error(error instanceof Error ? error.message : "No fue posible copiar la cotización."); });
    return () => { cancelled = true; };
  }, [open, quotePublicId, copyFromId]);
  const requestTemplate = (template: TemplateSummary & { content: TemplateContent }) => {
    if (hasContent) setPendingTemplate(template); else loadTemplate(template);
  };
  useEffect(() => {
    if (!open || quotePublicId || !initialTemplateId) return;
    let cancelled = false;
    void fetchTemplate(initialTemplateId).then((template) => { if (!cancelled) loadTemplate(template); }).catch((error) => { if (!cancelled) toast.error(error instanceof Error ? error.message : "No fue posible cargar la plantilla."); });
    return () => { cancelled = true; };
    // The template is loaded once per opening of the dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, quotePublicId, initialTemplateId]);
  const templateContent = (): TemplateContent => ({
    currency: quoteCurrency as TemplateContent["currency"], taxPercent, overheadPercent, contingencyPercent, targetMarginPercent,
    discountPercent: discount, roundingMultiple, validityDays, paymentTerms, deliveryTerms, notes, technicalValidation, scopeExclusions,
    materialGroups, items: lines.map((line) => ({ name: line.name, detail: line.detail || "", quantity: line.quantity, unit: line.unit, unitCost: line.unitCost, unitPrice: line.unitPrice, sourceCatalogItemPublicId: line.sourceCatalogItemPublicId })),
  });
  const addCatalog = () => {
    const item = data.catalogItems.find(
      (entry) => entry.publicId === catalogId,
    );
    if (!item) return;
    if (lines.some(line => line.sourceCatalogItemPublicId === item.publicId || (line.name === item.name && line.unit === item.unit)) || materialGroups.some(group => group.materials.some(material => material.catalogItemPublicId === item.publicId))) {
      toast.error("Ese código ya está incluido. Edite su cantidad para evitar cobrarlo dos veces.");
      return;
    }
    if (item.currency !== quoteCurrency) {
      toast.error(
        `El ítem está en ${item.currency}; la cotización está en ${quoteCurrency}. No se realizará una conversión automática.`,
      );
      return;
    }
    setLines((current) => [
      ...current,
      {
        rowId: crypto.randomUUID(),
        name: item.name,
        detail: item.description,
        quantity: 1,
        sourceCatalogItemPublicId: item.publicId,
        unit: item.unit,
        unitCost: Number(item.unitCost),
        unitPrice: Number(item.unitPrice),
      },
    ]);
    setCatalogId("");
  };
  const addManualLine = () => {
    setLines((current) => [...current, { rowId: crypto.randomUUID(), name: "Nueva partida", detail: "", quantity: 1, unit: "un", unitCost: 0, unitPrice: 0 }]);
  };
  const updateLine = (index: number, changes: Partial<QuoteLine>) => {
    setLines((current) => current.map((item, position) => position === index ? { ...item, ...changes } : item));
  };
  const duplicateLine = (index: number) => {
    setLines((current) => {
      const source = current[index];
      if (!source) return current;
      const next = [...current];
      next.splice(index + 1, 0, { ...source, rowId: crypto.randomUUID() });
      return next;
    });
  };
  const moveLine = (index: number, direction: -1 | 1) => {
    setLines((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };
  const save = async () => {
    const missing = [!client && "elija un cliente", !project.trim() && "escriba el nombre del proyecto", !lines.length && !materialGroups.length && "agregue al menos una partida o lista de materiales"].filter(Boolean);
    if (!client || missing.length) {
      toast.error(`Falta completar: ${missing.join(", ")}.`);
      return;
    }
    const validatedGroups = materialGroupsSchema.safeParse(materialGroups);
    if (!validatedGroups.success) {
      toast.error(`Revise las listas: ${validatedGroups.error.issues[0]?.message || "Datos incompletos"}`);
      return;
    }
    if (materialCalculationError) return toast.error(materialCalculationError);
    const payload = {
      publicId: quote?.publicId || crypto.randomUUID(),
      ...(quote ? { expectedUpdatedAt: quote.updatedAt } : {}),
      clientPublicId: client.publicId,
      clientName: client.name,
      ...contact,
      project,
      issueDate,
      currency: quoteCurrency,
      ...economic,
      validityDays,
      paymentTerms,
      deliveryTerms,
      notes,
      technicalValidation, scopeExclusions,
      materialGroups: validatedGroups.data,
      items: lines.map((line) => ({
        name: line.name,
        detail: line.detail,
        quantity: line.quantity,
        unit: line.unit,
        unitCost: line.unitCost,
        unitPrice: line.unitPrice,
        sourceBundleId: line.sourceBundleId,
        sourceCatalogItemPublicId: line.sourceCatalogItemPublicId,
      })),
    };
    setSaving(true);
    try {
      const result = await executeOrQueue(quote ? "quote.update" : "quote.create", payload);
      if (result.queued) {
        toast.warning(
          quote ? "Edición guardada en la cola offline." : "Cotización guardada en la cola offline; recibirá su número al sincronizar.",
        );
        onQueued();
      } else {
        toast.success(quote ? "Borrador actualizado." : "Cotización guardada en la base compartida.");
        onSaved();
      }
      setLines([]);
      setProject("");
      setClientId("");
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No fue posible guardar.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={requestClose}>
      <DialogContent className="max-h-[92vh] grid-cols-[minmax(0,1fr)] overflow-x-hidden overflow-y-auto sm:max-w-6xl">
        <DialogHeader>
          <DialogTitle>{quote ? `Editar ${quote.number}` : "Nueva cotización"}</DialogTitle>
          <DialogDescription>
            {quote ? "Los cambios conservan el número y la trazabilidad de esta revisión." : "Los valores azules son internos; no se mostrarán al cliente."}
          </DialogDescription>
        </DialogHeader>
        {loadingDetails ? <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 className="animate-spin" /> Cargando borrador…</div> : <div className="contents" onInputCapture={() => { touched.current = true; }} onClickCapture={(event) => { if ((event.target as HTMLElement).closest("button")) touched.current = true; }}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_130px_150px]">
          <div className="space-y-2">
            <Label>Cliente</Label>
            <select
              value={clientId}
              onChange={(e) => { setClientId(e.target.value); setContact(contactFor(data.clients.find((item) => item.publicId === e.target.value))); }}
              className="h-10 w-full rounded-md border bg-white px-3 text-sm"
            >
              <option value="">Seleccione un cliente</option>
              {data.clients.map((i) => (
                <option key={i.publicId} value={i.publicId}>
                  {i.name}
                </option>
              ))}
            </select>
            {contactOptions.length > 0 && <div className="space-y-2 pt-1">
              <Label htmlFor="quote-contact">Persona de contacto</Label>
              <select
                id="quote-contact"
                value={contact.contactId}
                onChange={(e) => setContact(contactFor(client, e.target.value, savedContact))}
                className="h-10 w-full rounded-md border bg-white px-3 text-sm"
              >
                {!contact.contactId && <option value="">Contacto principal del cliente</option>}
                {contactOptions.map((option) => <option key={option.id} value={option.id}>{option.name}{option.role ? ` · ${option.role}` : ""}</option>)}
              </select>
              {contact.contactEmail || contact.contactPhone ? <p className="text-xs text-slate-500">{[contact.contactEmail, contact.contactPhone].filter(Boolean).join(" · ")}</p> : null}
            </div>}
          </div>
          <FieldControlled
            label="Proyecto"
            value={project}
            onChange={setProject}
            placeholder="Ej.: Modernización tablero MCC"
          />
          <div className="space-y-2">
            <Label>Moneda</Label>
            <select
              value={quoteCurrency}
              onChange={(event) => {
                if (!lines.length && !materialGroups.length) setQuoteCurrency(event.target.value);
                else
                  toast.error("Quite las partidas y listas antes de cambiar la moneda.");
              }}
              className="h-10 w-full rounded-md border bg-white px-3 text-sm"
            >
              {["CLP", "USD", "EUR", "UF"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </div>
          <FieldControlled label="Fecha de emisión" value={issueDate} onChange={setIssueDate} type="date" />
        </div>
        {!quote && <TemplatePicker version={templatesVersion} onApply={requestTemplate} />}
        <div className="rounded-xl border bg-slate-50 p-4">
          <div className="mb-3 flex flex-col gap-2 sm:flex-row">
            <select
              value={catalogId}
              onChange={(e) => setCatalogId(e.target.value)}
              className="h-10 flex-1 rounded-md border bg-white px-3 text-sm"
            >
              <option value="">Agregar desde biblioteca…</option>
              {data.catalogItems.map((i) => (
                <option key={i.publicId} value={i.publicId}>
                  {i.code} · {i.name} ({i.currency})
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="outline"
              onClick={addCatalog}
              disabled={!catalogId}
            >
              <PackagePlus /> Agregar partida
            </Button>
            <Button type="button" variant="outline" onClick={addManualLine}>
              <Plus /> Partida manual
            </Button>
          </div>
          {lines.length ? (
            <Table className="quote-lines-table min-w-[1020px] table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[330px]">Partida</TableHead>
                  <TableHead className="w-[85px]">Cant.</TableHead>
                  <TableHead className="w-[90px]">Unidad</TableHead>
                  <TableHead className="w-[135px]">Costo unit.</TableHead>
                  <TableHead className="w-[135px]">Venta unit.</TableHead>
                  <TableHead className="w-[120px] text-right">Subtotal</TableHead>
                  <TableHead className="w-[125px] text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.map((line, index) => (
                  <TableRow key={line.rowId}>
                    <TableCell data-label="Partida" className="whitespace-normal">
                      <Input
                        value={line.name}
                        onChange={(event) => updateLine(index, { name: event.target.value })}
                        className="w-full min-w-0 bg-white font-medium"
                        aria-label={`Nombre de partida ${index + 1}`}
                      />
                      <Input
                        value={line.detail || ""}
                        onChange={(event) => updateLine(index, { detail: event.target.value })}
                        className="mt-2 w-full min-w-0 bg-white text-xs"
                        placeholder="Descripción o alcance"
                        aria-label={`Detalle de partida ${index + 1}`}
                      />
                    </TableCell>
                    <TableCell data-label="Cantidad">
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        aria-label={`Cantidad de partida ${index + 1}`}
                        value={line.quantity}
                        onChange={(e) => updateLine(index, { quantity: Number(e.target.value) })}
                        className="w-full min-w-0 bg-white"
                      />
                    </TableCell>
                    <TableCell data-label="Unidad">
                      <Input value={line.unit} onChange={(event) => updateLine(index, { unit: event.target.value })} className="w-full min-w-0 bg-white" aria-label={`Unidad de partida ${index + 1}`} />
                    </TableCell>
                    <TableCell data-label="Costo neto" className="bg-blue-50 text-blue-800">
                      <Input type="number" min="0" step="0.01" value={line.unitCost} onChange={(event) => updateLine(index, { unitCost: Number(event.target.value) })} className="w-full min-w-0 bg-white" aria-label={`Costo unitario de partida ${index + 1}`} />
                    </TableCell>
                    <TableCell data-label="Venta neta">
                      <Input type="number" min="0" step="0.01" value={line.unitPrice} onChange={(event) => updateLine(index, { unitPrice: Number(event.target.value) })} className="w-full min-w-0 bg-white" aria-label={`Precio unitario de partida ${index + 1}`} />
                    </TableCell>
                    <TableCell data-label="Subtotal" className="text-right font-medium">
                      {money(line.quantity * line.unitPrice, quoteCurrency)}
                    </TableCell>
                    <TableCell data-label="Acciones">
                      <div className="flex justify-end gap-1">
                        <Button type="button" variant="ghost" size="icon-xs" onClick={() => moveLine(index, -1)} disabled={index === 0} aria-label="Mover partida arriba"><ArrowUp /></Button>
                        <Button type="button" variant="ghost" size="icon-xs" onClick={() => moveLine(index, 1)} disabled={index === lines.length - 1} aria-label="Mover partida abajo"><ArrowDown /></Button>
                        <Button type="button" variant="ghost" size="icon-xs" onClick={() => duplicateLine(index)} aria-label="Duplicar partida"><Copy /></Button>
                        {canSaveToLibrary && !line.sourceCatalogItemPublicId && <Button type="button" variant="ghost" size="icon-xs" title="Guardar en la biblioteca" aria-label={`Guardar partida ${index + 1} en la biblioteca`} onClick={() => setLibraryTarget({ kind: "line", rowId: line.rowId, draft: { name: line.name, detail: line.detail || "", unit: line.unit, unitCost: line.unitCost, unitPrice: line.unitPrice } })}><BookmarkPlus /></Button>}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => setLines((current) => current.filter((_, position) => position !== index))}
                          aria-label="Quitar partida"
                        >
                          <X />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="py-8 text-center text-sm text-slate-500">
              Agregue partidas desde la biblioteca de precios.
            </div>
          )}
        </div>
        <BundlePicker currency={quoteCurrency} existing={lines} groupedCatalogIds={materialGroups.flatMap(g => g.materials.map(m => m.catalogItemPublicId))} onApply={copies => setLines(current => [...current, ...copies.map(line => ({ ...line, rowId: crypto.randomUUID() }))])} />
        <MaterialGroupsEditor onSaveToLibrary={canSaveToLibrary ? (group, material) => setLibraryTarget({ kind: "material", groupId: group.id, materialId: material.id, draft: { name: material.description, detail: material.specification, unit: material.unit, unitCost: material.unitCost, unitPrice: material.unitCost, supplier: material.supplier } }) : undefined} groups={materialGroups} onChange={setMaterialGroups} catalog={data.catalogItems.filter(item => !lines.some(line => line.sourceCatalogItemPublicId === item.publicId))} currency={quoteCurrency} economic={economic} />
        {materialCalculationError && <p role="alert" className="text-sm text-red-700">{materialCalculationError}</p>}
        <SaveToLibraryDialog
          draft={libraryTarget?.draft ?? null}
          currency={quoteCurrency}
          catalog={data.catalogItems}
          onOpenChange={(next) => { if (!next) setLibraryTarget(null); }}
          onSaved={(saved) => {
            const target = libraryTarget;
            if (target?.kind === "line") setLines((current) => current.map((line) => line.rowId === target.rowId ? { ...line, sourceCatalogItemPublicId: saved.publicId } : line));
            if (target?.kind === "material") setMaterialGroups((current) => current.map((group) => group.id === target.groupId ? { ...group, materials: group.materials.map((item) => item.id === target.materialId ? { ...item, catalogItemPublicId: saved.publicId, code: item.code || saved.code } : item) } : group));
            onLibraryChanged();
          }}
        />
        <div className="grid gap-4 md:grid-cols-[1fr_320px]">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Metric
              label="Costo directo"
              value={money(calculated.directCost, quoteCurrency)}
            />
            <Metric
              label="Costo interno"
              value={money(calculated.internalCost, quoteCurrency)}
            />
            <Metric
              label="Utilidad"
              value={money(calculated.estimatedProfit, quoteCurrency)}
            />
            <Metric
              label="Margen"
              value={`${calculated.marginPercent.toFixed(1)}%`}
              negative={calculated.marginPercent < 0}
            />
          </div>
          <div className="rounded-xl bg-slate-950 p-4 text-white">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="text-xs uppercase tracking-wider text-slate-400">
                  Total con IVA
                </div>
                <div className="mt-1 text-2xl font-bold">
                  {money(calculated.total, quoteCurrency)}
                </div>
              </div>
              <div className="w-24">
                <Label className="text-xs text-slate-400">Descuento %</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={discount}
                  onChange={(e) => setDiscount(Number(e.target.value))}
                  className="mt-1 border-white/20 bg-white/10 text-white"
                />
              </div>
            </div>
          </div>
        </div>
        <Card className="border-slate-200 bg-slate-50/70">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Condiciones y cálculo comercial</CardTitle>
            <CardDescription>Estos parámetros quedan congelados con cada versión de la cotización.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FieldControlled label="IVA (%)" value={String(taxPercent)} onChange={(value) => setTaxPercent(Number(value))} type="number" />
            <FieldControlled label="Gastos generales (%)" value={String(overheadPercent)} onChange={(value) => setOverheadPercent(Number(value))} type="number" />
            <FieldControlled label="Contingencia (%)" value={String(contingencyPercent)} onChange={(value) => setContingencyPercent(Number(value))} type="number" />
            <FieldControlled label="Margen objetivo (%)" value={String(targetMarginPercent)} onChange={(value) => setTargetMarginPercent(Number(value))} type="number" />
            <FieldControlled label="Redondeo" value={String(roundingMultiple)} onChange={(value) => setRoundingMultiple(Number(value))} type="number" />
            <FieldControlled label="Validez (días)" value={String(validityDays)} onChange={(value) => setValidityDays(Number(value))} type="number" />
            <div className="sm:col-span-2 lg:col-span-3 grid gap-4 md:grid-cols-2">
              <div className="space-y-2"><Label>Condición de pago</Label><textarea value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)} className="min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm" /></div>
              <div className="space-y-2"><Label>Plazo o condición de entrega</Label><textarea value={deliveryTerms} onChange={(event) => setDeliveryTerms(event.target.value)} className="min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm" /></div>
            </div>
            <div className="space-y-2 sm:col-span-2 lg:col-span-3"><Label>Validación técnica</Label><textarea value={technicalValidation} maxLength={4000} onChange={(event) => setTechnicalValidation(event.target.value)} placeholder="Condiciones que deben verificarse antes del suministro o montaje…" className="min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm" /></div>
            <div className="space-y-2 sm:col-span-2 lg:col-span-3"><Label>Alcance y exclusiones</Label><textarea value={scopeExclusions} maxLength={4000} onChange={(event) => setScopeExclusions(event.target.value)} placeholder="Qué incluye y qué queda fuera de la oferta…" className="min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm" /></div>
            <div className="space-y-2 sm:col-span-2 lg:col-span-3"><Label>Observaciones comerciales</Label><textarea value={notes} onChange={(event) => setNotes(event.target.value)} className="min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm" /></div>
          </CardContent>
        </Card>
        <SaveTemplateDialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen} online={online} suggestedName={project} buildContent={templateContent} onSaved={onTemplateSaved} />
        <AlertDialog open={Boolean(pendingTemplate)} onOpenChange={(next) => { if (!next) setPendingTemplate(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Reemplazar el contenido por «{pendingTemplate?.name}»?</AlertDialogTitle>
              <AlertDialogDescription>Las partidas, listas de materiales y condiciones de este borrador se reemplazarán por las de la plantilla. El cliente y el proyecto se mantienen.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Mantener mi borrador</AlertDialogCancel>
              <AlertDialogAction onClick={() => { if (pendingTemplate) loadTemplate(pendingTemplate); setPendingTemplate(null); }}>Reemplazar con la plantilla</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <DialogFooter>
          <Button variant="outline" onClick={() => setTemplateDialogOpen(true)} disabled={!hasContent || Boolean(materialCalculationError)} className="sm:mr-auto">
            <LayoutTemplate /> Guardar como plantilla
          </Button>
          <Button variant="outline" onClick={() => requestClose(false)}>
            Cancelar
          </Button>
          <Button
            onClick={save}
            disabled={saving || (!lines.length && !materialGroups.length) || Boolean(materialCalculationError)}
            className="bg-blue-600 text-white hover:bg-blue-700"
          >
            {saving ? (
              <Loader2 className="animate-spin" />
            ) : online ? (
              <Cloud />
            ) : (
              <Smartphone />
            )}
            {online ? (quote ? "Actualizar borrador" : "Guardar cotización") : "Guardar para sincronizar"}
          </Button>
        </DialogFooter>
        <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Descartar los cambios de esta cotización?</AlertDialogTitle>
              <AlertDialogDescription>Todavía no están guardados. Si sale ahora, se perderán las partidas, listas y condiciones que ingresó.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Seguir editando</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={() => { setConfirmClose(false); onOpenChange(false); }}>Descartar cambios</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        </div>}
      </DialogContent>
    </Dialog>
  );
}

function QuoteFlowDialog({
  quote,
  company,
  events,
  actor,
  canFlow,
  canApprove,
  canDocument,
  onEdit,
  onOpenChange,
  onSaved,
}: {
  quote: Quote | null;
  company: Record<string, unknown>;
  events: QuoteEvent[];
  actor: string;
  canFlow: boolean;
  canApprove: boolean;
  canDocument: boolean;
  onEdit: (quote: Quote) => void;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [detail, setDetail] = useState("");
  const [responsible, setResponsible] = useState("");
  const [working, setWorking] = useState<string | null>(null);
  if (!quote) return null;
  const orderCreated = events.some(
    (event) => event.eventType === "ORDEN_TRABAJO_CREADA",
  );
  const run = async (
    action: "lock" | "revision" | "approve" | "create_order",
  ) => {
    if (action === "revision" && !detail.trim()) {
      toast.error("Indique el motivo de la revisión.");
      return;
    }
    setWorking(action);
    try {
      const result = await api<{ message: string }>("/api/quote-flow", {
        method: "POST",
        body: JSON.stringify({
          action,
          quotePublicId: quote.publicId,
          actor,
          detail,
          responsible,
        }),
      });
      toast.success(result.message);
      onOpenChange(false);
      await onSaved();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No fue posible completar la acción.",
      );
    } finally {
      setWorking(null);
    }
  };
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Flujo comercial · {quote.number}</DialogTitle>
          <DialogDescription>
            {quote.clientName} · {quote.project}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-4">
          <FlowStep icon={FilePlus2} label="Borrador" active />
          <FlowStep
            icon={LockKeyhole}
            label="Congelada"
            active={quote.locked}
          />
          <FlowStep
            icon={Stamp}
            label="Aprobada"
            active={quote.status === "Aprobada"}
          />
          <FlowStep
            icon={ClipboardCheck}
            label="Orden creada"
            active={orderCreated}
          />
        </div>
        <div className="grid gap-4 md:grid-cols-[1fr_280px]">
          <div className="space-y-4">
            <div className="rounded-xl border bg-slate-50 p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Usuario que ejecuta la acción</Label>
                  <Input value={actor} disabled className="bg-slate-100" />
                </div>
                <FieldControlled
                  label="Referencia operativa (opcional)"
                  value={responsible}
                  onChange={setResponsible}
                  placeholder="Ej.: Taller eléctrico"
                />
              </div>
              {quote.status === "Aprobada" && !orderCreated && (
                <p className="mt-3 text-xs text-slate-500">Después de crear la orden, asígnela a un usuario activo desde Órdenes de trabajo.</p>
              )}
              <div className="mt-4 space-y-2">
                <Label>Motivo, referencia u observación</Label>
                <textarea
                  value={detail}
                  onChange={(event) => setDetail(event.target.value)}
                  placeholder="Ej.: OC-2026-045 o cambios solicitados por el cliente"
                  className="min-h-20 w-full rounded-md border bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {canFlow && !quote.locked && quote.status === "Borrador" && (
                <ActionButton
                  icon={PenLine}
                  title="Editar borrador"
                  note="Modifique partidas y condiciones antes de congelar."
                  working={false}
                  onClick={() => onEdit(quote)}
                />
              )}
              {canFlow && !quote.locked && (
                <ActionButton
                  icon={LockKeyhole}
                  title="Congelar versión"
                  note="Bloquea el documento enviado."
                  working={working === "lock"}
                  onClick={() => run("lock")}
                />
              )}
              {canFlow && quote.locked && (
                <ActionButton
                  icon={GitBranch}
                  title="Crear revisión"
                  note="Genera una copia R01, R02…"
                  working={working === "revision"}
                  onClick={() => run("revision")}
                />
              )}
              {canApprove && quote.locked && quote.status !== "Aprobada" && (
                <ActionButton
                  icon={Stamp}
                  title="Registrar aprobación"
                  note="Guarda identidad y referencia."
                  working={working === "approve"}
                  onClick={() => run("approve")}
                />
              )}
              {canApprove && quote.status === "Aprobada" && !orderCreated && (
                <ActionButton
                  icon={ClipboardCheck}
                  title="Crear orden de trabajo"
                  note="Usa esta revisión aprobada."
                  working={working === "create_order"}
                  onClick={() => run("create_order")}
                />
              )}
            </div>
          </div>
          <div className="space-y-4">
            <div className="rounded-xl border p-4">
              <div className="mb-3 text-sm font-semibold">Trazabilidad</div>
              <div className="space-y-3">
                {events.length ? (
                  events.map((event) => (
                    <div key={event.publicId} className="flex gap-3 text-sm">
                      <div className="mt-1 size-2 shrink-0 rounded-full bg-amber-400" />
                      <div>
                        <div className="font-medium">
                          {event.eventType.replaceAll("_", " ")}
                        </div>
                        <div className="text-xs text-slate-500">
                          {event.actor || "Sistema"} ·{" "}
                          {event.createdAt.slice(0, 16).replace("T", " ")}
                        </div>
                        {event.detail && (
                          <div className="mt-1 text-xs text-slate-600">
                            {event.detail}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-sm text-slate-500">
                    Aún no existen eventos para esta versión.
                  </div>
                )}
              </div>
            </div>
            {canDocument && <QuoteMaterialsPanel key={quote.publicId} quotePublicId={quote.publicId} quoteNumber={quote.number} project={quote.project} company={company} />}
            {canDocument && (
              <DocumentsPanel
                entityType="quote"
                entityPublicId={quote.publicId}
                actor={actor}
                canGenerate={quote.locked}
                blockedMessage="Congele la versión para emitir un PDF controlado."
              />
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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

function QueueDialog({
  open,
  operations,
  online,
  syncing,
  onOpenChange,
  onRetry,
  onDiscard,
  onSync,
}: {
  open: boolean;
  operations: StoredOperation[];
  online: boolean;
  syncing: boolean;
  onOpenChange: (open: boolean) => void;
  onRetry: (id: string) => void;
  onDiscard: (id: string) => void;
  onSync: () => void;
}) {
  const [discarding, setDiscarding] = useState<StoredOperation | null>(null);
  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ListChecks className="size-5 text-amber-600" /> Cola de trabajo offline
            </DialogTitle>
            <DialogDescription>
              Cambios guardados en este dispositivo para el usuario actual. Los elementos con error pueden reintentarse o descartarse.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {operations.length ? operations.map((operation) => (
              <div key={operation.id} className="rounded-xl border bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {syncOperationLabel(operation.type)}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {new Date(operation.createdAt).toLocaleString("es-CL")} · {operation.attempts} intento{operation.attempts === 1 ? "" : "s"}
                    </div>
                    {operation.lastError && (
                      <div className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                        {operation.lastError}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!online || syncing}
                      onClick={() => onRetry(operation.id)}
                    >
                      <RotateCcw /> Reintentar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => setDiscarding(operation)}
                    >
                      Descartar
                    </Button>
                  </div>
                </div>
              </div>
            )) : (
              <div className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">
                No hay cambios pendientes para este usuario.
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cerrar</Button>
            <Button disabled={!online || syncing || !operations.length} onClick={onSync}>
              <RefreshCw className={syncing ? "animate-spin" : ""} /> Sincronizar todo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={Boolean(discarding)} onOpenChange={(next) => { if (!next) setDiscarding(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Descartar este cambio pendiente?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará del dispositivo y no se enviará al servidor. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (discarding) onDiscard(discarding.id);
                setDiscarding(null);
              }}
            >
              Descartar cambio
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

