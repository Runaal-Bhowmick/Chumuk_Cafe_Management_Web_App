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
  items: MenuItem[]
): Promise<{ ok: boolean; menuItems?: MenuItem[]; error?: string }> {
  const res = await postToAppsScript<{ menuItems?: MenuItem[] }>(scriptUrl, {
    action: "upsert_menu",
    items,
  });
  return {
    ok: res.ok,
    menuItems: res.data?.menuItems,
    error: res.error,
  };
}

export async function syncFavouritesToSheet(
  scriptUrl: string,
  items: FavouriteCustomer[]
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
  });
  return {
    ok: res.ok,
    favouriteCustomers: res.data?.favouriteCustomers,
    error: res.error,
  };
}

export async function syncSettingsToSheet(
  scriptUrl: string,
  settings: AppSettings
): Promise<{ ok: boolean; error?: string }> {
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
      businessOpen: settings.businessOpen !== false,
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
          data.syncVersion && data.syncVersion >= 7
            ? `Connected to Workbook 1 "${data.sheetName || "SalesLedger"}"${archiveInfo} (2-Workbook Sync v7)!`
            : `Connected to "${data.sheetName || "SalesLedger"}" — redeploy the updated Code.gs (Manage deployments → New version) to install Sync v7 (with Unpaid Credits sync).`,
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
