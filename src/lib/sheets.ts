import { extractTrailingSequence } from "./format";
import type {
  AppSettings,
  CreditEntry,
  FavouriteCustomer,
  MenuItem,
  Order,
  RemoteSyncState,
  SheetLedgerRow,
} from "./types";
import { GOOGLE_APPS_SCRIPT_CODE } from "./appsScriptTemplate";

export { GOOGLE_APPS_SCRIPT_CODE };

async function postToAppsScript<T>(
  scriptUrl: string,
  payload: unknown
): Promise<{ ok: boolean; data?: T; error?: string }> {
  const trimmed = scriptUrl.trim();
  if (!trimmed) {
    return { ok: false, error: "Google Sheets Web App URL not configured" };
  }

  try {
    const res = await fetch(trimmed, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }

    const data = (await res.json()) as T & { ok?: boolean; error?: string };
    if (data && data.ok === false) {
      return { ok: false, error: data.error || "Apps Script returned error" };
    }
    return { ok: true, data };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Network error syncing with Google Sheet",
    };
  }
}

export async function syncOrderUpsertToSheet(
  scriptUrl: string,
  order: Order,
  businessDate: string
): Promise<{
  ok: boolean;
  syncVersion?: number;
  order?: Order;
  nextOrderSequence?: number;
  stale?: boolean;
  deleted?: boolean;
  error?: string;
}> {
  const res = await postToAppsScript<{
    syncVersion?: number;
    order?: Order;
    nextOrderSequence?: number;
    stale?: boolean;
    deleted?: boolean;
  }>(scriptUrl, {
    action: "upsert_order",
    businessDate,
    order,
  });
  return {
    ok: res.ok,
    syncVersion: res.data?.syncVersion,
    order: res.data?.order,
    nextOrderSequence: res.data?.nextOrderSequence,
    stale: res.data?.stale,
    deleted: res.data?.deleted,
    error: res.error,
  };
}

export async function syncCreditUpsertToSheet(
  scriptUrl: string,
  credit: CreditEntry
): Promise<{
  ok: boolean;
  syncVersion?: number;
  credit?: CreditEntry;
  nextOrderSequence?: number;
  deleted?: boolean;
  error?: string;
}> {
  const res = await postToAppsScript<{
    syncVersion?: number;
    credit?: CreditEntry;
    nextOrderSequence?: number;
    deleted?: boolean;
  }>(scriptUrl, {
    action: "upsert_credit",
    credit,
  });
  return {
    ok: res.ok,
    syncVersion: res.data?.syncVersion,
    credit: res.data?.credit,
    nextOrderSequence: res.data?.nextOrderSequence,
    deleted: res.data?.deleted,
    error: res.error,
  };
}

export async function syncMenuItemsToSheet(
  scriptUrl: string,
  items: MenuItem[],
  replaceAll = false
): Promise<{ ok: boolean; menuItems?: MenuItem[]; error?: string }> {
  const res = await postToAppsScript<{ menuItems?: MenuItem[] }>(scriptUrl, {
    action: "upsert_menu",
    items,
    replaceAll,
  });
  return {
    ok: res.ok,
    menuItems: res.data?.menuItems,
    error: res.error,
  };
}

export async function syncFavouritesToSheet(
  scriptUrl: string,
  items: FavouriteCustomer[],
  replaceAll = false
): Promise<{
  ok: boolean;
  favouriteCustomers?: FavouriteCustomer[];
  error?: string;
}> {
  const res = await postToAppsScript<{
    favouriteCustomers?: FavouriteCustomer[];
  }>(scriptUrl, {
    action: "upsert_favourites",
    items,
    replaceAll,
  });
  return {
    ok: res.ok,
    favouriteCustomers: res.data?.favouriteCustomers,
    error: res.error,
  };
}

export async function syncOrderSequenceToSheet(
  scriptUrl: string,
  nextOrderSequence: number,
  orderSequenceUpdatedAt: string
): Promise<{
  ok: boolean;
  nextOrderSequence?: number;
  orderSequenceUpdatedAt?: string;
  error?: string;
}> {
  const res = await postToAppsScript<{
    nextOrderSequence?: number;
    orderSequenceUpdatedAt?: string;
  }>(scriptUrl, {
    action: "set_order_sequence",
    nextOrderSequence: Math.max(1, Math.floor(nextOrderSequence || 1)),
    orderSequenceUpdatedAt,
  });
  if (res.ok && res.data?.nextOrderSequence === undefined) {
    return {
      ok: false,
      error:
        "Connected Google Apps Script is outdated (missing v14 set_order_sequence). Re-copy Code.gs & deploy a New version in Settings.",
    };
  }
  return {
    ok: res.ok,
    nextOrderSequence: res.data?.nextOrderSequence,
    orderSequenceUpdatedAt: res.data?.orderSequenceUpdatedAt,
    error: res.error,
  };
}

export async function syncSettingsToSheet(
  scriptUrl: string,
  settings: AppSettings,
  options?: {
    includeApiKeys?: boolean;
    includeUpiVpa?: boolean;
    includeAuth?: boolean;
    forceOrderSequence?: boolean;
  }
): Promise<{ ok: boolean; error?: string }> {
  const includeKeys = Boolean(options?.includeApiKeys);
  const includeUpiVpa = Boolean(options?.includeUpiVpa);
  const includeAuth = Boolean(options?.includeAuth);
  const forceOrderSeq = Boolean(options?.forceOrderSequence);
  const res = await postToAppsScript(scriptUrl, {
    action: "save_settings",
    settings: {
      cafeName: settings.cafeName,
      logoText: settings.logoText,
      logoImageUrl: settings.logoImageUrl,
      showHeaderLogoText: Boolean(settings.showHeaderLogoText),
      currencySymbol: settings.currencySymbol,
      gstRate: settings.gstRate,
      defaultCountryCode: settings.defaultCountryCode,
      archiveSpreadsheetInput: settings.archiveSpreadsheetInput,
      nextOrderSequence: settings.nextOrderSequence,
      orderSequenceUpdatedAt: settings.orderSequenceUpdatedAt || "",
      ...(forceOrderSeq ? { forceOrderSequence: true } : {}),
      businessOpen: settings.businessOpen !== false,
      instagramUrl: settings.instagramUrl ?? "",
      googleBusinessUrl: settings.googleBusinessUrl ?? "",
      whatsappPreviewUrl: settings.whatsappPreviewUrl ?? "",
      siteBaseUrl: settings.siteBaseUrl ?? "",
      ...(includeUpiVpa ? { upiVpa: settings.upiVpa ?? "" } : {}),
      ...(includeKeys
        ? {
            spooApiKey: settings.spooApiKey ?? "",
            spooApiKeyBackup1: settings.spooApiKeyBackup1 ?? "",
            spooApiKeyBackup2: settings.spooApiKeyBackup2 ?? "",
          }
        : {}),
      ...(includeAuth
        ? {
            authUsername: settings.authUsername ?? "",
            authPassword: settings.authPassword ?? "",
          }
        : {}),
      menuCategories: settings.menuCategories,
      configUpdatedAt: settings.configUpdatedAt,
    },
  });
  return { ok: res.ok, error: res.error };
}

export async function triggerRemoteMidnightReset(
  scriptUrl: string,
  businessDate: string
): Promise<RemoteSyncState> {
  const res = await postToAppsScript<RemoteSyncState>(scriptUrl, {
    action: "midnight_reset",
    businessDate,
  });
  if (!res.ok || !res.data) {
    return {
      ok: false,
      businessDate,
      lastResetDate: businessDate,
      nextOrderSequence: 1,
      liveOrders: [],
      menuItems: [],
      error: res.error,
    };
  }
  return res.data;
}

export async function triggerWorkbookMigration(
  scriptUrl: string
): Promise<{
  ok: boolean;
  migratedRows?: number;
  archiveTabsMigrated?: number;
  error?: string;
}> {
  const res = await postToAppsScript<{
    migratedRows?: number;
    archiveTabsMigrated?: number;
  }>(scriptUrl, {
    action: "migrate_workbooks",
  });
  return {
    ok: res.ok,
    migratedRows: res.data?.migratedRows || 0,
    archiveTabsMigrated: res.data?.archiveTabsMigrated || 0,
    error: res.error,
  };
}

export async function triggerClearAllOrders(
  scriptUrl: string,
  clearedAt: string,
  businessDate: string
): Promise<RemoteSyncState> {
  const res = await postToAppsScript<RemoteSyncState>(scriptUrl, {
    action: "clear_orders",
    clearedAt,
    businessDate,
  });
  if (!res.ok || !res.data) {
    return {
      ok: false,
      businessDate,
      lastResetDate: businessDate,
      nextOrderSequence: 1,
      liveOrders: [],
      menuItems: [],
      error: res.error,
    };
  }
  return res.data;
}

export async function triggerResetWorkbook1(
  scriptUrl: string,
  resetAt: string,
  businessDate: string
): Promise<RemoteSyncState> {
  const res = await postToAppsScript<RemoteSyncState>(scriptUrl, {
    action: "reset_workbook",
    resetAt,
    businessDate,
  });
  if (!res.ok || !res.data) {
    return {
      ok: false,
      businessDate,
      lastResetDate: businessDate,
      nextOrderSequence: 1,
      liveOrders: [],
      menuItems: [],
      error: res.error,
    };
  }
  return res.data;
}

export async function triggerArchiveFinishedMonths(
  scriptUrl: string,
  businessDate: string
): Promise<{
  ok: boolean;
  archivedCount: number;
  skippedNoWorkbook2?: boolean;
  error?: string;
}> {
  const res = await postToAppsScript<{
    archivedCount?: number;
    skippedNoWorkbook2?: boolean;
  }>(scriptUrl, {
    action: "archive_months",
    businessDate,
  });
  return {
    ok: res.ok,
    archivedCount: res.data?.archivedCount || 0,
    skippedNoWorkbook2: res.data?.skippedNoWorkbook2,
    error: res.error,
  };
}

export async function pushAllStateToSheet(
  scriptUrl: string,
  payload: {
    businessDate: string;
    menuItems: MenuItem[];
    favouriteCustomers: FavouriteCustomer[];
    orders: Order[];
    credits?: CreditEntry[];
  }
): Promise<RemoteSyncState> {
  const res = await postToAppsScript<RemoteSyncState>(scriptUrl, {
    action: "push_all",
    ...payload,
  });
  if (!res.ok || !res.data) {
    return {
      ok: false,
      businessDate: payload.businessDate,
      lastResetDate: payload.businessDate,
      nextOrderSequence: 1,
      liveOrders: [],
      menuItems: [],
      error: res.error,
    };
  }
  return res.data;
}

export async function fetchRemoteSyncState(
  scriptUrl: string,
  businessDate: string
): Promise<RemoteSyncState> {
  const trimmed = scriptUrl.trim();
  if (!trimmed) {
    return {
      ok: false,
      businessDate,
      lastResetDate: businessDate,
      nextOrderSequence: 1,
      liveOrders: [],
      menuItems: [],
      error: "Google Sheets Web App URL not configured",
    };
  }

  try {
    const url = new URL(trimmed);
    url.searchParams.set("action", "sync");
    url.searchParams.set("businessDate", businessDate);
    url.searchParams.set("_t", String(Date.now()));
    const res = await fetch(url.toString(), { method: "GET", cache: "no-store" });
    if (!res.ok) {
      return {
        ok: false,
        businessDate,
        lastResetDate: businessDate,
        nextOrderSequence: 1,
        liveOrders: [],
        menuItems: [],
        error: `HTTP ${res.status}`,
      };
    }
    const data = (await res.json()) as RemoteSyncState;
    if (!data || data.ok === false) {
      return {
        ok: false,
        businessDate,
        lastResetDate: businessDate,
        nextOrderSequence: 1,
        liveOrders: [],
        menuItems: [],
        error: data?.error || "Sync endpoint returned error",
      };
    }
    return data;
  } catch (err) {
    return {
      ok: false,
      businessDate,
      lastResetDate: businessDate,
      nextOrderSequence: 1,
      liveOrders: [],
      menuItems: [],
      error: err instanceof Error ? err.message : "Failed to reach sync server",
    };
  }
}

export async function fetchOrdersFromSheet(
  scriptUrl: string
): Promise<{ ok: boolean; rows: SheetLedgerRow[]; error?: string }> {
  const trimmed = scriptUrl.trim();
  if (!trimmed) {
    return {
      ok: false,
      rows: [],
      error: "Google Sheets Web App URL not configured",
    };
  }

  try {
    const url = new URL(trimmed);
    url.searchParams.set("action", "list");
    url.searchParams.set("_t", String(Date.now()));
    const res = await fetch(url.toString(), { method: "GET", cache: "no-store" });
    if (!res.ok) {
      return { ok: false, rows: [], error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      rows?: SheetLedgerRow[];
      error?: string;
    };
    if (!data || data.ok === false) {
      return {
        ok: false,
        rows: [],
        error: data?.error || "Failed to read Workbook 1 SalesLedger",
      };
    }
    return { ok: true, rows: Array.isArray(data.rows) ? data.rows : [] };
  } catch (err) {
    return {
      ok: false,
      rows: [],
      error:
        err instanceof Error
          ? err.message
          : "Failed to connect to Workbook 1",
    };
  }
}

export async function fetchArchiveOrdersFromWorkbook2(
  scriptUrl: string
): Promise<{
  ok: boolean;
  rows: SheetLedgerRow[];
  needsArchiveWorkbook?: boolean;
  error?: string;
}> {
  const trimmed = scriptUrl.trim();
  if (!trimmed) {
    return {
      ok: false,
      rows: [],
      error: "Google Sheets Web App URL not configured",
    };
  }

  try {
    const url = new URL(trimmed);
    url.searchParams.set("action", "list_archive");
    url.searchParams.set("_t", String(Date.now()));
    const res = await fetch(url.toString(), { method: "GET", cache: "no-store" });
    if (!res.ok) {
      return { ok: false, rows: [], error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      rows?: SheetLedgerRow[];
      needsArchiveWorkbook?: boolean;
      error?: string;
    };
    if (!data || data.ok === false) {
      return {
        ok: false,
        rows: [],
        error: data?.error || "Failed to read Archive Workbook (Workbook 2)",
      };
    }
    return {
      ok: true,
      rows: Array.isArray(data.rows) ? data.rows : [],
      needsArchiveWorkbook: data.needsArchiveWorkbook,
    };
  } catch (err) {
    return {
      ok: false,
      rows: [],
      error:
        err instanceof Error
          ? err.message
          : "Failed to connect to Archive Workbook (Workbook 2)",
    };
  }
}

export async function fetchOrderInvoiceById(
  scriptUrl: string,
  orderIdOrNumber: string
): Promise<{
  ok: boolean;
  found: boolean;
  order?: Order;
  config?: Partial<AppSettings>;
  error?: string;
}> {
  const trimmed = scriptUrl.trim();
  const target = orderIdOrNumber.trim();
  if (!trimmed || !target) {
    return { ok: false, found: false, error: "Missing script URL or Order ID" };
  }

  const normalizeTarget = (val: string) => {
    const clean = val.trim().replace(/^#/, "");
    const seq = extractTrailingSequence(clean);
    return { raw: clean.toLowerCase(), seq };
  };
  const wanted = normalizeTarget(target);
  const matchesId = (candidateId?: string, candidateNum?: string) => {
    if (candidateId && candidateId.trim().toLowerCase() === wanted.raw) return true;
    if (candidateNum) {
      const c = normalizeTarget(candidateNum);
      if (c.raw === wanted.raw || (wanted.seq > 0 && c.seq === wanted.seq)) return true;
    }
    return false;
  };

  try {
    const url = new URL(trimmed);
    url.searchParams.set("action", "get_order");
    url.searchParams.set("id", target);
    url.searchParams.set("_t", String(Date.now()));
    const res = await fetch(url.toString(), { method: "GET", cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        found?: boolean;
        order?: Order | null;
        config?: Partial<AppSettings>;
        error?: string;
      };
      if (data && typeof data.found === "boolean") {
        if (data.found && data.order) {
          return { ok: true, found: true, order: data.order, config: data.config };
        }
        return { ok: true, found: false, config: data.config };
      }
    }
  } catch {
    // Fall back below if older Apps Script version doesn't implement get_order
  }

  // Fallback for older Code.gs deployments: query sync + SalesLedger + Workbook 2 Archive
  try {
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}`;
    const [syncRes, ledgerRes] = await Promise.all([
      fetchRemoteSyncState(trimmed, todayKey),
      fetchOrdersFromSheet(trimmed),
    ]);

    if (syncRes.ok) {
      const liveMatch = (syncRes.liveOrders || []).find(
        (o) => !o.deleted && matchesId(o.id, o.orderNumber)
      );
      if (liveMatch) {
        return { ok: true, found: true, order: liveMatch, config: syncRes.config };
      }
      const creditMatch = (syncRes.unpaidCredits || []).find(
        (c) => !c.deleted && matchesId(c.id, c.orderNumber)
      );
      if (creditMatch) {
        return {
          ok: true,
          found: true,
          config: syncRes.config,
          order: {
            ...creditMatch,
            paymentMethod: "UPI",
            status: "pending",
            notes: creditMatch.notes
              ? `Unpaid Credit • ${creditMatch.notes}`
              : "Unpaid Credit (Pay Later)",
          },
        };
      }
    }

    const rowToOrder = (r: SheetLedgerRow): Order => ({
      id: r.orderNumber,
      businessDate: (r.timestamp || "").slice(0, 10) || todayKey,
      orderNumber: r.orderNumber,
      orderSequence: extractTrailingSequence(r.orderNumber),
      customerName: r.customerName || "Customer",
      whatsappNumber: r.whatsappNumber || "",
      paymentMethod:
        r.paymentMethod === "Cash" || r.paymentMethod === "Both"
          ? r.paymentMethod
          : "UPI",
      items:
        Array.isArray(r.items) && r.items.length > 0
          ? r.items.map((it, idx) => ({
              menuItemId: `sheet_${r.orderNumber}_${idx}`,
              name: it.name,
              unitPrice: Number(it.unitPrice) || 0,
              quantity: Number(it.quantity) || 1,
            }))
          : [
              {
                menuItemId: `sheet_${r.orderNumber}_summary`,
                name: r.itemizedList || "Order Items",
                unitPrice: Number(r.subtotal) || Number(r.total) || 0,
                quantity: 1,
              },
            ],
      subtotal: Number(r.subtotal) || 0,
      gstRate: Number(r.gstRate) || 0,
      gstAmount: Number(r.gst) || 0,
      total: Number(r.total) || 0,
      ...(r.notes?.trim() ? { notes: r.notes.trim() } : {}),
      status: "completed",
      createdAt: r.timestamp || new Date().toISOString(),
      completedAt: r.timestamp || new Date().toISOString(),
      updatedAt: r.timestamp || new Date().toISOString(),
      sheetSyncStatus: "synced",
    });

    if (ledgerRes.ok) {
      const ledgerMatch = ledgerRes.rows.find((r) => matchesId(undefined, r.orderNumber));
      if (ledgerMatch) {
        return {
          ok: true,
          found: true,
          order: rowToOrder(ledgerMatch),
          config: syncRes.config,
        };
      }
    }

    const archiveRes = await fetchArchiveOrdersFromWorkbook2(trimmed);
    if (archiveRes.ok) {
      const archiveMatch = archiveRes.rows.find((r) => matchesId(undefined, r.orderNumber));
      if (archiveMatch) {
        return {
          ok: true,
          found: true,
          order: rowToOrder(archiveMatch),
          config: syncRes.config,
        };
      }
    }

    return { ok: true, found: false, config: syncRes.config };
  } catch (err) {
    return {
      ok: false,
      found: false,
      error: err instanceof Error ? err.message : "Failed to fetch invoice from Google Sheets",
    };
  }
}

export async function testSheetConnection(
  scriptUrl: string,
  archiveInput = ""
): Promise<{ ok: boolean; message: string; syncVersion?: number }> {
  const trimmed = scriptUrl.trim();
  if (!trimmed) {
    return {
      ok: false,
      message: "Enter your Google Apps Script Web App URL first.",
    };
  }

  try {
    const url = new URL(trimmed);
    url.searchParams.set("action", "ping");
    if (archiveInput.trim()) {
      url.searchParams.set("archiveInput", archiveInput.trim());
    }
    url.searchParams.set("_t", String(Date.now()));
    const res = await fetch(url.toString(), { method: "GET", cache: "no-store" });
    if (!res.ok) {
      return { ok: false, message: `Server responded with HTTP ${res.status}` };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      sheetName?: string;
      archiveBookName?: string;
      syncVersion?: number;
      error?: string;
    };
    if (data && data.ok) {
      const archiveInfo = data.archiveBookName
        ? ` + Workbook 2 "${data.archiveBookName}"`
        : "";
      return {
        ok: true,
        syncVersion: data.syncVersion,
        message:
          data.syncVersion && data.syncVersion >= 15
            ? `Connected to Workbook 1 "${data.sheetName || "SalesLedger"}"${archiveInfo} (2-Workbook Sync v15)!`
            : `Connected to "${data.sheetName || "SalesLedger"}" — redeploy the updated Code.gs (Manage deployments → New version) to install Sync v15.`,
      };
    }
    return {
      ok: false,
      message: data?.error || "Unexpected response from Apps Script",
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : "Unable to reach Google Apps Script URL",
    };
  }
}
