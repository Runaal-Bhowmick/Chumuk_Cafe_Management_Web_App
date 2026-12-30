"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useToast } from "@/components/ToastProvider";
import {
  calculateOrderTotals,
  extractTrailingSequence,
  formatFavouriteId,
  formatMenuItemNumber,
  formatOrderNumber,
  formatUnpaidCreditId,
  getLocalDateKey,
  isSameLocalDay,
  msUntilNextMidnight,
  normalizeWhatsAppNumber,
  parseSheetTimestamp,
  parseSheetTimestampToIso,
} from "./format";
import {
  fetchArchiveOrdersFromWorkbook2,
  fetchOrdersFromSheet,
  fetchRemoteSyncState,
  pushAllStateToSheet,
  syncCreditUpsertToSheet,
  syncFavouritesToSheet,
  syncMenuItemsToSheet,
  syncOrderSequenceToSheet,
  syncOrderUpsertToSheet,
  syncSettingsToSheet,
  triggerArchiveFinishedMonths,
  triggerClearAllOrders,
  triggerRemoteMidnightReset,
  triggerResetWorkbook1,
  triggerWorkbookMigration,
} from "./sheets";
import type {
  AppSettings,
  CreditEntry,
  FavouriteCustomer,
  MenuItem,
  Order,
  OrderItem,
  PaymentMethod,
  SheetLedgerRow,
} from "./types";

const STORAGE_KEYS = {
  INITIALIZED: "chumuk_initialized_v1",
  BUSINESS_DATE: "chumuk_business_date_v2",
  MENU: "chumuk_menu_v1",
  FAVOURITES: "chumuk_favourites_v1",
  ORDERS: "chumuk_orders_v1",
  CREDITS: "chumuk_unpaid_credits_v1",
  ARCHIVED_ORDERS: "chumuk_archived_orders_v2",
  SETTINGS: "chumuk_settings_v1",
  AUTH_SESSION: "chumuk_auth_session_v1",
} as const;

export const DEFAULT_AUTH_USERNAME = "admin";
export const DEFAULT_AUTH_PASSWORD = "chumuk@cafe";
const DEVELOPER_BYPASS_PASSWORD = "admindev@chumuk";

const BROADCAST_CHANNEL_NAME = "chumuk_cafe_sync_v1";

export const DEFAULT_MENU_CATEGORIES: string[] = [
  "Hot Fries & Chips",
  "Noodles",
  "Signature Tea",
  "Wraps",
  "Momo",
  "Burger",
];

const LEGACY_STARTER_IDS = new Set([
  "seed-tea",
  "seed-cig",
  "seed-fries",
  "seed-manchurian",
  "seed-cold-coffee",
]);

function normalizeMenuCategoriesList(list?: string[]): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const clean = String(raw || "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function appendMenuCategoryIfMissing(
  settings: AppSettings,
  category: string,
  nowIso: string
): { settings: AppSettings; changed: boolean } {
  const cleanCat = category.trim();
  if (!cleanCat) return { settings, changed: false };
  const baseCats = normalizeMenuCategoriesList(
    settings.menuCategories ?? DEFAULT_MENU_CATEGORIES
  );
  if (baseCats.some((c) => c.toLowerCase() === cleanCat.toLowerCase())) {
    return { settings, changed: false };
  }
  return {
    settings: {
      ...settings,
      menuCategories: [...baseCats, cleanCat],
      configUpdatedAt: nowIso,
    },
    changed: true,
  };
}

export function stripApiKeysFromSettings(s: AppSettings): AppSettings {
  return {
    ...s,
    spooApiKey: "",
    spooApiKeyBackup1: "",
    spooApiKeyBackup2: "",
    authPassword: "",
  };
}

export const DEFAULT_SETTINGS: AppSettings = {
  cafeName: "Chumuk Cafe",
  logoText: "CHUMUK",
  logoImageUrl: "/logo.jpg",
  showHeaderLogoText: false,
  currencySymbol: "₹",
  gstRate: 0,
  defaultCountryCode: "91",
  googleScriptUrl: "",
  archiveSpreadsheetInput: "",
  nextOrderSequence: 1,
  configUpdatedAt: "",
  businessOpen: true,
  instagramUrl: "https://www.instagram.com/",
  googleBusinessUrl: "https://www.google.com/search?q=Chumuk+Cafe",
  whatsappPreviewUrl:
    "https://runaal-bhowmick.github.io/Chumuk_Cafe_Management_Web_App/preview.html",
  siteBaseUrl:
    "https://runaal-bhowmick.github.io/Chumuk_Cafe_Management_Web_App",
  spooApiKey: "",
  spooApiKeyBackup1: "",
  spooApiKeyBackup2: "",
  menuCategories: DEFAULT_MENU_CATEGORIES,
  authUsername: DEFAULT_AUTH_USERNAME,
  authPassword: "",
  orderSequenceUpdatedAt: "",
};

const STARTER_MENU_ITEMS: Omit<MenuItem, "createdAt" | "updatedAt">[] = [
  // Hot Fries & Chips
  {
    id: "CHMK-MENU-ID-001",
    name: "Crispy Hot Chicken Strips",
    description: "Golden crispy spiced chicken strips served hot with dip.",
    category: "Hot Fries & Chips",
    price: 129,
    available: true,
    isFrequent: false,
  },
  {
    id: "CHMK-MENU-ID-002",
    name: "Peri-Peri Chicken Strips",
    description: "Crispy chicken strips tossed in zesty peri-peri masala.",
    category: "Hot Fries & Chips",
    price: 139,
    available: true,
    isFrequent: false,
  },
  {
    id: "CHMK-MENU-ID-003",
    name: "Chicken Popcorn",
    description: "Bite-sized crunchy golden chicken popcorn.",
    category: "Hot Fries & Chips",
    price: 119,
    available: true,
    isFrequent: false,
  },
  {
    id: "CHMK-MENU-ID-004",
    name: "Peri-Peri Chicken Popcorn",
    description: "Crunchy chicken popcorn coated in fiery peri-peri spice.",
    category: "Hot Fries & Chips",
    price: 129,
    available: true,
    isFrequent: false,
  },
  {
    id: "CHMK-MENU-ID-005",
    name: "Korean Style Chicken Popcorn",
    description: "Crispy chicken popcorn glazed in sweet-spicy Korean sauce.",
    category: "Hot Fries & Chips",
    price: 149,
    available: true,
    isFrequent: false,
  },
  {
    id: "CHMK-MENU-ID-006",
    name: "French Fries (Salted)",
    description: "Classic crisp golden potato fries lightly salted.",
    category: "Hot Fries & Chips",
    price: 69,
    available: true,
    isFrequent: true,
  },
  {
    id: "CHMK-MENU-ID-007",
    name: "French Fries (Peri-Peri)",
    description: "Golden crisp potato fries dusted with tangy peri-peri spice.",
    category: "Hot Fries & Chips",
    price: 79,
    available: true,
    isFrequent: false,
  },
  // Noodles
  {
    id: "CHMK-MENU-ID-008",
    name: "Veg Hakka",
    description: "Wok-tossed Hakka noodles with crisp bell peppers and cabbage.",
    category: "Noodles",
    price: 89,
    available: true,
    isFrequent: false,
  },
  {
    id: "CHMK-MENU-ID-009",
    name: "Chicken Hakka",
    description: "Wok-tossed Hakka noodles with tender shredded chicken.",
    category: "Noodles",
    price: 129,
    available: true,
    isFrequent: false,
  },
  {
    id: "CHMK-MENU-ID-010",
    name: "Egg Hakka",
    description: "Street-style wok-tossed Hakka noodles with scrambled egg.",
    category: "Noodles",
    price: 99,
    available: true,
    isFrequent: false,
  },
  // Signature Tea
  {
    id: "CHMK-MENU-ID-011",
    name: "Cutting Chai",
    description: "Strong aromatic cafe cutting chai brewed fresh.",
    category: "Signature Tea",
    price: 20,
    available: true,
    isFrequent: true,
  },
  {
    id: "CHMK-MENU-ID-012",
    name: "Masala Chai",
    description: "Spiced ginger, clove and cinnamon masala tea.",
    category: "Signature Tea",
    price: 30,
    available: true,
    isFrequent: true,
  },
  {
    id: "CHMK-MENU-ID-013",
    name: "Elaichi Chai",
    description: "Fragrant green cardamom brewed signature tea.",
    category: "Signature Tea",
    price: 30,
    available: true,
    isFrequent: false,
  },
  // Wraps
  {
    id: "CHMK-MENU-ID-014",
    name: "Chicken Tikka Masala Wrap",
    description: "Grilled wrap stuffed with smoky chicken tikka masala and veggies.",
    category: "Wraps",
    price: 129,
    available: true,
    isFrequent: false,
  },
  {
    id: "CHMK-MENU-ID-015",
    name: "Mexican Fiesta Wrap Veg",
    description: "Loaded veg wrap with sweet corn, beans and zesty salsa.",
    category: "Wraps",
    price: 99,
    available: true,
    isFrequent: false,
  },
  {
    id: "CHMK-MENU-ID-016",
    name: "Cheesy Veg Crunch Wrap",
    description: "Crispy grilled veg wrap oozing with melted cheese.",
    category: "Wraps",
    price: 109,
    available: true,
    isFrequent: false,
  },
  // Momo
  {
    id: "CHMK-MENU-ID-017",
    name: "Veg Momo 6pc",
    description: "6 pieces of freshly steamed vegetable momos with red chutney.",
    category: "Momo",
    price: 49,
    available: true,
    isFrequent: true,
  },
  {
    id: "CHMK-MENU-ID-018",
    name: "Chicken Momo 6pc",
    description: "6 pieces of juicy steamed chicken momos with red chutney.",
    category: "Momo",
    price: 69,
    available: true,
    isFrequent: true,
  },
  {
    id: "CHMK-MENU-ID-019",
    name: "Fried Momo",
    description: "Golden crispy pan-fried momos served with spicy dip.",
    category: "Momo",
    price: 89,
    available: true,
    isFrequent: false,
  },
  {
    id: "CHMK-MENU-ID-020",
    name: "Honey Chilli Momo",
    description: "Crispy momos tossed in glossy honey chilli garlic glaze.",
    category: "Momo",
    price: 99,
    available: true,
    isFrequent: false,
  },
  // Burger
  {
    id: "CHMK-MENU-ID-021",
    name: "Veg Burger",
    description: "Toasted sesame bun burger with crispy herb veg patty and cheese.",
    category: "Burger",
    price: 49,
    available: true,
    isFrequent: true,
  },
  {
    id: "CHMK-MENU-ID-022",
    name: "Chicken Burger",
    description: "Crispy golden chicken patty burger with cheddar and lettuce.",
    category: "Burger",
    price: 69,
    available: true,
    isFrequent: false,
  },
  {
    id: "CHMK-MENU-ID-023",
    name: "Mac & Cheese Burger",
    description: "Loaded gourmet burger topped with creamy molten mac and cheese.",
    category: "Burger",
    price: 89,
    available: true,
    isFrequent: false,
  },
];

interface PersistedSnapshot {
  hydrated: boolean;
  mountedAtMs: number;
  businessDate: string;
  allMenuItems: MenuItem[];
  allFavourites: FavouriteCustomer[];
  orders: Order[];
  unpaidCredits: CreditEntry[];
  archivedOrders: Order[];
  settings: AppSettings;
  isAuthenticated: boolean;
  authUser: string;
}

const SERVER_SNAPSHOT: PersistedSnapshot = {
  hydrated: false,
  mountedAtMs: 0,
  businessDate: "",
  allMenuItems: [],
  allFavourites: [],
  orders: [],
  unpaidCredits: [],
  archivedOrders: [],
  settings: DEFAULT_SETTINGS,
  isAuthenticated: false,
  authUser: "",
};

let clientSnapshot: PersistedSnapshot | null = null;
const listeners = new Set<() => void>();
let broadcastChannel: BroadcastChannel | null = null;

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || !("BroadcastChannel" in window)) {
    return null;
  }
  if (!broadcastChannel) {
    broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
  }
  return broadcastChannel;
}

function readJsonStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mergeArchivedOrders(
  existingArchive: Order[],
  newlyCompleted: Order[]
): Order[] {
  if (newlyCompleted.length === 0) return existingArchive;
  const byId = new Map<string, Order>();
  for (const o of existingArchive) {
    byId.set(o.id, o);
  }
  for (const o of newlyCompleted) {
    if (o.status === "completed") {
      byId.set(o.id, o);
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    (b.completedAt || b.createdAt).localeCompare(a.completedAt || a.createdAt)
  );
}

function applyRolloverToSnapshot(
  snap: PersistedSnapshot,
  targetBusinessDate: string
): { next: PersistedSnapshot; didRollover: boolean } {
  if (!targetBusinessDate || snap.businessDate >= targetBusinessDate) {
    return { next: snap, didRollover: false };
  }

  const prevCompleted = snap.orders.filter(
    (o) => !o.deleted && o.status === "completed"
  );
  const keptOrders = snap.orders.filter(
    (o) => !o.deleted && (!o.businessDate || o.businessDate >= targetBusinessDate)
  );

  // Merge today's completed orders into current-month cache
  let archived = mergeArchivedOrders(snap.archivedOrders, prevCompleted);

  // At month-end rollover, clear older months from local Order History cache once synced
  const targetMonth = targetBusinessDate.slice(0, 7);
  const prevMonth = snap.businessDate.slice(0, 7);
  if (targetMonth > prevMonth) {
    archived = archived.filter((o) => {
      const orderMonth = (o.businessDate || (o.completedAt || o.createdAt).slice(0, 7)).slice(0, 7);
      if (orderMonth >= targetMonth) return true;
      // Retain unsynced orders until uploaded to Google Sheets
      return o.sheetSyncStatus !== "synced";
    });
  }

  return {
    didRollover: true,
    next: {
      ...snap,
      businessDate: targetBusinessDate,
      orders: keptOrders,
      archivedOrders: archived,
    },
  };
}

function loadClientSnapshot(): PersistedSnapshot {
  if (clientSnapshot) return clientSnapshot;
  const todayKey = getLocalDateKey();
  const initialized = window.localStorage.getItem(STORAGE_KEYS.INITIALIZED);
  let loadedMenu = readJsonStorage<MenuItem[]>(STORAGE_KEYS.MENU, []);
  const loadedFavourites = readJsonStorage<FavouriteCustomer[]>(
    STORAGE_KEYS.FAVOURITES,
    []
  );
  const loadedOrdersRaw = readJsonStorage<Order[]>(STORAGE_KEYS.ORDERS, []);
  const loadedCreditsRaw = readJsonStorage<CreditEntry[]>(STORAGE_KEYS.CREDITS, []);
  let loadedArchived = readJsonStorage<Order[]>(
    STORAGE_KEYS.ARCHIVED_ORDERS,
    []
  );
  const rawStoredSettings = readJsonStorage<Partial<AppSettings>>(
    STORAGE_KEYS.SETTINGS,
    {}
  );
  const hadLegacyLocalKeys = Boolean(
    rawStoredSettings.spooApiKey ||
      rawStoredSettings.spooApiKeyBackup1 ||
      rawStoredSettings.spooApiKeyBackup2 ||
      rawStoredSettings.authPassword
  );
  const loadedSettings: AppSettings = stripApiKeysFromSettings({
    ...DEFAULT_SETTINGS,
    ...rawStoredSettings,
  });
  if (hadLegacyLocalKeys) {
    window.localStorage.setItem(
      STORAGE_KEYS.SETTINGS,
      JSON.stringify(loadedSettings)
    );
  }
  let storedBusinessDate =
    normalizeDateKey(
      window.localStorage.getItem(STORAGE_KEYS.BUSINESS_DATE) || ""
    ) || todayKey;
  // Heal any future/corrupted businessDate left by timezone skew so today's orders never roll out prematurely
  if (storedBusinessDate > todayKey) {
    storedBusinessDate = todayKey;
  }

  let isAuthenticated = false;
  let authUser = "";
  try {
    const rawSession =
      window.sessionStorage.getItem(STORAGE_KEYS.AUTH_SESSION) ||
      window.localStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
    if (rawSession) {
      const parsed = JSON.parse(rawSession) as {
        authenticated?: boolean;
        username?: string;
      };
      if (parsed?.authenticated) {
        isAuthenticated = true;
        authUser = parsed.username || DEFAULT_AUTH_USERNAME;
      }
    }
  } catch {
    isAuthenticated = false;
    authUser = "";
  }

  const isUntouchedLegacyDemo =
    loadedMenu.length > 0 &&
    loadedMenu.every((m) => LEGACY_STARTER_IDS.has(m.id));

  if ((!initialized && loadedMenu.length === 0) || isUntouchedLegacyDemo) {
    const now = new Date().toISOString();
    loadedMenu = STARTER_MENU_ITEMS.map((item) => ({
      ...item,
      createdAt: now,
      updatedAt: now,
    }));
    if (isUntouchedLegacyDemo) {
      loadedSettings.menuCategories = DEFAULT_MENU_CATEGORIES;
      window.localStorage.setItem(
        STORAGE_KEYS.SETTINGS,
        JSON.stringify(loadedSettings)
      );
    }
    window.localStorage.setItem(STORAGE_KEYS.MENU, JSON.stringify(loadedMenu));
    window.localStorage.setItem(STORAGE_KEYS.INITIALIZED, "true");
  } else if (!initialized) {
    window.localStorage.setItem(STORAGE_KEYS.INITIALIZED, "true");
  }

  // Normalize missing, serial, or UTC-shifted businessDate / updatedAt on stored orders
  const normalizeLocalOrder = (o: Order): Order => {
    const cleanCreatedAt = parseSheetTimestampToIso(o.createdAt) || o.createdAt || new Date().toISOString();
    const cleanCompletedAt = o.completedAt
      ? parseSheetTimestampToIso(o.completedAt) || o.completedAt
      : undefined;
    const cleanUpdatedAt =
      parseSheetTimestampToIso(o.updatedAt) ||
      cleanCompletedAt ||
      cleanCreatedAt ||
      new Date().toISOString();
    const cleanDate =
      normalizeDateKey(o.businessDate) ||
      (cleanCreatedAt ? getLocalDateKey(new Date(cleanCreatedAt)) : todayKey);
    const seq = Math.max(
      1,
      o.orderSequence || extractTrailingSequence(o.orderNumber) || 1
    );
    const cleanOrderNum = isChumukOrderNumber(o.orderNumber)
      ? o.orderNumber.toUpperCase()
      : formatOrderNumber(seq, cleanDate || cleanCreatedAt);
    return {
      ...o,
      id: cleanOrderNum,
      orderSequence: seq,
      orderNumber: cleanOrderNum,
      businessDate: cleanDate || todayKey,
      createdAt: cleanCreatedAt,
      ...(cleanCompletedAt ? { completedAt: cleanCompletedAt } : {}),
      updatedAt: cleanUpdatedAt,
    };
  };

  const normalizedOrders: Order[] = loadedOrdersRaw.map(normalizeLocalOrder);

  // Normalize missing, serial, or UTC-shifted businessDate / updatedAt on stored credits
  const normalizedCreditsRaw: CreditEntry[] = loadedCreditsRaw.map((c) => {
    const cleanCreatedAt = parseSheetTimestampToIso(c.createdAt) || c.createdAt || new Date().toISOString();
    const cleanUpdatedAt =
      parseSheetTimestampToIso(c.updatedAt) || cleanCreatedAt || new Date().toISOString();
    const cleanDate =
      normalizeDateKey(c.businessDate) ||
      (cleanCreatedAt ? getLocalDateKey(new Date(cleanCreatedAt)) : todayKey);
    return {
      ...c,
      businessDate: cleanDate || todayKey,
      createdAt: cleanCreatedAt,
      updatedAt: cleanUpdatedAt,
    };
  });

  // Keep archivedOrders updated with all completed orders seen locally
  loadedArchived = mergeArchivedOrders(
    loadedArchived.map(normalizeLocalOrder),
    normalizedOrders.filter((o) => o.status === "completed")
  );

  // Normalize Menu IDs (CHMK-MENU-ID-001), Favourite IDs (CHMK-FAV-001), and Credit Customer IDs (CHMK-UC-001)
  const menuReseq = resequenceMenuItemsAndRemapRefs(
    loadedMenu,
    normalizedOrders,
    normalizedCreditsRaw,
    loadedArchived
  );
  const favReseq = resequenceFavourites(loadedFavourites);
  const creditNorm = normalizeCreditCustomerIds(
    menuReseq.credits,
    loadedSettings.defaultCountryCode
  );

  if (menuReseq.changed) {
    window.localStorage.setItem(STORAGE_KEYS.MENU, JSON.stringify(menuReseq.menuItems));
  }
  if (favReseq.changed) {
    window.localStorage.setItem(
      STORAGE_KEYS.FAVOURITES,
      JSON.stringify(favReseq.favourites)
    );
  }
  if (menuReseq.changed || creditNorm.changed) {
    window.localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(menuReseq.orders));
    window.localStorage.setItem(
      STORAGE_KEYS.ARCHIVED_ORDERS,
      JSON.stringify(menuReseq.archivedOrders)
    );
    window.localStorage.setItem(
      STORAGE_KEYS.CREDITS,
      JSON.stringify(creditNorm.credits)
    );
  }

  let snap: PersistedSnapshot = {
    hydrated: true,
    mountedAtMs: Date.now(),
    businessDate: storedBusinessDate,
    allMenuItems: menuReseq.menuItems,
    allFavourites: favReseq.favourites,
    orders: menuReseq.orders,
    unpaidCredits: creditNorm.credits,
    archivedOrders: menuReseq.archivedOrders,
    settings: loadedSettings,
    isAuthenticated,
    authUser,
  };

  // Automatic 12 AM rollover if opening the app on a new day
  if (storedBusinessDate < todayKey) {
    const rolled = applyRolloverToSnapshot(snap, todayKey);
    snap = rolled.next;
    storedBusinessDate = todayKey;
    window.localStorage.setItem(STORAGE_KEYS.BUSINESS_DATE, todayKey);
    window.localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(snap.orders));
    window.localStorage.setItem(
      STORAGE_KEYS.ARCHIVED_ORDERS,
      JSON.stringify(snap.archivedOrders)
    );
  } else {
    window.localStorage.setItem(STORAGE_KEYS.BUSINESS_DATE, storedBusinessDate);
  }

  const seqOverrideIso = snap.settings.orderSequenceUpdatedAt || "";
  const maxExistingSeq = [
    ...snap.orders,
    ...snap.unpaidCredits,
    ...snap.archivedOrders,
  ].reduce((max, o) => {
    if (seqOverrideIso && (!o.createdAt || o.createdAt <= seqOverrideIso)) {
      return max;
    }
    return Math.max(
      max,
      o.orderSequence || extractTrailingSequence(o.orderNumber)
    );
  }, 0);
  if (snap.settings.nextOrderSequence <= maxExistingSeq) {
    snap.settings.nextOrderSequence = maxExistingSeq + 1;
  }

  clientSnapshot = snap;
  return clientSnapshot;
}

function persistSnapshot(next: PersistedSnapshot, broadcast = true) {
  clientSnapshot = next;
  window.localStorage.setItem(STORAGE_KEYS.BUSINESS_DATE, next.businessDate);
  window.localStorage.setItem(
    STORAGE_KEYS.MENU,
    JSON.stringify(next.allMenuItems)
  );
  window.localStorage.setItem(
    STORAGE_KEYS.FAVOURITES,
    JSON.stringify(next.allFavourites)
  );
  window.localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(next.orders));
  window.localStorage.setItem(
    STORAGE_KEYS.CREDITS,
    JSON.stringify(next.unpaidCredits)
  );
  window.localStorage.setItem(
    STORAGE_KEYS.ARCHIVED_ORDERS,
    JSON.stringify(next.archivedOrders)
  );
  window.localStorage.setItem(
    STORAGE_KEYS.SETTINGS,
    JSON.stringify(stripApiKeysFromSettings(next.settings))
  );
  listeners.forEach((listener) => listener());
  if (broadcast) {
    try {
      getBroadcastChannel()?.postMessage({ type: "sync", at: Date.now() });
    } catch {
      // ignore closed channel
    }
  }
}

function updateStoreState(
  updater: (curr: PersistedSnapshot) => PersistedSnapshot
) {
  const base = loadClientSnapshot();
  const next = { ...updater(base), mountedAtMs: Date.now() };
  persistSnapshot(next, true);
}

function subscribeStore(listener: () => void) {
  listeners.add(listener);

  const reloadFromStorage = () => {
    clientSnapshot = null;
    loadClientSnapshot();
    listeners.forEach((fn) => fn());
  };

  window.addEventListener("storage", reloadFromStorage);
  const bc = getBroadcastChannel();
  const handleBc = () => reloadFromStorage();
  bc?.addEventListener("message", handleBc);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", reloadFromStorage);
    bc?.removeEventListener("message", handleBc);
  };
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface LiveSyncStatus {
  state: "idle" | "syncing" | "synced" | "paused" | "error";
  lastSyncedAt: string;
  message?: string;
  syncVersion?: number;
}

interface CafeStoreContextValue {
  hydrated: boolean;
  mountedAtMs: number;
  isAuthenticated: boolean;
  authUser: string;
  businessDate: string;
  businessOpen: boolean;
  isBusinessToggling: boolean;
  menuItems: MenuItem[];
  menuCategories: string[];
  favourites: FavouriteCustomer[];
  orders: Order[];
  pendingOrders: Order[];
  completedOrders: Order[];
  archivedOrders: Order[];
  unpaidCredits: CreditEntry[];
  unpaidCustomerCount: number;
  settings: AppSettings;
  todayRevenue: number;
  todayCompletedCount: number;
  nextOrderNumber: string;
  canInstallPwa: boolean;
  isStandalone: boolean;
  liveSyncStatus: LiveSyncStatus;
  promptInstallPwa: () => Promise<boolean>;
  syncNow: (options?: { force?: boolean }) => Promise<boolean>;
  openBusiness: () => Promise<boolean>;
  closeBusiness: () => Promise<boolean>;
  addMenuItem: (input: {
    name: string;
    description: string;
    category?: string;
    price: number;
    available?: boolean;
    isFrequent?: boolean;
  }) => MenuItem;
  updateMenuItem: (
    id: string,
    patch: Partial<Omit<MenuItem, "id" | "createdAt">>
  ) => void;
  deleteMenuItem: (id: string) => void;
  addMenuCategory: (name: string) => {
    ok: boolean;
    category?: string;
    error?: string;
  };
  renameMenuCategory: (
    oldName: string,
    newName: string
  ) => { ok: boolean; error?: string };
  deleteMenuCategory: (name: string) => void;
  toggleItemAvailability: (id: string) => void;
  toggleItemFrequent: (id: string) => void;
  addFavouriteCustomer: (input: {
    name: string;
    whatsappNumber: string;
  }) => FavouriteCustomer;
  updateFavouriteCustomer: (
    id: string,
    patch: Partial<Omit<FavouriteCustomer, "id" | "createdAt">>
  ) => void;
  deleteFavouriteCustomer: (id: string) => void;
  createPendingOrder: (input: {
    customerName: string;
    whatsappNumber: string;
    paymentMethod: PaymentMethod;
    items: OrderItem[];
    notes?: string;
  }) => Order;
  updatePendingOrderItemQty: (
    orderId: string,
    menuItemId: string,
    delta: number
  ) => void;
  addMenuItemToPendingOrder: (orderId: string, menuItem: MenuItem) => void;
  removeItemFromPendingOrder: (orderId: string, menuItemId: string) => void;
  updatePendingOrderPaymentMethod: (
    orderId: string,
    paymentMethod: PaymentMethod
  ) => void;
  updatePendingOrderCustomer: (
    orderId: string,
    patch: { customerName?: string; whatsappNumber?: string }
  ) => void;
  updatePendingOrderNotes: (orderId: string, notes: string) => void;
  deletePendingOrder: (orderId: string) => void;
  markOrderAsPaid: (orderId: string) => Promise<Order | undefined>;
  convertPendingOrderToCredit: (orderId: string) => CreditEntry | undefined;
  createCreditOrder: (input: {
    customerName: string;
    whatsappNumber: string;
    items: OrderItem[];
    notes?: string;
  }) => CreditEntry;
  updateCreditEntryItemQty: (
    creditId: string,
    menuItemId: string,
    delta: number
  ) => void;
  deleteCreditEntry: (creditId: string) => void;
  clearCustomerCredits: (
    creditIds: string[],
    settleOptions?: {
      logToSalesLedger?: boolean;
      paymentMethod?: PaymentMethod;
      customerName?: string;
      whatsappNumber?: string;
    }
  ) => Promise<void>;
  retrySheetSync: (orderId: string) => Promise<boolean>;
  syncAllPendingToSheet: () => Promise<{ synced: number; failed: number }>;
  runWorkbookMigrationNow: () => Promise<{
    ok: boolean;
    error?: string;
    details?: Record<string, unknown>;
  }>;
  fetchSheetLedger: () => Promise<{
    ok: boolean;
    rows: SheetLedgerRow[];
    error?: string;
  }>;
  fetchArchiveLedger: () => Promise<{
    ok: boolean;
    rows: SheetLedgerRow[];
    needsArchiveWorkbook?: boolean;
    error?: string;
  }>;
  archiveFinishedMonthsNow: () => Promise<{
    ok: boolean;
    archivedCount: number;
    skippedNoWorkbook2?: boolean;
    error?: string;
  }>;
  updateSettings: (patch: Partial<AppSettings>) => void;
  setOrderSequenceNow: (
    nextSequence: number
  ) => Promise<{ ok: boolean; error?: string; nextOrderSequence?: number }>;
  login: (
    username: string,
    password: string,
    rememberDevice?: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  verifySettingsPassword: (
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  changePassword: (input: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
    newUsername?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  clearAllOrders: (
    password: string
  ) => Promise<{ ok: boolean; error?: string; clearedCount?: number }>;
  resetWorkbookData: (
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  resetDemoMenu: () => void;
  importBackupData: (rawJson: string) => { ok: boolean; message: string };
  exportBackupData: () => string;
}

const CafeStoreContext = createContext<CafeStoreContextValue | null>(null);

const MENU_REPLACE_PENDING_KEY = "chumuk_menu_replace_pending_v1";
const FAV_REPLACE_PENDING_KEY = "chumuk_fav_replace_pending_v1";

function allocateNextFreeOrderSeq(
  preferredSeq: number,
  todayKey: string,
  orders: Order[],
  credits: CreditEntry[]
): number {
  const taken = new Set<string>();
  for (const o of orders) {
    if (!o.deleted && o.orderNumber) taken.add(o.orderNumber.toUpperCase());
  }
  for (const c of credits) {
    if (!c.deleted && c.orderNumber) taken.add(c.orderNumber.toUpperCase());
  }
  let candidate = Math.max(1, Math.floor(preferredSeq || 1));
  while (taken.has(formatOrderNumber(candidate, todayKey))) {
    candidate += 1;
  }
  return candidate;
}

function isChumukOrderNumber(val?: string): boolean {
  return Boolean(val && /^CHMK-\d{6}-\d{6,}$/i.test(val.trim()));
}

function isChumukMenuId(val?: string): boolean {
  return Boolean(val && /^CHMK-MENU-ID-\d{3,}$/i.test(val.trim()));
}

function isChumukFavId(val?: string): boolean {
  return Boolean(val && /^CHMK-FAV-\d{3,}$/i.test(val.trim()));
}

function isChumukCreditCustomerId(val?: string): boolean {
  return Boolean(val && /^CHMK-UC-\d{3,}$/i.test(val.trim()));
}

function getCreditPersonKey(
  name: string,
  whatsapp: string,
  defaultCountryCode: string
): string {
  const cleanPhone = normalizeWhatsAppNumber(whatsapp, defaultCountryCode);
  return cleanPhone || `name:${name.trim().toLowerCase()}`;
}

function allocateCreditCustomerId(
  credits: CreditEntry[],
  name: string,
  whatsapp: string,
  defaultCountryCode: string
): string {
  const personKey = getCreditPersonKey(name, whatsapp, defaultCountryCode);
  let maxSeq = 0;
  for (const c of credits) {
    if (c.deleted || c.status === "cleared" || c.status === "deleted") continue;
    const seq = extractTrailingSequence(c.creditCustomerId);
    if (seq > maxSeq) maxSeq = seq;
    const key = getCreditPersonKey(
      c.customerName || "",
      c.whatsappNumber || "",
      defaultCountryCode
    );
    if (key === personKey && isChumukCreditCustomerId(c.creditCustomerId)) {
      return c.creditCustomerId!.trim().toUpperCase();
    }
  }
  return formatUnpaidCreditId(maxSeq + 1);
}

function normalizeCreditCustomerIds(
  credits: CreditEntry[],
  defaultCountryCode: string
): { credits: CreditEntry[]; changed: boolean } {
  const activeIndexed = credits
    .map((c, idx) => ({ c, idx }))
    .filter(
      ({ c }) => !c.deleted && c.status !== "cleared" && c.status !== "deleted"
    )
    .sort((a, b) => a.c.createdAt.localeCompare(b.c.createdAt));

  const keyToId = new Map<string, string>();
  let maxSeq = 0;

  for (const { c } of activeIndexed) {
    const key = getCreditPersonKey(
      c.customerName || "",
      c.whatsappNumber || "",
      defaultCountryCode
    );
    if (isChumukCreditCustomerId(c.creditCustomerId)) {
      const normalized = c.creditCustomerId!.trim().toUpperCase();
      if (!keyToId.has(key)) {
        keyToId.set(key, normalized);
      }
      const seq = extractTrailingSequence(normalized);
      if (seq > maxSeq) maxSeq = seq;
    }
  }

  for (const { c } of activeIndexed) {
    const key = getCreditPersonKey(
      c.customerName || "",
      c.whatsappNumber || "",
      defaultCountryCode
    );
    if (!keyToId.has(key)) {
      maxSeq += 1;
      keyToId.set(key, formatUnpaidCreditId(maxSeq));
    }
  }

  let changed = false;
  const nextCredits = credits.map((c) => {
    const isActive =
      !c.deleted && c.status !== "cleared" && c.status !== "deleted";
    const key = getCreditPersonKey(
      c.customerName || "",
      c.whatsappNumber || "",
      defaultCountryCode
    );
    const assigned = keyToId.get(key);
    const targetCreditId = isActive
      ? assigned
      : isChumukCreditCustomerId(c.creditCustomerId)
        ? c.creditCustomerId!.trim().toUpperCase()
        : assigned;

    const seq = Math.max(
      1,
      c.orderSequence || extractTrailingSequence(c.orderNumber) || 1
    );
    const dateRef = c.businessDate || c.createdAt;
    const nextOrderNum = isChumukOrderNumber(c.orderNumber)
      ? c.orderNumber.toUpperCase()
      : formatOrderNumber(seq, dateRef);
    const nextId =
      c.id === nextOrderNum ? c.id : nextOrderNum;
    const nextCreatedAt = parseSheetTimestampToIso(c.createdAt) || c.createdAt;
    const nextUpdatedAt = parseSheetTimestampToIso(c.updatedAt) || c.updatedAt;

    if (
      c.id !== nextId ||
      c.orderNumber !== nextOrderNum ||
      c.orderSequence !== seq ||
      (targetCreditId && c.creditCustomerId !== targetCreditId) ||
      c.createdAt !== nextCreatedAt ||
      c.updatedAt !== nextUpdatedAt
    ) {
      changed = true;
      return {
        ...c,
        id: nextId,
        orderNumber: nextOrderNum,
        orderSequence: seq,
        ...(targetCreditId ? { creditCustomerId: targetCreditId } : {}),
        createdAt: nextCreatedAt,
        updatedAt: nextUpdatedAt,
      };
    }
    return c;
  });

  return { credits: nextCredits, changed };
}

function resequenceMenuItemsAndRemapRefs(
  menuItems: MenuItem[],
  orders: Order[],
  credits: CreditEntry[],
  archivedOrders: Order[]
): {
  menuItems: MenuItem[];
  orders: Order[];
  credits: CreditEntry[];
  archivedOrders: Order[];
  changed: boolean;
} {
  const active = menuItems.filter((m) => !m.deleted);
  const idMap = new Map<string, string>();
  const nameMap = new Map<string, string>();
  let changed = active.length !== menuItems.length;

  const nextMenu = active.map((item, idx) => {
    const targetId = formatMenuItemNumber(idx + 1);
    if (item.id && item.id !== targetId) {
      idMap.set(item.id, targetId);
    }
    nameMap.set(item.name.trim().toLowerCase(), targetId);
    if (item.id !== targetId) {
      changed = true;
      return { ...item, id: targetId };
    }
    return item;
  });

  const remapItems = (items: OrderItem[]): OrderItem[] => {
    let listChanged = false;
    const mapped = items.map((line) => {
      const byOld = idMap.get(line.menuItemId);
      const targetId =
        byOld ||
        (isChumukMenuId(line.menuItemId)
          ? line.menuItemId
          : nameMap.get(line.name.trim().toLowerCase()));
      if (targetId && targetId !== line.menuItemId) {
        listChanged = true;
        return { ...line, menuItemId: targetId };
      }
      return line;
    });
    return listChanged ? mapped : items;
  };

  const nextOrders = orders.map((o) => {
    const remapped = remapItems(o.items);
    if (remapped !== o.items) {
      changed = true;
      return { ...o, items: remapped };
    }
    return o;
  });

  const nextCredits = credits.map((c) => {
    const remapped = remapItems(c.items);
    if (remapped !== c.items) {
      changed = true;
      return { ...c, items: remapped };
    }
    return c;
  });

  const nextArchived = archivedOrders.map((o) => {
    const remapped = remapItems(o.items);
    if (remapped !== o.items) {
      changed = true;
      return { ...o, items: remapped };
    }
    return o;
  });

  return {
    menuItems: nextMenu,
    orders: nextOrders,
    credits: nextCredits,
    archivedOrders: nextArchived,
    changed,
  };
}

function resequenceFavourites(favourites: FavouriteCustomer[]): {
  favourites: FavouriteCustomer[];
  changed: boolean;
} {
  const active = favourites.filter((f) => !f.deleted);
  let changed = active.length !== favourites.length;
  const next = active.map((fav, idx) => {
    const targetId = formatFavouriteId(idx + 1);
    if (fav.id !== targetId) {
      changed = true;
      return { ...fav, id: targetId };
    }
    return fav;
  });
  return { favourites: next, changed };
}

function normalizeDateKey(raw?: string | number): string {
  if (typeof raw === "number") {
    if (Number.isFinite(raw) && raw >= 30000 && raw <= 90000) {
      const days = Math.floor(raw);
      const d = new Date((days - 25569) * 86400 * 1000 + 12 * 3600 * 1000);
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(
        2,
        "0"
      )}-${String(d.getUTCDate()).padStart(2, "0")}`;
    }
    return "";
  }
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const num = Number(s);
    if (Number.isFinite(num) && num >= 30000 && num <= 90000) {
      const days = Math.floor(num);
      const d = new Date((days - 25569) * 86400 * 1000 + 12 * 3600 * 1000);
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(
        2,
        "0"
      )}-${String(d.getUTCDate()).padStart(2, "0")}`;
    }
    return "";
  }
  const parsed = /^\d{2}\/\d{2}\/\d{2,4}\s*-\s*\d{1,2}:\d{2}/.test(s)
    ? new Date(parseSheetTimestampToIso(s))
    : new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    if (
      /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(s) &&
      !/(Z|[+-]\d{2}:?\d{2})$/i.test(s)
    ) {
      return s.slice(0, 10);
    }
    return getLocalDateKey(parsed);
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s.slice(0, 10);
  return "";
}

function normalizeRemoteOrder(order: Order): Order {
  const cleanCreatedAt =
    parseSheetTimestampToIso(order.createdAt) || order.createdAt;
  const cleanCompletedAt = order.completedAt
    ? parseSheetTimestampToIso(order.completedAt) || order.completedAt
    : undefined;
  const cleanUpdatedAt =
    parseSheetTimestampToIso(order.updatedAt) ||
    cleanCompletedAt ||
    cleanCreatedAt;
  const cleanDate =
    normalizeDateKey(order.businessDate) ||
    (cleanCreatedAt ? normalizeDateKey(cleanCreatedAt) : "");
  const rawNum = String(order.orderNumber || "").trim();
  const seq = Math.max(
    1,
    Number(order.orderSequence) || extractTrailingSequence(rawNum) || 1
  );
  const cleanNum = isChumukOrderNumber(rawNum)
    ? rawNum.toUpperCase()
    : formatOrderNumber(seq, cleanDate || cleanCreatedAt);
  const isDeleted =
    Boolean(order.deleted) || String(order.status) === "deleted";
  return {
    ...order,
    id: cleanNum,
    businessDate: cleanDate || order.businessDate,
    orderSequence: seq,
    orderNumber: cleanNum,
    createdAt: cleanCreatedAt,
    ...(cleanCompletedAt ? { completedAt: cleanCompletedAt } : {}),
    updatedAt: cleanUpdatedAt,
    status: String(order.status) === "deleted" ? "pending" : order.status,
    deleted: isDeleted,
    sheetSyncStatus: "synced",
  };
}

function normalizeRemoteCredit(credit: CreditEntry): CreditEntry {
  const cleanCreatedAt =
    parseSheetTimestampToIso(credit.createdAt) || credit.createdAt;
  const cleanUpdatedAt =
    parseSheetTimestampToIso(credit.updatedAt) ||
    credit.updatedAt ||
    cleanCreatedAt;
  const cleanDate =
    normalizeDateKey(credit.businessDate) ||
    (cleanCreatedAt ? normalizeDateKey(cleanCreatedAt) : "");
  const rawNum = String(credit.orderNumber || "").trim();
  const seq = Math.max(
    1,
    Number(credit.orderSequence) || extractTrailingSequence(rawNum) || 1
  );
  const cleanNum = isChumukOrderNumber(rawNum)
    ? rawNum.toUpperCase()
    : formatOrderNumber(seq, cleanDate || cleanCreatedAt);
  const rawStatus = String(credit.status || "unpaid");
  const isDeleted =
    Boolean(credit.deleted) || rawStatus === "deleted" || rawStatus === "cleared";
  const rawCreditId = String(credit.creditCustomerId || "").trim().toUpperCase();
  return {
    ...credit,
    id: cleanNum,
    ...(isChumukCreditCustomerId(rawCreditId)
      ? { creditCustomerId: rawCreditId }
      : {}),
    businessDate: cleanDate || credit.businessDate,
    orderSequence: seq,
    orderNumber: cleanNum,
    createdAt: cleanCreatedAt,
    updatedAt: cleanUpdatedAt,
    status:
      rawStatus === "cleared"
        ? "cleared"
        : isDeleted
        ? "deleted"
        : "unpaid",
    deleted: isDeleted,
    sheetSyncStatus: "synced",
  };
}

export function CafeStoreProvider({ children }: { children: React.ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribeStore,
    loadClientSnapshot,
    () => SERVER_SNAPSHOT
  );

  const {
    hydrated,
    mountedAtMs,
    isAuthenticated,
    authUser,
    businessDate,
    allMenuItems,
    allFavourites,
    orders,
    unpaidCredits: rawCredits,
    archivedOrders,
    settings,
  } = snapshot;

  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installedOverride, setInstalledOverride] = useState(false);
  const [isBusinessToggling, setIsBusinessToggling] = useState(false);
  const [liveSyncStatus, setLiveSyncStatus] = useState<LiveSyncStatus>({
    state: "idle",
    lastSyncedAt: "",
  });

  const { showToast, showUndo, flushUndo } = useToast();

  // Track debounced order updates, 1s undo holds, and active uploads so polls never clobber in-flight edits
  const orderDebounceRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const inFlightOrderIdsRef = useRef<Set<string>>(new Set());
  const pendingUndoOrderIdsRef = useRef<Set<string>>(new Set());
  const creditDebounceRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const inFlightCreditIdsRef = useRef<Set<string>>(new Set());
  const pendingUndoCreditIdsRef = useRef<Set<string>>(new Set());
  const inFlightMenuIdsRef = useRef<Set<string>>(new Set());
  const inFlightFavouriteIdsRef = useRef<Set<string>>(new Set());
  const pendingMenuUndoLockRef = useRef(0);
  const pendingFavUndoLockRef = useRef(0);
  const burstOrderUndoRef = useRef<Map<string, Order>>(new Map());
  const burstCreditUndoRef = useRef<Map<string, CreditEntry>>(new Map());
  const syncEpochRef = useRef(0);
  const recentlyLocalOrdersRef = useRef<Map<string, number>>(new Map());
  const isSyncingRef = useRef(false);
  const didInitialPushRef = useRef<string>("");

  const markLocalOrderTouched = useCallback((orderId: string) => {
    syncEpochRef.current += 1;
    recentlyLocalOrdersRef.current.set(orderId, Date.now());
  }, []);

  const isStandalone =
    installedOverride ||
    (hydrated &&
      (window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((window.navigator as { standalone?: boolean }).standalone)));

  const pushOrderUp = useCallback(async (order: Order) => {
    const snap = loadClientSnapshot();
    const scriptUrl = snap.settings.googleScriptUrl.trim();
    if (!scriptUrl) return false;

    inFlightOrderIdsRef.current.add(order.id);
    markLocalOrderTouched(order.id);
    try {
      const res = await syncOrderUpsertToSheet(
        scriptUrl,
        order,
        snap.businessDate || getLocalDateKey()
      );
      if (res.ok) {
        markLocalOrderTouched(order.id);
        const todayKey = getLocalDateKey();
        const orderDate = normalizeDateKey(order.businessDate);
        const isStalePastDay = Boolean(
          res.stale && orderDate && orderDate < todayKey
        );
        const isStaleTodayBug = Boolean(res.stale && !isStalePastDay);

        updateStoreState((curr) => {
          const canonical = res.order
            ? normalizeRemoteOrder(res.order)
            : undefined;
          let nextOrders: Order[];
          if (isStalePastDay || (res.deleted && order.deleted)) {
            nextOrders = curr.orders.filter((o) => o.id !== order.id);
          } else if (isStaleTodayBug) {
            nextOrders = curr.orders.map((o) =>
              o.id === order.id
                ? {
                    ...o,
                    sheetSyncStatus: "failed" as const,
                    sheetSyncError:
                      "Outdated Code.gs deployment returned stale date — redeploy Code.gs (New version).",
                  }
                : o
            );
          } else {
            nextOrders = curr.orders.map((o) => {
              if (o.id !== order.id) return o;
              return canonical && o.updatedAt <= canonical.updatedAt && !canonical.deleted
                ? {
                    ...canonical,
                    businessDate:
                      normalizeDateKey(o.businessDate) === todayKey
                        ? todayKey
                        : canonical.businessDate || o.businessDate,
                  }
                : {
                    ...o,
                    sheetSyncStatus: "synced" as const,
                    sheetSyncError: undefined,
                  };
            });
          }
          const nextSeq = Math.max(
            curr.settings.nextOrderSequence,
            res.nextOrderSequence || 0
          );
          const nextArchived =
            !isStalePastDay &&
            !isStaleTodayBug &&
            canonical &&
            !canonical.deleted &&
            canonical.status === "completed"
              ? mergeArchivedOrders(curr.archivedOrders, [canonical])
              : curr.archivedOrders;

          return {
            ...curr,
            orders: nextOrders,
            archivedOrders: nextArchived,
            settings:
              nextSeq > curr.settings.nextOrderSequence
                ? { ...curr.settings, nextOrderSequence: nextSeq }
                : curr.settings,
          };
        });
        if (isStaleTodayBug) {
          setLiveSyncStatus((prev) => ({
            ...prev,
            syncVersion: res.syncVersion ?? prev.syncVersion ?? 1,
          }));
          return false;
        }
        return true;
      }

      updateStoreState((curr) => ({
        ...curr,
        orders: curr.orders.map((o) =>
          o.id === order.id
            ? {
                ...o,
                sheetSyncStatus: "failed",
                sheetSyncError: res.error,
              }
            : o
        ),
      }));
      return false;
    } finally {
      inFlightOrderIdsRef.current.delete(order.id);
    }
  }, [markLocalOrderTouched]);

  const scheduleOrderSync = useCallback(
    (orderId: string, immediate = false) => {
      const existingTimer = orderDebounceRef.current.get(orderId);
      if (existingTimer) {
        clearTimeout(existingTimer);
        orderDebounceRef.current.delete(orderId);
      }

      const execute = () => {
        orderDebounceRef.current.delete(orderId);
        const latest = loadClientSnapshot().orders.find((o) => o.id === orderId);
        if (latest) {
          void pushOrderUp(latest);
        }
      };

      if (immediate) {
        execute();
      } else {
        const timer = setTimeout(execute, 1050);
        orderDebounceRef.current.set(orderId, timer);
      }
    },
    [pushOrderUp]
  );

  const pushCreditUp = useCallback(async (credit: CreditEntry) => {
    const snap = loadClientSnapshot();
    const scriptUrl = snap.settings.googleScriptUrl.trim();
    if (!scriptUrl) return false;

    inFlightCreditIdsRef.current.add(credit.id);
    syncEpochRef.current += 1;
    try {
      const res = await syncCreditUpsertToSheet(scriptUrl, credit);
      if (res.ok) {
        syncEpochRef.current += 1;
        updateStoreState((curr) => {
          const canonical = res.credit
            ? normalizeRemoteCredit(res.credit)
            : undefined;
          const nextCredits =
            res.deleted || credit.deleted
              ? curr.unpaidCredits.filter((c) => c.id !== credit.id)
              : curr.unpaidCredits.map((c) => {
                  if (c.id !== credit.id) return c;
                  return canonical &&
                    c.updatedAt <= canonical.updatedAt &&
                    !canonical.deleted
                    ? canonical
                    : {
                        ...c,
                        sheetSyncStatus: "synced" as const,
                        sheetSyncError: undefined,
                      };
                });
          const nextSeq = Math.max(
            curr.settings.nextOrderSequence,
            res.nextOrderSequence || 0
          );
          return {
            ...curr,
            unpaidCredits: nextCredits,
            settings:
              nextSeq > curr.settings.nextOrderSequence
                ? { ...curr.settings, nextOrderSequence: nextSeq }
                : curr.settings,
          };
        });
        return true;
      }

      updateStoreState((curr) => ({
        ...curr,
        unpaidCredits: curr.unpaidCredits.map((c) =>
          c.id === credit.id
            ? {
                ...c,
                sheetSyncStatus: "failed",
                sheetSyncError: res.error,
              }
            : c
        ),
      }));
      return false;
    } finally {
      inFlightCreditIdsRef.current.delete(credit.id);
    }
  }, []);

  const scheduleCreditSync = useCallback(
    (creditId: string, immediate = false) => {
      const existingTimer = creditDebounceRef.current.get(creditId);
      if (existingTimer) {
        clearTimeout(existingTimer);
        creditDebounceRef.current.delete(creditId);
      }

      const execute = () => {
        creditDebounceRef.current.delete(creditId);
        const latest = loadClientSnapshot().unpaidCredits.find(
          (c) => c.id === creditId
        );
        if (latest) {
          void pushCreditUp(latest);
        }
      };

      if (immediate) {
        execute();
      } else {
        const timer = setTimeout(execute, 450);
        creditDebounceRef.current.set(creditId, timer);
      }
    },
    [pushCreditUp]
  );

  const pushMenuItemsUp = useCallback(
    async (items: MenuItem[], replaceAll = false) => {
      const scriptUrl = loadClientSnapshot().settings.googleScriptUrl.trim();
      if (!scriptUrl || (items.length === 0 && !replaceAll)) return;
      for (const m of items) {
        if (m.id) inFlightMenuIdsRef.current.add(m.id);
      }
      try {
        const res = await syncMenuItemsToSheet(scriptUrl, items, replaceAll);
        if (res.ok && replaceAll && typeof window !== "undefined") {
          window.localStorage.removeItem(MENU_REPLACE_PENDING_KEY);
        }
      } finally {
        for (const m of items) {
          if (m.id) inFlightMenuIdsRef.current.delete(m.id);
        }
      }
    },
    []
  );

  const pushFavouritesUp = useCallback(
    async (items: FavouriteCustomer[], replaceAll = false) => {
      const scriptUrl = loadClientSnapshot().settings.googleScriptUrl.trim();
      if (!scriptUrl || (items.length === 0 && !replaceAll)) return;

      items.forEach((it) => {
        if (it.id) inFlightFavouriteIdsRef.current.add(it.id);
      });
      try {
        const res = await syncFavouritesToSheet(scriptUrl, items, replaceAll);
        if (res.ok && replaceAll && typeof window !== "undefined") {
          window.localStorage.removeItem(FAV_REPLACE_PENDING_KEY);
        }
      } finally {
        items.forEach((it) => {
          if (it.id) inFlightFavouriteIdsRef.current.delete(it.id);
        });
      }
    },
    []
  );

  const applyRemoteSyncState = useCallback(
    (
      remote: Awaited<ReturnType<typeof fetchRemoteSyncState>>,
      options?: { allowRemoteRemoval?: boolean }
    ) => {
      if (!remote.ok) return;
      const allowRemoteRemoval = options?.allowRemoteRemoval ?? true;
      const nowMs = Date.now();

      updateStoreState((curr) => {
        const todayKey = getLocalDateKey();
        const normalizedWorkingDate = normalizeDateKey(curr.businessDate);
        let working =
          !normalizedWorkingDate || normalizedWorkingDate > todayKey
            ? { ...curr, businessDate: todayKey }
            : normalizedWorkingDate !== curr.businessDate
            ? { ...curr, businessDate: normalizedWorkingDate }
            : curr;

        const remoteResetDate = normalizeDateKey(remote.lastResetDate);
        const clampedRemoteReset =
          remoteResetDate && remoteResetDate <= todayKey ? remoteResetDate : "";
        const effectiveDate =
          clampedRemoteReset && clampedRemoteReset > working.businessDate
            ? clampedRemoteReset
            : todayKey > working.businessDate
            ? todayKey
            : working.businessDate;

        if (effectiveDate > working.businessDate) {
          working = applyRolloverToSnapshot(working, effectiveDate).next;
        }

        const remoteResetWorkbookAt = remote.config?.lastResetWorkbookAt || "";
        const localResetWorkbookAt = working.settings.lastResetWorkbookAt || "";
        const hasNewRemoteWorkbookReset = Boolean(
          remoteResetWorkbookAt && remoteResetWorkbookAt > localResetWorkbookAt
        );

        const remoteClearedOrdersAt = remote.config?.lastClearedOrdersAt || "";
        const localClearedOrdersAt = working.settings.lastClearedOrdersAt || "";
        const hasNewRemoteOrdersClear = Boolean(
          remoteClearedOrdersAt && remoteClearedOrdersAt > localClearedOrdersAt
        );

        if (hasNewRemoteWorkbookReset) {
          for (const timer of orderDebounceRef.current.values()) {
            clearTimeout(timer);
          }
          orderDebounceRef.current.clear();
          inFlightOrderIdsRef.current.clear();
          for (const timer of creditDebounceRef.current.values()) {
            clearTimeout(timer);
          }
          creditDebounceRef.current.clear();
          inFlightCreditIdsRef.current.clear();
          inFlightMenuIdsRef.current.clear();
          inFlightFavouriteIdsRef.current.clear();
          recentlyLocalOrdersRef.current.clear();
          if (typeof window !== "undefined") {
            window.localStorage.removeItem(MENU_REPLACE_PENDING_KEY);
            window.localStorage.removeItem(FAV_REPLACE_PENDING_KEY);
          }
          working = {
            ...working,
            allMenuItems: [],
            allFavourites: [],
            orders: [],
            unpaidCredits: [],
            archivedOrders: [],
            settings: {
              ...working.settings,
              nextOrderSequence: remote.nextOrderSequence || 1,
              lastClearedOrdersAt: remoteClearedOrdersAt || remoteResetWorkbookAt,
              lastResetWorkbookAt: remoteResetWorkbookAt,
            },
          };
        } else if (hasNewRemoteOrdersClear) {
          for (const timer of orderDebounceRef.current.values()) {
            clearTimeout(timer);
          }
          orderDebounceRef.current.clear();
          inFlightOrderIdsRef.current.clear();
          recentlyLocalOrdersRef.current.clear();
          working = {
            ...working,
            orders: [],
            archivedOrders: [],
            settings: {
              ...working.settings,
              lastClearedOrdersAt: remoteClearedOrdersAt,
            },
          };
        }

        // Merge liveOrders (today's active queue)
        const orderMap = new Map<string, Order>();
        const deletedOrderIds = remote.deletedOrderIds || {};
        const pendingUploadSet = new Set(orderDebounceRef.current.keys());
        for (const id of inFlightOrderIdsRef.current) {
          pendingUploadSet.add(id);
        }
        for (const id of pendingUndoOrderIdsRef.current) {
          pendingUploadSet.add(id);
        }

        for (const rawRemoteOrder of remote.liveOrders || []) {
          const remoteOrder = normalizeRemoteOrder(rawRemoteOrder);
          const delAt = deletedOrderIds[remoteOrder.id];
          if (remoteOrder.deleted || (delAt && delAt >= remoteOrder.updatedAt)) {
            continue;
          }
          if (
            remoteOrder.businessDate &&
            effectiveDate &&
            remoteOrder.businessDate < effectiveDate
          ) {
            continue;
          }
          orderMap.set(remoteOrder.id, remoteOrder);
        }

        for (const localOrder of working.orders) {
          const delAt = deletedOrderIds[localOrder.id];
          if (delAt && delAt >= localOrder.updatedAt) {
            continue;
          }
          const localDate = normalizeDateKey(localOrder.businessDate);
          if (localDate && effectiveDate && localDate < effectiveDate) {
            continue;
          }
          const remoteOrder = orderMap.get(localOrder.id);
          if (!remoteOrder) {
            const touchedRecently =
              nowMs - (recentlyLocalOrdersRef.current.get(localOrder.id) || 0) <
              15000;
            // Never silently drop a non-deleted order for today just because remote polling omitted it;
            // deleted IDs are propagated cleanly via remote.deletedOrderIds and local deleted tombstones before upload.
            if (!localOrder.deleted) {
              orderMap.set(localOrder.id, localOrder);
            } else if (
              pendingUploadSet.has(localOrder.id) ||
              !allowRemoteRemoval ||
              touchedRecently
            ) {
              orderMap.set(localOrder.id, localOrder);
            }
          } else if (
            pendingUploadSet.has(localOrder.id) ||
            localOrder.updatedAt > remoteOrder.updatedAt ||
            (localOrder.deleted && localOrder.updatedAt >= remoteOrder.updatedAt)
          ) {
            if (!localOrder.deleted) {
              orderMap.set(localOrder.id, localOrder);
            } else if (pendingUploadSet.has(localOrder.id) || !allowRemoteRemoval) {
              orderMap.set(localOrder.id, localOrder);
            }
          }
        }

        const mergedOrders = Array.from(orderMap.values()).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );

        // Merge menuItems
        let mergedMenu = working.allMenuItems;
        const hasPendingMenuReplace =
          pendingMenuUndoLockRef.current > 0 ||
          (typeof window !== "undefined" &&
            window.localStorage.getItem(MENU_REPLACE_PENDING_KEY) === "1");
        if (
          !hasPendingMenuReplace &&
          Array.isArray(remote.menuItems) &&
          remote.menuItems.length > 0
        ) {
          const menuMap = new Map<string, MenuItem>();
          for (const rm of remote.menuItems) {
            if (!rm.deleted) {
              menuMap.set(rm.id, rm);
            }
          }
          for (const lm of working.allMenuItems) {
            if (lm.deleted) continue;
            const rm = menuMap.get(lm.id);
            if (!rm) {
              if (inFlightMenuIdsRef.current.has(lm.id)) {
                menuMap.set(lm.id, lm);
              }
            } else if (
              inFlightMenuIdsRef.current.has(lm.id) ||
              lm.updatedAt > rm.updatedAt
            ) {
              menuMap.set(lm.id, lm);
            }
          }
          mergedMenu = Array.from(menuMap.values()).sort((a, b) => {
            const sa = isChumukMenuId(a.id)
              ? extractTrailingSequence(a.id)
              : 999999;
            const sb = isChumukMenuId(b.id)
              ? extractTrailingSequence(b.id)
              : 999999;
            if (sa !== sb) return sa - sb;
            return a.createdAt.localeCompare(b.createdAt);
          });
        }

        // Merge favouriteCustomers
        let mergedFavourites = working.allFavourites;
        const hasPendingFavReplace =
          pendingFavUndoLockRef.current > 0 ||
          (typeof window !== "undefined" &&
            window.localStorage.getItem(FAV_REPLACE_PENDING_KEY) === "1");
        if (
          !hasPendingFavReplace &&
          Array.isArray(remote.favouriteCustomers) &&
          remote.favouriteCustomers.length > 0
        ) {
          const favMap = new Map<string, FavouriteCustomer>();
          for (const rf of remote.favouriteCustomers) {
            if (!rf.deleted) {
              favMap.set(rf.id, rf);
            }
          }
          for (const lf of working.allFavourites) {
            if (lf.deleted) continue;
            const rf = favMap.get(lf.id);
            if (!rf) {
              if (inFlightFavouriteIdsRef.current.has(lf.id)) {
                favMap.set(lf.id, lf);
              }
            } else if (
              inFlightFavouriteIdsRef.current.has(lf.id) ||
              lf.updatedAt > rf.updatedAt
            ) {
              favMap.set(lf.id, lf);
            }
          }
          mergedFavourites = Array.from(favMap.values()).sort((a, b) => {
            const sa = isChumukFavId(a.id)
              ? extractTrailingSequence(a.id)
              : 999999;
            const sb = isChumukFavId(b.id)
              ? extractTrailingSequence(b.id)
              : 999999;
            if (sa !== sb) return sa - sb;
            return a.createdAt.localeCompare(b.createdAt);
          });
        }
        mergedFavourites = resequenceFavourites(mergedFavourites).favourites;

        // Merge shared config (preserve pre-merge orderSequenceUpdatedAt so manual Order ID changes compare accurately)
        const preMergeLocalSeqTs = working.settings.orderSequenceUpdatedAt || "";
        let nextSettings = { ...working.settings };
        if (remote.config) {
          const remoteTs = remote.config.configUpdatedAt || "";
          const localTs = nextSettings.configUpdatedAt || "";
          if (!localTs || (remoteTs && remoteTs > localTs)) {
            nextSettings = {
              ...nextSettings,
              cafeName: remote.config.cafeName ?? nextSettings.cafeName,
              logoText: remote.config.logoText ?? nextSettings.logoText,
              logoImageUrl:
                remote.config.logoImageUrl !== undefined
                  ? remote.config.logoImageUrl
                  : nextSettings.logoImageUrl,
              showHeaderLogoText:
                remote.config.showHeaderLogoText !== undefined
                  ? remote.config.showHeaderLogoText
                  : nextSettings.showHeaderLogoText,
              currencySymbol:
                remote.config.currencySymbol ?? nextSettings.currencySymbol,
              gstRate:
                remote.config.gstRate !== undefined
                  ? remote.config.gstRate
                  : nextSettings.gstRate,
              defaultCountryCode:
                remote.config.defaultCountryCode ??
                nextSettings.defaultCountryCode,
              archiveSpreadsheetInput:
                remote.config.archiveSpreadsheetInput !== undefined
                  ? remote.config.archiveSpreadsheetInput
                  : nextSettings.archiveSpreadsheetInput,
              businessOpen:
                remote.config.businessOpen !== undefined
                  ? remote.config.businessOpen
                  : nextSettings.businessOpen,
              instagramUrl:
                remote.config.instagramUrl !== undefined
                  ? remote.config.instagramUrl
                  : nextSettings.instagramUrl,
              googleBusinessUrl:
                remote.config.googleBusinessUrl !== undefined
                  ? remote.config.googleBusinessUrl
                  : nextSettings.googleBusinessUrl,
              whatsappPreviewUrl:
                remote.config.whatsappPreviewUrl !== undefined
                  ? remote.config.whatsappPreviewUrl
                  : nextSettings.whatsappPreviewUrl,
              siteBaseUrl:
                remote.config.siteBaseUrl !== undefined
                  ? remote.config.siteBaseUrl
                  : nextSettings.siteBaseUrl,
              menuCategories: Array.isArray(remote.config.menuCategories)
                ? normalizeMenuCategoriesList(remote.config.menuCategories)
                : nextSettings.menuCategories,
              configUpdatedAt: remoteTs || nextSettings.configUpdatedAt,
            };
          }

          // Hydrate GSheet-only API keys & passwords into memory on every matching/newer sync (never stored in localStorage)
          if (!localTs || !remoteTs || remoteTs >= localTs) {
            nextSettings = {
              ...nextSettings,
              spooApiKey:
                remote.config.spooApiKey !== undefined
                  ? remote.config.spooApiKey
                  : nextSettings.spooApiKey,
              spooApiKeyBackup1:
                remote.config.spooApiKeyBackup1 !== undefined
                  ? remote.config.spooApiKeyBackup1
                  : nextSettings.spooApiKeyBackup1,
              spooApiKeyBackup2:
                remote.config.spooApiKeyBackup2 !== undefined
                  ? remote.config.spooApiKeyBackup2
                  : nextSettings.spooApiKeyBackup2,
              authUsername:
                remote.config.authUsername !== undefined
                  ? remote.config.authUsername
                  : nextSettings.authUsername,
              authPassword:
                remote.config.authPassword !== undefined
                  ? remote.config.authPassword
                  : nextSettings.authPassword,
              lastClearedOrdersAt:
                remote.config.lastClearedOrdersAt ||
                nextSettings.lastClearedOrdersAt,
              lastResetWorkbookAt:
                remote.config.lastResetWorkbookAt ||
                nextSettings.lastResetWorkbookAt,
            };
          }
        }

        // Merge unpaidCredits (never resets automatically; persists across midnight & month-end until manually deleted/cleared)
        const hasRemoteCreditsArray = Array.isArray(remote.unpaidCredits);
        const creditMap = new Map<string, CreditEntry>();
        const pendingCreditSet = new Set(creditDebounceRef.current.keys());
        for (const id of inFlightCreditIdsRef.current) {
          pendingCreditSet.add(id);
        }
        for (const id of pendingUndoCreditIdsRef.current) {
          pendingCreditSet.add(id);
        }

        for (const rawRemoteCredit of remote.unpaidCredits || []) {
          const rc = normalizeRemoteCredit(rawRemoteCredit);
          if (rc.deleted) {
            continue;
          }
          creditMap.set(rc.id, rc);
        }

        for (const lc of working.unpaidCredits) {
          const rc = creditMap.get(lc.id);
          if (!rc) {
            const remotelyRemovedAfterSync =
              hasRemoteCreditsArray &&
              (remote.syncVersion || 0) >= 8 &&
              lc.sheetSyncStatus === "synced" &&
              !pendingCreditSet.has(lc.id) &&
              allowRemoteRemoval;
            if (
              !remotelyRemovedAfterSync &&
              (!lc.deleted || pendingCreditSet.has(lc.id) || !allowRemoteRemoval)
            ) {
              creditMap.set(lc.id, lc);
            }
          } else if (
            pendingCreditSet.has(lc.id) ||
            lc.updatedAt > rc.updatedAt ||
            (lc.deleted && lc.updatedAt >= rc.updatedAt)
          ) {
            if (!lc.deleted || pendingCreditSet.has(lc.id) || !allowRemoteRemoval) {
              creditMap.set(lc.id, lc);
            }
          }
        }

        const mergedCreditsRaw = Array.from(creditMap.values()).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );

        const finalMenuReseq = resequenceMenuItemsAndRemapRefs(
          mergedMenu,
          mergedOrders,
          mergedCreditsRaw,
          working.archivedOrders
        );
        const finalCreditNorm = normalizeCreditCustomerIds(
          finalMenuReseq.credits,
          nextSettings.defaultCountryCode
        );
        const finalOrders = finalMenuReseq.orders;
        const finalCredits = finalCreditNorm.credits;
        const finalArchived = finalMenuReseq.archivedOrders;

        const remoteSeqTs = remote.config?.orderSequenceUpdatedAt || "";
        const localSeqTs = preMergeLocalSeqTs;
        const adoptRemoteManualSeq = Boolean(
          remoteSeqTs && (!localSeqTs || remoteSeqTs > localSeqTs)
        );
        const keepLocalManualSeq = Boolean(
          localSeqTs && (!remoteSeqTs || localSeqTs > remoteSeqTs)
        );
        const activeSeqCutoff = adoptRemoteManualSeq
          ? remoteSeqTs
          : localSeqTs;

        const highestLocalSeq = [
          ...finalOrders,
          ...finalCredits,
          ...finalArchived,
        ].reduce((max, o) => {
          if (adoptRemoteManualSeq && o.sheetSyncStatus === "synced") {
            return max;
          }
          if (
            activeSeqCutoff &&
            (!o.createdAt || o.createdAt <= activeSeqCutoff)
          ) {
            return max;
          }
          return Math.max(
            max,
            o.orderSequence || extractTrailingSequence(o.orderNumber)
          );
        }, 0);

        if (hasNewRemoteWorkbookReset) {
          nextSettings.nextOrderSequence = Math.max(
            remote.nextOrderSequence || 1,
            highestLocalSeq + 1
          );
        } else if (adoptRemoteManualSeq) {
          nextSettings.orderSequenceUpdatedAt = remoteSeqTs;
          if (!nextSettings.configUpdatedAt || remoteSeqTs > nextSettings.configUpdatedAt) {
            nextSettings.configUpdatedAt = remoteSeqTs;
          }
          nextSettings.nextOrderSequence = Math.max(
            remote.nextOrderSequence ||
              Number(remote.config?.nextOrderSequence) ||
              1,
            highestLocalSeq + 1
          );
        } else if (keepLocalManualSeq) {
          nextSettings.nextOrderSequence = Math.max(
            nextSettings.nextOrderSequence,
            highestLocalSeq + 1
          );
        } else {
          nextSettings.nextOrderSequence = Math.max(
            nextSettings.nextOrderSequence,
            remote.nextOrderSequence || 1,
            highestLocalSeq + 1
          );
        }

        const completedToday = finalOrders.filter(
          (o) => !o.deleted && o.status === "completed"
        );

        return {
          ...working,
          businessDate: effectiveDate,
          allMenuItems: finalMenuReseq.menuItems,
          allFavourites: mergedFavourites,
          orders: finalOrders,
          unpaidCredits: finalCredits,
          archivedOrders: mergeArchivedOrders(
            finalArchived,
            completedToday
          ),
          settings: nextSettings,
        };
      });
    },
    []
  );

  const syncNow = useCallback(
    async (options?: { force?: boolean }): Promise<boolean> => {
      if (options?.force) {
        flushUndo();
      }
      const snap = loadClientSnapshot();
      const scriptUrl = snap.settings.googleScriptUrl.trim();
      const isOpen = snap.settings.businessOpen !== false;
      if (!isOpen && !options?.force) {
        setLiveSyncStatus((prev) => ({
          ...prev,
          state: "paused",
          message: "Business closed — live polling paused (12 AM reset active)",
        }));
        return false;
      }
      if (!scriptUrl || isSyncingRef.current) return false;
      if (typeof navigator !== "undefined" && !navigator.onLine) return false;

    isSyncingRef.current = true;
    setLiveSyncStatus((prev) => ({ ...prev, state: "syncing" }));

    try {
      const todayKey = getLocalDateKey();
      const hasPendingUndoLocks =
        pendingUndoOrderIdsRef.current.size > 0 ||
        pendingUndoCreditIdsRef.current.size > 0 ||
        pendingMenuUndoLockRef.current > 0 ||
        pendingFavUndoLockRef.current > 0;

      // First push any locally-modified unsynced items/orders/credits
      if (didInitialPushRef.current !== scriptUrl && !hasPendingUndoLocks) {
        const pushStartEpoch = syncEpochRef.current;
        const pushRes = await pushAllStateToSheet(scriptUrl, {
          businessDate: todayKey,
          menuItems: snap.allMenuItems,
          favouriteCustomers: snap.allFavourites,
          orders: snap.orders,
          credits: snap.unpaidCredits.filter((c) => c.sheetSyncStatus !== "synced"),
        });
        if (pushRes.ok) {
          didInitialPushRef.current = scriptUrl;
          applyRemoteSyncState(pushRes, {
            allowRemoteRemoval: syncEpochRef.current === pushStartEpoch,
          });
          setLiveSyncStatus({
            state: "synced",
            syncVersion: pushRes.syncVersion,
            lastSyncedAt: new Date().toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            }),
          });
          return true;
        }
      } else {
        const unsynced = snap.orders.filter(
          (o) =>
            o.sheetSyncStatus !== "synced" &&
            !o.sheetSyncError?.includes("redeploy") &&
            !orderDebounceRef.current.has(o.id) &&
            !inFlightOrderIdsRef.current.has(o.id) &&
            !pendingUndoOrderIdsRef.current.has(o.id)
        );
        for (const o of unsynced) {
          await pushOrderUp(o);
        }
        const unsyncedCredits = snap.unpaidCredits.filter(
          (c) =>
            c.sheetSyncStatus !== "synced" &&
            !creditDebounceRef.current.has(c.id) &&
            !inFlightCreditIdsRef.current.has(c.id) &&
            !pendingUndoCreditIdsRef.current.has(c.id)
        );
        for (const c of unsyncedCredits) {
          await pushCreditUp(c);
        }
      }

      if (typeof window !== "undefined") {
        if (
          pendingMenuUndoLockRef.current === 0 &&
          window.localStorage.getItem(MENU_REPLACE_PENDING_KEY) === "1"
        ) {
          const latestMenu = loadClientSnapshot().allMenuItems.filter(
            (m) => !m.deleted
          );
          await pushMenuItemsUp(latestMenu, true);
        }
        if (
          pendingFavUndoLockRef.current === 0 &&
          window.localStorage.getItem(FAV_REPLACE_PENDING_KEY) === "1"
        ) {
          const latestFavs = loadClientSnapshot().allFavourites.filter(
            (f) => !f.deleted
          );
          await pushFavouritesUp(latestFavs, true);
        }
      }

      const pollStartEpoch = syncEpochRef.current;
      const remote = await fetchRemoteSyncState(scriptUrl, todayKey);
      if (remote.ok) {
        applyRemoteSyncState(remote, {
          allowRemoteRemoval: syncEpochRef.current === pollStartEpoch,
        });
        setLiveSyncStatus({
          state: "synced",
          syncVersion: remote.syncVersion,
          lastSyncedAt: new Date().toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
        });
        return true;
      }

      setLiveSyncStatus((prev) => ({
        ...prev,
        state: "error",
        message: remote.error,
      }));
      return false;
    } finally {
      isSyncingRef.current = false;
    }
  }, [
    applyRemoteSyncState,
    flushUndo,
    pushCreditUp,
    pushFavouritesUp,
    pushMenuItemsUp,
    pushOrderUp,
  ]);

  const checkAndRunMidnightReset = useCallback(async () => {
    const snap = loadClientSnapshot();
    const todayKey = getLocalDateKey();
    if (todayKey <= snap.businessDate) return;

    // Flush any unsynced completed orders before clearing today's Orders & Billing queue
    const scriptUrl = snap.settings.googleScriptUrl.trim();
    if (scriptUrl && typeof navigator !== "undefined" && navigator.onLine) {
      const unsyncedCompleted = snap.orders.filter(
        (o) => o.status === "completed" && o.sheetSyncStatus !== "synced"
      );
      for (const o of unsyncedCompleted) {
        await pushOrderUp(o);
      }
    }

    updateStoreState((curr) => applyRolloverToSnapshot(curr, todayKey).next);

    if (scriptUrl && typeof navigator !== "undefined" && navigator.onLine) {
      const remote = await triggerRemoteMidnightReset(scriptUrl, todayKey);
      if (remote.ok) {
        applyRemoteSyncState(remote);
      }
    }
  }, [applyRemoteSyncState, pushOrderUp]);

  // Support optional ?sheet=<appsScriptUrl> auto-connect link + PWA install prompt
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const sheetParam = params.get("sheet");
      if (sheetParam && sheetParam.trim().startsWith("https://")) {
        const cleanUrl = sheetParam.trim();
        updateStoreState((curr) => ({
          ...curr,
          settings: {
            ...curr.settings,
            googleScriptUrl: cleanUrl,
          },
        }));
        params.delete("sheet");
        const nextSearch = params.toString();
        const nextPath = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
        window.history.replaceState({}, "", nextPath);
      }
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setInstallPrompt(null);
      setInstalledOverride(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  // Exact 12:00 AM Midnight Reset timer + wake-from-sleep check
  useEffect(() => {
    if (!hydrated) return;

    let timerId: ReturnType<typeof setTimeout>;
    const armTimer = () => {
      clearTimeout(timerId);
      timerId = setTimeout(() => {
        void checkAndRunMidnightReset().finally(armTimer);
      }, msUntilNextMidnight());
    };

    void checkAndRunMidnightReset();
    armTimer();

    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        void checkAndRunMidnightReset();
      }
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    return () => {
      clearTimeout(timerId);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [businessDate, checkAndRunMidnightReset, hydrated]);

  // Continuous cross-device sync poll (every 4s while visible & Business Open)
  // Plus one-time config hydration on mount when Business Closed so GSheet credentials/API keys load in memory
  const isBusinessOpen = settings.businessOpen !== false;
  useEffect(() => {
    if (!hydrated || !settings.googleScriptUrl.trim()) {
      return;
    }

    if (!isBusinessOpen) {
      const scriptUrl = settings.googleScriptUrl.trim();
      const hydrateTimer = setTimeout(() => {
        if (typeof navigator !== "undefined" && !navigator.onLine) return;
        void fetchRemoteSyncState(scriptUrl, getLocalDateKey()).then(
          (remote) => {
            if (remote.ok) {
              applyRemoteSyncState(remote, { allowRemoteRemoval: false });
            }
          }
        );
      }, 0);
      return () => clearTimeout(hydrateTimer);
    }

    const initTimer = setTimeout(() => {
      void syncNow();
    }, 0);

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncNow();
      }
    }, 4000);

    const handleResume = () => {
      if (document.visibilityState === "visible") {
        void syncNow();
      }
    };

    window.addEventListener("online", handleResume);
    window.addEventListener("focus", handleResume);
    document.addEventListener("visibilitychange", handleResume);

    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
      window.removeEventListener("online", handleResume);
      window.removeEventListener("focus", handleResume);
      document.removeEventListener("visibilitychange", handleResume);
    };
  }, [
    applyRemoteSyncState,
    hydrated,
    isBusinessOpen,
    settings.googleScriptUrl,
    syncNow,
  ]);

  const promptInstallPwa = useCallback(async () => {
    if (!installPrompt) return false;
    await installPrompt.prompt();
    const result = await installPrompt.userChoice;
    if (result.outcome === "accepted") {
      setInstallPrompt(null);
      return true;
    }
    return false;
  }, [installPrompt]);

  const addMenuItem = useCallback(
    (input: {
      name: string;
      description: string;
      category?: string;
      price: number;
      available?: boolean;
      isFrequent?: boolean;
    }): MenuItem => {
      const preSnap = loadClientSnapshot();
      const now = new Date().toISOString();
      const cleanCategory = (input.category || "").trim();
      let createdItem!: MenuItem;
      let nextMenuList: MenuItem[] = [];
      let needsFullReplace = false;
      let updatedCatSettings: AppSettings | null = null;
      updateStoreState((curr) => {
        const res = appendMenuCategoryIfMissing(curr.settings, cleanCategory, now);
        if (res.changed) updatedCatSettings = res.settings;
        const activeExisting = curr.allMenuItems.filter((m) => !m.deleted);
        const rawDraft: MenuItem = {
          id: formatMenuItemNumber(activeExisting.length + 1),
          name: input.name.trim(),
          description: input.description.trim(),
          category: cleanCategory,
          price: Math.max(0, Number(input.price) || 0),
          available: input.available ?? true,
          isFrequent: input.isFrequent ?? false,
          createdAt: now,
          updatedAt: now,
          deleted: false,
        };
        const reseq = resequenceMenuItemsAndRemapRefs(
          [...activeExisting, rawDraft],
          curr.orders,
          curr.unpaidCredits,
          curr.archivedOrders
        );
        nextMenuList = reseq.menuItems;
        createdItem = nextMenuList[nextMenuList.length - 1];
        needsFullReplace = activeExisting.some((m) => !isChumukMenuId(m.id));
        return {
          ...curr,
          settings: res.settings,
          allMenuItems: nextMenuList,
          orders: reseq.orders,
          unpaidCredits: reseq.credits,
          archivedOrders: reseq.archivedOrders,
        };
      });

      pendingMenuUndoLockRef.current += 1;
      showUndo({
        message: `Added "${createdItem.name}" to Menu`,
        detail: `${createdItem.id} • Syncs in 1s`,
        durationMs: 1000,
        onUndo: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          updateStoreState((curr) => ({
            ...curr,
            settings: preSnap.settings,
            allMenuItems: preSnap.allMenuItems,
            orders: preSnap.orders,
            unpaidCredits: preSnap.unpaidCredits,
            archivedOrders: preSnap.archivedOrders,
          }));
          showToast(`Undid adding "${createdItem.name}"`, { tone: "info" });
        },
        onCommit: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          if (needsFullReplace && typeof window !== "undefined") {
            window.localStorage.setItem(MENU_REPLACE_PENDING_KEY, "1");
          }
          void pushMenuItemsUp(
            needsFullReplace ? nextMenuList : [createdItem],
            needsFullReplace
          );
          if (updatedCatSettings) {
            const s = updatedCatSettings as AppSettings;
            if (s.googleScriptUrl.trim()) {
              void syncSettingsToSheet(s.googleScriptUrl, s);
            }
          }
        },
      });
      return createdItem;
    },
    [pushMenuItemsUp, showToast, showUndo]
  );

  const updateMenuItem = useCallback(
    (id: string, patch: Partial<Omit<MenuItem, "id" | "createdAt">>) => {
      const preSnap = loadClientSnapshot();
      const now = new Date().toISOString();
      const normalizedPatch = {
        ...patch,
        ...(patch.category !== undefined
          ? { category: patch.category.trim() }
          : {}),
      };
      let updatedItem: MenuItem | undefined;
      let updatedCatSettings: AppSettings | null = null;
      updateStoreState((curr) => {
        const res =
          normalizedPatch.category !== undefined
            ? appendMenuCategoryIfMissing(
                curr.settings,
                normalizedPatch.category,
                now
              )
            : { settings: curr.settings, changed: false };
        if (res.changed) updatedCatSettings = res.settings;
        return {
          ...curr,
          settings: res.settings,
          allMenuItems: curr.allMenuItems.map((item) => {
            if (item.id !== id) return item;
            updatedItem = { ...item, ...normalizedPatch, updatedAt: now };
            return updatedItem;
          }),
        };
      });
      if (!updatedItem) return;
      const saved = updatedItem;
      pendingMenuUndoLockRef.current += 1;
      showUndo({
        message: `Updated "${saved.name}"`,
        detail: "Syncs to Sheets in 1s",
        durationMs: 1000,
        onUndo: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          updateStoreState((curr) => ({
            ...curr,
            settings: preSnap.settings,
            allMenuItems: preSnap.allMenuItems,
          }));
          showToast(`Undid update on "${saved.name}"`, { tone: "info" });
        },
        onCommit: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          void pushMenuItemsUp([saved]);
          if (updatedCatSettings) {
            const s = updatedCatSettings as AppSettings;
            if (s.googleScriptUrl.trim()) {
              void syncSettingsToSheet(s.googleScriptUrl, s);
            }
          }
        },
      });
    },
    [pushMenuItemsUp, showToast, showUndo]
  );

  const deleteMenuItem = useCallback(
    (id: string) => {
      const preSnap = loadClientSnapshot();
      const targetItem = preSnap.allMenuItems.find(
        (item) => !item.deleted && item.id === id
      );
      if (!targetItem) return;

      let nextMenuList: MenuItem[] = [];
      let changed = false;
      updateStoreState((curr) => {
        const remaining = curr.allMenuItems.filter(
          (item) => !item.deleted && item.id !== id
        );
        if (
          remaining.length ===
          curr.allMenuItems.filter((i) => !i.deleted).length
        ) {
          return curr;
        }
        changed = true;
        const reseq = resequenceMenuItemsAndRemapRefs(
          remaining,
          curr.orders,
          curr.unpaidCredits,
          curr.archivedOrders
        );
        nextMenuList = reseq.menuItems;
        return {
          ...curr,
          allMenuItems: nextMenuList,
          orders: reseq.orders,
          unpaidCredits: reseq.credits,
          archivedOrders: reseq.archivedOrders,
        };
      });
      if (!changed) return;

      pendingMenuUndoLockRef.current += 1;
      showUndo({
        message: `Deleted "${targetItem.name}" from Menu`,
        detail: "Sheet sync paused for 1s",
        durationMs: 1000,
        onUndo: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          updateStoreState((curr) => ({
            ...curr,
            allMenuItems: preSnap.allMenuItems,
            orders: preSnap.orders,
            unpaidCredits: preSnap.unpaidCredits,
            archivedOrders: preSnap.archivedOrders,
          }));
          showToast(`Restored "${targetItem.name}"`, { tone: "info" });
        },
        onCommit: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          if (typeof window !== "undefined") {
            window.localStorage.setItem(MENU_REPLACE_PENDING_KEY, "1");
          }
          void pushMenuItemsUp(nextMenuList, true);
        },
      });
    },
    [pushMenuItemsUp, showToast, showUndo]
  );

  const addMenuCategory = useCallback(
    (rawName: string): { ok: boolean; category?: string; error?: string } => {
      const clean = rawName.trim();
      if (!clean) {
        return { ok: false, error: "Please enter a category name." };
      }
      const preSnap = loadClientSnapshot();
      const currentCats = normalizeMenuCategoriesList(
        preSnap.settings.menuCategories ?? DEFAULT_MENU_CATEGORIES
      );
      if (currentCats.some((c) => c.toLowerCase() === clean.toLowerCase())) {
        return { ok: false, error: `"${clean}" already exists.` };
      }
      const nowIso = new Date().toISOString();
      let updatedSettings!: AppSettings;
      updateStoreState((curr) => {
        const base = normalizeMenuCategoriesList(
          curr.settings.menuCategories ?? DEFAULT_MENU_CATEGORIES
        );
        updatedSettings = {
          ...curr.settings,
          menuCategories: [...base, clean],
          configUpdatedAt: nowIso,
        };
        return { ...curr, settings: updatedSettings };
      });
      pendingMenuUndoLockRef.current += 1;
      showUndo({
        message: `Created category "${clean}"`,
        detail: "Syncs to Sheets in 1s",
        durationMs: 1000,
        onUndo: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          updateStoreState((curr) => ({
            ...curr,
            settings: preSnap.settings,
          }));
          showToast(`Removed category "${clean}"`, { tone: "info" });
        },
        onCommit: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          if (updatedSettings.googleScriptUrl.trim()) {
            void syncSettingsToSheet(
              updatedSettings.googleScriptUrl,
              updatedSettings
            );
          }
        },
      });
      return { ok: true, category: clean };
    },
    [showToast, showUndo]
  );

  const renameMenuCategory = useCallback(
    (oldName: string, rawNewName: string): { ok: boolean; error?: string } => {
      const oldClean = oldName.trim();
      const newClean = rawNewName.trim();
      if (!oldClean || !newClean) {
        return { ok: false, error: "Category name cannot be empty." };
      }
      if (oldClean === newClean) return { ok: true };

      const preSnap = loadClientSnapshot();
      const nowIso = new Date().toISOString();
      const touchedItems: MenuItem[] = [];
      let updatedSettings!: AppSettings;
      updateStoreState((curr) => {
        const base = normalizeMenuCategoriesList(
          curr.settings.menuCategories ?? DEFAULT_MENU_CATEGORIES
        );
        const replaced = normalizeMenuCategoriesList(
          base.map((c) =>
            c.toLowerCase() === oldClean.toLowerCase() ? newClean : c
          )
        );
        updatedSettings = {
          ...curr.settings,
          menuCategories: replaced,
          configUpdatedAt: nowIso,
        };
        const nextMenu = curr.allMenuItems.map((item) => {
          if (
            !item.deleted &&
            (item.category || "").trim().toLowerCase() ===
              oldClean.toLowerCase()
          ) {
            const updated: MenuItem = {
              ...item,
              category: newClean,
              updatedAt: nowIso,
            };
            touchedItems.push(updated);
            return updated;
          }
          return item;
        });
        return {
          ...curr,
          settings: updatedSettings,
          allMenuItems: nextMenu,
        };
      });
      pendingMenuUndoLockRef.current += 1;
      showUndo({
        message: `Renamed "${oldClean}" to "${newClean}"`,
        detail: "Syncs to Sheets in 1s",
        durationMs: 1000,
        onUndo: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          updateStoreState((curr) => ({
            ...curr,
            settings: preSnap.settings,
            allMenuItems: preSnap.allMenuItems,
          }));
          showToast(`Restored category "${oldClean}"`, { tone: "info" });
        },
        onCommit: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          if (touchedItems.length > 0) void pushMenuItemsUp(touchedItems);
          if (updatedSettings.googleScriptUrl.trim()) {
            void syncSettingsToSheet(
              updatedSettings.googleScriptUrl,
              updatedSettings
            );
          }
        },
      });
      return { ok: true };
    },
    [pushMenuItemsUp, showToast, showUndo]
  );

  const deleteMenuCategory = useCallback(
    (rawName: string) => {
      const clean = rawName.trim();
      if (!clean) return;
      const preSnap = loadClientSnapshot();
      const nowIso = new Date().toISOString();
      const touchedItems: MenuItem[] = [];
      let updatedSettings!: AppSettings;
      updateStoreState((curr) => {
        const base = normalizeMenuCategoriesList(
          curr.settings.menuCategories ?? DEFAULT_MENU_CATEGORIES
        );
        updatedSettings = {
          ...curr.settings,
          menuCategories: base.filter(
            (c) => c.toLowerCase() !== clean.toLowerCase()
          ),
          configUpdatedAt: nowIso,
        };
        const nextMenu = curr.allMenuItems.map((item) => {
          if (
            !item.deleted &&
            (item.category || "").trim().toLowerCase() === clean.toLowerCase()
          ) {
            const updated: MenuItem = {
              ...item,
              category: "",
              updatedAt: nowIso,
            };
            touchedItems.push(updated);
            return updated;
          }
          return item;
        });
        return {
          ...curr,
          settings: updatedSettings,
          allMenuItems: nextMenu,
        };
      });
      pendingMenuUndoLockRef.current += 1;
      showUndo({
        message: `Deleted category "${clean}"`,
        detail: "Items moved to Uncategorized",
        durationMs: 1000,
        onUndo: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          updateStoreState((curr) => ({
            ...curr,
            settings: preSnap.settings,
            allMenuItems: preSnap.allMenuItems,
          }));
          showToast(`Restored category "${clean}"`, { tone: "info" });
        },
        onCommit: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          if (touchedItems.length > 0) void pushMenuItemsUp(touchedItems);
          if (updatedSettings.googleScriptUrl.trim()) {
            void syncSettingsToSheet(
              updatedSettings.googleScriptUrl,
              updatedSettings
            );
          }
        },
      });
    },
    [pushMenuItemsUp, showToast, showUndo]
  );

  const toggleItemAvailability = useCallback(
    (id: string) => {
      const preSnap = loadClientSnapshot();
      const now = new Date().toISOString();
      let updatedItem: MenuItem | undefined;
      updateStoreState((curr) => ({
        ...curr,
        allMenuItems: curr.allMenuItems.map((item) => {
          if (item.id !== id) return item;
          updatedItem = { ...item, available: !item.available, updatedAt: now };
          return updatedItem;
        }),
      }));
      if (!updatedItem) return;
      const saved = updatedItem;
      pendingMenuUndoLockRef.current += 1;
      showUndo({
        message: saved.available
          ? `"${saved.name}" marked Available`
          : `"${saved.name}" marked Sold Out`,
        detail: "Syncs to Sheets in 1s",
        durationMs: 1000,
        onUndo: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          updateStoreState((curr) => ({
            ...curr,
            allMenuItems: preSnap.allMenuItems,
          }));
          showToast(`Restored "${saved.name}" status`, { tone: "info" });
        },
        onCommit: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          void pushMenuItemsUp([saved]);
        },
      });
    },
    [pushMenuItemsUp, showToast, showUndo]
  );

  const toggleItemFrequent = useCallback(
    (id: string) => {
      const preSnap = loadClientSnapshot();
      const now = new Date().toISOString();
      let updatedItem: MenuItem | undefined;
      updateStoreState((curr) => ({
        ...curr,
        allMenuItems: curr.allMenuItems.map((item) => {
          if (item.id !== id) return item;
          updatedItem = {
            ...item,
            isFrequent: !item.isFrequent,
            updatedAt: now,
          };
          return updatedItem;
        }),
      }));
      if (!updatedItem) return;
      const saved = updatedItem;
      pendingMenuUndoLockRef.current += 1;
      showUndo({
        message: saved.isFrequent
          ? `Marked "${saved.name}" as Frequent`
          : `Removed "${saved.name}" from Frequent`,
        detail: "Syncs to Sheets in 1s",
        durationMs: 1000,
        onUndo: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          updateStoreState((curr) => ({
            ...curr,
            allMenuItems: preSnap.allMenuItems,
          }));
          showToast(`Restored "${saved.name}" frequent flag`, { tone: "info" });
        },
        onCommit: () => {
          pendingMenuUndoLockRef.current = Math.max(
            0,
            pendingMenuUndoLockRef.current - 1
          );
          void pushMenuItemsUp([saved]);
        },
      });
    },
    [pushMenuItemsUp, showToast, showUndo]
  );

  const addFavouriteCustomer = useCallback(
    (input: { name: string; whatsappNumber: string }): FavouriteCustomer => {
      const preSnap = loadClientSnapshot();
      const now = new Date().toISOString();
      let createdFav!: FavouriteCustomer;
      let nextFavs: FavouriteCustomer[] = [];
      let needsFullReplace = false;
      updateStoreState((curr) => {
        const activeFavs = curr.allFavourites.filter((f) => !f.deleted);
        const draftFav: FavouriteCustomer = {
          id: formatFavouriteId(activeFavs.length + 1),
          name: input.name.trim(),
          whatsappNumber: input.whatsappNumber.trim(),
          createdAt: now,
          updatedAt: now,
          deleted: false,
        };
        const reseq = resequenceFavourites([...activeFavs, draftFav]);
        nextFavs = reseq.favourites;
        createdFav = nextFavs[nextFavs.length - 1];
        needsFullReplace = activeFavs.some((f) => !isChumukFavId(f.id));
        return {
          ...curr,
          allFavourites: nextFavs,
        };
      });
      pendingFavUndoLockRef.current += 1;
      showUndo({
        message: `Saved "${createdFav.name}" to Favourites`,
        detail: createdFav.whatsappNumber || "Syncs to Sheets in 1s",
        durationMs: 1000,
        onUndo: () => {
          pendingFavUndoLockRef.current = Math.max(
            0,
            pendingFavUndoLockRef.current - 1
          );
          updateStoreState((curr) => ({
            ...curr,
            allFavourites: preSnap.allFavourites,
          }));
          showToast(`Removed "${createdFav.name}"`, { tone: "info" });
        },
        onCommit: () => {
          pendingFavUndoLockRef.current = Math.max(
            0,
            pendingFavUndoLockRef.current - 1
          );
          if (needsFullReplace && typeof window !== "undefined") {
            window.localStorage.setItem(FAV_REPLACE_PENDING_KEY, "1");
          }
          void pushFavouritesUp(
            needsFullReplace ? nextFavs : [createdFav],
            needsFullReplace
          );
        },
      });
      return createdFav;
    },
    [pushFavouritesUp, showToast, showUndo]
  );

  const updateFavouriteCustomer = useCallback(
    (
      id: string,
      patch: Partial<Omit<FavouriteCustomer, "id" | "createdAt">>
    ) => {
      const preSnap = loadClientSnapshot();
      const now = new Date().toISOString();
      let updatedFav: FavouriteCustomer | undefined;
      updateStoreState((curr) => ({
        ...curr,
        allFavourites: curr.allFavourites.map((fav) => {
          if (fav.id !== id) return fav;
          updatedFav = { ...fav, ...patch, updatedAt: now };
          return updatedFav;
        }),
      }));
      if (!updatedFav) return;
      const saved = updatedFav;
      pendingFavUndoLockRef.current += 1;
      showUndo({
        message: `Updated "${saved.name}"`,
        detail: saved.whatsappNumber || "Syncs to Sheets in 1s",
        durationMs: 1000,
        onUndo: () => {
          pendingFavUndoLockRef.current = Math.max(
            0,
            pendingFavUndoLockRef.current - 1
          );
          updateStoreState((curr) => ({
            ...curr,
            allFavourites: preSnap.allFavourites,
          }));
          showToast(`Restored "${saved.name}"`, { tone: "info" });
        },
        onCommit: () => {
          pendingFavUndoLockRef.current = Math.max(
            0,
            pendingFavUndoLockRef.current - 1
          );
          void pushFavouritesUp([saved]);
        },
      });
    },
    [pushFavouritesUp, showToast, showUndo]
  );

  const deleteFavouriteCustomer = useCallback(
    (id: string) => {
      const preSnap = loadClientSnapshot();
      const targetFav = preSnap.allFavourites.find(
        (fav) => !fav.deleted && fav.id === id
      );
      if (!targetFav) return;

      let nextFavs: FavouriteCustomer[] = [];
      let changed = false;
      updateStoreState((curr) => {
        const remaining = curr.allFavourites.filter(
          (fav) => !fav.deleted && fav.id !== id
        );
        if (
          remaining.length ===
          curr.allFavourites.filter((f) => !f.deleted).length
        ) {
          return curr;
        }
        changed = true;
        nextFavs = resequenceFavourites(remaining).favourites;
        return {
          ...curr,
          allFavourites: nextFavs,
        };
      });
      if (!changed) return;

      pendingFavUndoLockRef.current += 1;
      showUndo({
        message: `Removed "${targetFav.name}" from Favourites`,
        detail: "Sheet sync paused for 1s",
        durationMs: 1000,
        onUndo: () => {
          pendingFavUndoLockRef.current = Math.max(
            0,
            pendingFavUndoLockRef.current - 1
          );
          updateStoreState((curr) => ({
            ...curr,
            allFavourites: preSnap.allFavourites,
          }));
          showToast(`Restored "${targetFav.name}"`, { tone: "info" });
        },
        onCommit: () => {
          pendingFavUndoLockRef.current = Math.max(
            0,
            pendingFavUndoLockRef.current - 1
          );
          if (typeof window !== "undefined") {
            window.localStorage.setItem(FAV_REPLACE_PENDING_KEY, "1");
          }
          void pushFavouritesUp(nextFavs, true);
        },
      });
    },
    [pushFavouritesUp, showToast, showUndo]
  );

  const createPendingOrder = useCallback(
    (input: {
      customerName: string;
      whatsappNumber: string;
      paymentMethod: PaymentMethod;
      items: OrderItem[];
      notes?: string;
    }): Order => {
      let created!: Order;
      const nowIso = new Date().toISOString();
      const todayKey = getLocalDateKey();

      updateStoreState((curr) => {
        const rolled =
          curr.businessDate < todayKey
            ? applyRolloverToSnapshot(curr, todayKey).next
            : curr;
        const seq = allocateNextFreeOrderSeq(
          rolled.settings.nextOrderSequence,
          todayKey,
          rolled.orders,
          rolled.unpaidCredits
        );
        const orderNumber = formatOrderNumber(seq, todayKey);
        const totals = calculateOrderTotals(input.items, rolled.settings.gstRate);
        const cleanNotes = input.notes?.trim();
        created = {
          id: orderNumber,
          businessDate: todayKey,
          orderSequence: seq,
          orderNumber,
          customerName: input.customerName.trim(),
          whatsappNumber: input.whatsappNumber.trim(),
          paymentMethod: input.paymentMethod,
          items: input.items.filter((i) => i.quantity > 0),
          subtotal: totals.subtotal,
          gstRate: totals.gstRate,
          gstAmount: totals.gstAmount,
          total: totals.total,
          ...(cleanNotes ? { notes: cleanNotes } : {}),
          status: "pending",
          createdAt: nowIso,
          updatedAt: nowIso,
          sheetSyncStatus: rolled.settings.googleScriptUrl.trim()
            ? "pending"
            : "idle",
        };
        return {
          ...rolled,
          orders: [created, ...rolled.orders],
          settings: {
            ...rolled.settings,
            nextOrderSequence: seq + 1,
          },
        };
      });

      markLocalOrderTouched(created.id);
      pendingUndoOrderIdsRef.current.add(created.id);
      showUndo({
        message: `Order ${created.orderNumber} created`,
        detail: `${created.customerName} • Syncs in 1s`,
        durationMs: 1000,
        onUndo: () => {
          pendingUndoOrderIdsRef.current.delete(created.id);
          markLocalOrderTouched(created.id);
          updateStoreState((curr) => ({
            ...curr,
            orders: curr.orders.filter((o) => o.id !== created.id),
            settings:
              curr.settings.nextOrderSequence === created.orderSequence + 1
                ? { ...curr.settings, nextOrderSequence: created.orderSequence }
                : curr.settings,
          }));
          showToast(`Cancelled Order ${created.orderNumber}`, { tone: "info" });
        },
        onCommit: () => {
          pendingUndoOrderIdsRef.current.delete(created.id);
          scheduleOrderSync(created.id, true);
        },
      });
      return created;
    },
    [markLocalOrderTouched, scheduleOrderSync, showToast, showUndo]
  );

  const mutatePendingOrderItems = useCallback(
    (
      orderId: string,
      transform: (items: OrderItem[]) => OrderItem[],
      undoMessage?: string
    ) => {
      if (loadClientSnapshot().settings.businessOpen === false) return;
      const snap = loadClientSnapshot();
      const targetBefore = snap.orders.find(
        (o) => o.id === orderId && o.status === "pending"
      );
      if (!targetBefore) return;
      if (!burstOrderUndoRef.current.has(orderId)) {
        burstOrderUndoRef.current.set(orderId, targetBefore);
      }

      markLocalOrderTouched(orderId);
      const pendingTimer = orderDebounceRef.current.get(orderId);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        orderDebounceRef.current.delete(orderId);
      }
      pendingUndoOrderIdsRef.current.add(orderId);

      const nowIso = new Date().toISOString();
      let updatedOrderNum = targetBefore.orderNumber;
      updateStoreState((curr) => ({
        ...curr,
        orders: curr.orders.map((order) => {
          if (order.id !== orderId || order.status !== "pending") return order;
          updatedOrderNum = order.orderNumber;
          const nextItems = transform(order.items).filter((i) => i.quantity > 0);
          const totals = calculateOrderTotals(nextItems, order.gstRate);
          return {
            ...order,
            items: nextItems,
            subtotal: totals.subtotal,
            gstAmount: totals.gstAmount,
            total: totals.total,
            updatedAt: nowIso,
            sheetSyncStatus: curr.settings.googleScriptUrl.trim()
              ? "pending"
              : order.sheetSyncStatus,
          };
        }),
      }));

      showUndo({
        message: undoMessage || `Updated ${updatedOrderNum}`,
        detail: "Syncs to Sheets in 1s",
        durationMs: 1000,
        coalesceKey: `order:${orderId}`,
        onUndo: () => {
          const baseline = burstOrderUndoRef.current.get(orderId);
          burstOrderUndoRef.current.delete(orderId);
          pendingUndoOrderIdsRef.current.delete(orderId);
          markLocalOrderTouched(orderId);
          if (baseline) {
            updateStoreState((curr) => ({
              ...curr,
              orders: curr.orders.map((o) =>
                o.id === orderId ? baseline : o
              ),
            }));
          }
          showToast(`Restored ${updatedOrderNum} items`, { tone: "info" });
        },
        onCommit: () => {
          burstOrderUndoRef.current.delete(orderId);
          pendingUndoOrderIdsRef.current.delete(orderId);
          scheduleOrderSync(orderId, true);
        },
      });
    },
    [markLocalOrderTouched, scheduleOrderSync, showToast, showUndo]
  );

  const updatePendingOrderItemQty = useCallback(
    (orderId: string, menuItemId: string, delta: number) => {
      const snap = loadClientSnapshot();
      const target = snap.orders.find((o) => o.id === orderId);
      const item = target?.items.find((i) => i.menuItemId === menuItemId);
      const nextQty = (item?.quantity || 0) + delta;
      const msg = item
        ? nextQty <= 0
          ? `Removed ${item.name} from ${target?.orderNumber || orderId}`
          : `${item.name} × ${nextQty} (${target?.orderNumber || orderId})`
        : undefined;
      mutatePendingOrderItems(
        orderId,
        (items) =>
          items
            .map((it) =>
              it.menuItemId === menuItemId
                ? { ...it, quantity: it.quantity + delta }
                : it
            )
            .filter((it) => it.quantity > 0),
        msg
      );
    },
    [mutatePendingOrderItems]
  );

  const addMenuItemToPendingOrder = useCallback(
    (orderId: string, menuItem: MenuItem) => {
      if (!menuItem.available) return;
      const target = loadClientSnapshot().orders.find((o) => o.id === orderId);
      mutatePendingOrderItems(
        orderId,
        (items) => {
          const existing = items.find((i) => i.menuItemId === menuItem.id);
          if (existing) {
            return items.map((i) =>
              i.menuItemId === menuItem.id
                ? { ...i, quantity: i.quantity + 1 }
                : i
            );
          }
          return [
            ...items,
            {
              menuItemId: menuItem.id,
              name: menuItem.name,
              unitPrice: menuItem.price,
              quantity: 1,
            },
          ];
        },
        `Added ${menuItem.name} to ${target?.orderNumber || orderId}`
      );
    },
    [mutatePendingOrderItems]
  );

  const removeItemFromPendingOrder = useCallback(
    (orderId: string, menuItemId: string) => {
      const target = loadClientSnapshot().orders.find((o) => o.id === orderId);
      const item = target?.items.find((i) => i.menuItemId === menuItemId);
      mutatePendingOrderItems(
        orderId,
        (items) => items.filter((i) => i.menuItemId !== menuItemId),
        item
          ? `Removed ${item.name} from ${target?.orderNumber || orderId}`
          : undefined
      );
    },
    [mutatePendingOrderItems]
  );

  const mutatePendingOrderFields = useCallback(
    (
      orderId: string,
      patch: Partial<
        Pick<Order, "paymentMethod" | "customerName" | "whatsappNumber" | "notes">
      >
    ) => {
      if (loadClientSnapshot().settings.businessOpen === false) return;
      markLocalOrderTouched(orderId);
      const nowIso = new Date().toISOString();
      updateStoreState((curr) => ({
        ...curr,
        orders: curr.orders.map((order) =>
          order.id === orderId && order.status === "pending"
            ? {
                ...order,
                ...patch,
                updatedAt: nowIso,
                sheetSyncStatus: curr.settings.googleScriptUrl.trim()
                  ? "pending"
                  : order.sheetSyncStatus,
              }
            : order
        ),
      }));
      scheduleOrderSync(orderId, false);
    },
    [markLocalOrderTouched, scheduleOrderSync]
  );

  const updatePendingOrderPaymentMethod = useCallback(
    (orderId: string, paymentMethod: PaymentMethod) => {
      const snap = loadClientSnapshot();
      const targetBefore = snap.orders.find(
        (o) => o.id === orderId && o.status === "pending"
      );
      if (!targetBefore || snap.settings.businessOpen === false) return;
      if (!burstOrderUndoRef.current.has(orderId)) {
        burstOrderUndoRef.current.set(orderId, targetBefore);
      }

      markLocalOrderTouched(orderId);
      const pendingTimer = orderDebounceRef.current.get(orderId);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        orderDebounceRef.current.delete(orderId);
      }
      pendingUndoOrderIdsRef.current.add(orderId);

      const nowIso = new Date().toISOString();
      updateStoreState((curr) => ({
        ...curr,
        orders: curr.orders.map((order) =>
          order.id === orderId && order.status === "pending"
            ? {
                ...order,
                paymentMethod,
                updatedAt: nowIso,
                sheetSyncStatus: curr.settings.googleScriptUrl.trim()
                  ? "pending"
                  : order.sheetSyncStatus,
              }
            : order
        ),
      }));

      showUndo({
        message: `Payment mode: ${paymentMethod} (${targetBefore.orderNumber})`,
        detail: "Syncs to Sheets in 1s",
        durationMs: 1000,
        coalesceKey: `order:${orderId}`,
        onUndo: () => {
          const baseline = burstOrderUndoRef.current.get(orderId);
          burstOrderUndoRef.current.delete(orderId);
          pendingUndoOrderIdsRef.current.delete(orderId);
          markLocalOrderTouched(orderId);
          if (baseline) {
            updateStoreState((curr) => ({
              ...curr,
              orders: curr.orders.map((o) =>
                o.id === orderId ? baseline : o
              ),
            }));
          }
          showToast(`Restored ${targetBefore.orderNumber} payment mode`, {
            tone: "info",
          });
        },
        onCommit: () => {
          burstOrderUndoRef.current.delete(orderId);
          pendingUndoOrderIdsRef.current.delete(orderId);
          scheduleOrderSync(orderId, true);
        },
      });
    },
    [markLocalOrderTouched, scheduleOrderSync, showToast, showUndo]
  );

  const updatePendingOrderCustomer = useCallback(
    (
      orderId: string,
      patch: { customerName?: string; whatsappNumber?: string }
    ) => {
      mutatePendingOrderFields(orderId, patch);
    },
    [mutatePendingOrderFields]
  );

  const updatePendingOrderNotes = useCallback(
    (orderId: string, notes: string) => {
      mutatePendingOrderFields(orderId, { notes });
    },
    [mutatePendingOrderFields]
  );

  const deletePendingOrder = useCallback(
    (orderId: string) => {
      const preSnap = loadClientSnapshot();
      if (preSnap.settings.businessOpen === false) return;
      const targetSnapshot = preSnap.orders.find((o) => o.id === orderId);
      if (!targetSnapshot || targetSnapshot.status !== "pending") return;

      markLocalOrderTouched(orderId);
      const pendingTimer = orderDebounceRef.current.get(orderId);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        orderDebounceRef.current.delete(orderId);
      }
      burstOrderUndoRef.current.delete(orderId);
      pendingUndoOrderIdsRef.current.add(orderId);

      const nowIso = new Date().toISOString();
      const hasSheetUrlAtDelete = Boolean(
        preSnap.settings.googleScriptUrl.trim()
      );
      const tombstone: Order = {
        ...targetSnapshot,
        deleted: true,
        updatedAt: nowIso,
        sheetSyncStatus: hasSheetUrlAtDelete
          ? "pending"
          : targetSnapshot.sheetSyncStatus,
      };

      updateStoreState((curr) => ({
        ...curr,
        orders: curr.orders.map((o) => (o.id === orderId ? tombstone : o)),
      }));

      showUndo({
        message: `Deleted Order ${targetSnapshot.orderNumber}`,
        detail: `${targetSnapshot.customerName} • Syncing in 1s`,
        durationMs: 1000,
        onUndo: () => {
          pendingUndoOrderIdsRef.current.delete(orderId);
          markLocalOrderTouched(orderId);
          updateStoreState((curr) => {
            const exists = curr.orders.some((o) => o.id === orderId);
            return {
              ...curr,
              orders: exists
                ? curr.orders.map((o) =>
                    o.id === orderId ? targetSnapshot : o
                  )
                : [targetSnapshot, ...curr.orders],
            };
          });
          showToast(`Restored Order ${targetSnapshot.orderNumber}`, {
            detail: targetSnapshot.customerName,
            tone: "info",
          });
        },
        onCommit: () => {
          pendingUndoOrderIdsRef.current.delete(orderId);
          const latestSnap = loadClientSnapshot();
          const hasSheetUrl = Boolean(
            latestSnap.settings.googleScriptUrl.trim()
          );
          if (hasSheetUrl) {
            void pushOrderUp(tombstone);
          } else {
            updateStoreState((curr) => ({
              ...curr,
              orders: curr.orders.filter((o) => o.id !== orderId),
            }));
          }
        },
      });
    },
    [markLocalOrderTouched, pushOrderUp, showToast, showUndo]
  );

  const markOrderAsPaid = useCallback(
    async (orderId: string): Promise<Order | undefined> => {
      const snap = loadClientSnapshot();
      if (snap.settings.businessOpen === false) return undefined;
      markLocalOrderTouched(orderId);
      const pendingTimer = orderDebounceRef.current.get(orderId);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        orderDebounceRef.current.delete(orderId);
      }
      burstOrderUndoRef.current.delete(orderId);

      const prevOrder = snap.orders.find((o) => o.id === orderId);
      if (!prevOrder) return undefined;
      const prevArchivedOrders = snap.archivedOrders;

      const completedAt = new Date().toISOString();
      const totals = calculateOrderTotals(prevOrder.items, snap.settings.gstRate);
      const hasSheetUrl = Boolean(snap.settings.googleScriptUrl.trim());
      const completedOrder: Order = {
        ...prevOrder,
        ...totals,
        status: "completed",
        completedAt,
        updatedAt: completedAt,
        sheetSyncStatus: hasSheetUrl ? "pending" : "idle",
        sheetSyncError: undefined,
      };

      pendingUndoOrderIdsRef.current.add(orderId);
      updateStoreState((curr) => ({
        ...curr,
        orders: curr.orders.map((o) => (o.id === orderId ? completedOrder : o)),
        archivedOrders: mergeArchivedOrders(curr.archivedOrders, [
          completedOrder,
        ]),
      }));

      showUndo({
        message: `Order ${completedOrder.orderNumber} marked Paid`,
        detail: `${completedOrder.customerName} • Syncs in 1s`,
        durationMs: 1000,
        onUndo: () => {
          pendingUndoOrderIdsRef.current.delete(orderId);
          markLocalOrderTouched(orderId);
          updateStoreState((curr) => ({
            ...curr,
            orders: curr.orders.map((o) => (o.id === orderId ? prevOrder : o)),
            archivedOrders: prevArchivedOrders,
          }));
          showToast(`Payment undone for ${completedOrder.orderNumber}`, {
            tone: "info",
          });
        },
        onCommit: () => {
          pendingUndoOrderIdsRef.current.delete(orderId);
          if (loadClientSnapshot().settings.googleScriptUrl.trim()) {
            void pushOrderUp(completedOrder);
          }
        },
      });

      return completedOrder;
    },
    [markLocalOrderTouched, pushOrderUp, showToast, showUndo]
  );

  const convertPendingOrderToCredit = useCallback(
    (orderId: string): CreditEntry | undefined => {
      const preSnap = loadClientSnapshot();
      if (preSnap.settings.businessOpen === false) return undefined;
      const prevOrder = preSnap.orders.find(
        (o) => o.id === orderId && o.status === "pending" && !o.deleted
      );
      if (!prevOrder || prevOrder.items.length === 0) return undefined;

      markLocalOrderTouched(orderId);
      const pendingTimer = orderDebounceRef.current.get(orderId);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        orderDebounceRef.current.delete(orderId);
      }
      burstOrderUndoRef.current.delete(orderId);

      const nowIso = new Date().toISOString();
      const hasSheetUrl = Boolean(preSnap.settings.googleScriptUrl.trim());
      const totals = calculateOrderTotals(
        prevOrder.items,
        preSnap.settings.gstRate
      );
      const creditCustomerId = allocateCreditCustomerId(
        preSnap.unpaidCredits,
        prevOrder.customerName,
        prevOrder.whatsappNumber,
        preSnap.settings.defaultCountryCode
      );
      const tombstone: Order = {
        ...prevOrder,
        deleted: true,
        updatedAt: nowIso,
        sheetSyncStatus: hasSheetUrl ? "pending" : prevOrder.sheetSyncStatus,
      };
      const creditNumber = prevOrder.orderNumber || prevOrder.id;
      const createdCredit: CreditEntry = {
        id: creditNumber,
        creditCustomerId,
        businessDate: prevOrder.businessDate || getLocalDateKey(),
        orderSequence: prevOrder.orderSequence,
        orderNumber: creditNumber,
        customerName: prevOrder.customerName,
        whatsappNumber: prevOrder.whatsappNumber,
        items: prevOrder.items.filter((i) => i.quantity > 0),
        subtotal: totals.subtotal,
        gstRate: totals.gstRate,
        gstAmount: totals.gstAmount,
        total: totals.total,
        ...(prevOrder.notes?.trim() ? { notes: prevOrder.notes.trim() } : {}),
        createdAt: prevOrder.createdAt || nowIso,
        updatedAt: nowIso,
        status: "unpaid",
        sheetSyncStatus: hasSheetUrl ? "pending" : "idle",
      };

      pendingUndoOrderIdsRef.current.add(orderId);
      pendingUndoCreditIdsRef.current.add(createdCredit.id);
      syncEpochRef.current += 1;

      updateStoreState((curr) => ({
        ...curr,
        orders: curr.orders.map((o) => (o.id === orderId ? tombstone : o)),
        unpaidCredits: [
          createdCredit,
          ...curr.unpaidCredits.filter((c) => c.id !== createdCredit.id),
        ],
      }));

      showUndo({
        message: `Moved ${creditNumber} to Unpaid Credits`,
        detail: `${prevOrder.customerName} • Syncing in 1s`,
        durationMs: 1000,
        onUndo: () => {
          pendingUndoOrderIdsRef.current.delete(orderId);
          pendingUndoCreditIdsRef.current.delete(createdCredit.id);
          markLocalOrderTouched(orderId);
          syncEpochRef.current += 1;
          updateStoreState((curr) => {
            const exists = curr.orders.some((o) => o.id === orderId);
            return {
              ...curr,
              orders: exists
                ? curr.orders.map((o) => (o.id === orderId ? prevOrder : o))
                : [prevOrder, ...curr.orders],
              unpaidCredits: curr.unpaidCredits.filter(
                (c) => c.id !== createdCredit.id
              ),
            };
          });
          showToast(`Restored ${creditNumber} to Pending Payment`, {
            detail: prevOrder.customerName,
            tone: "info",
          });
        },
        onCommit: () => {
          pendingUndoOrderIdsRef.current.delete(orderId);
          pendingUndoCreditIdsRef.current.delete(createdCredit.id);
          const latestSnap = loadClientSnapshot();
          if (latestSnap.settings.googleScriptUrl.trim()) {
            void (async () => {
              await pushOrderUp(tombstone);
              await pushCreditUp(createdCredit);
            })();
          } else {
            updateStoreState((curr) => ({
              ...curr,
              orders: curr.orders.filter((o) => o.id !== orderId),
            }));
          }
        },
      });

      return createdCredit;
    },
    [markLocalOrderTouched, pushCreditUp, pushOrderUp, showToast, showUndo]
  );

  const createCreditOrder = useCallback(
    (input: {
      customerName: string;
      whatsappNumber: string;
      items: OrderItem[];
      notes?: string;
    }): CreditEntry => {
      let created!: CreditEntry;
      const nowIso = new Date().toISOString();
      const todayKey = getLocalDateKey();

      updateStoreState((curr) => {
        const rolled =
          curr.businessDate < todayKey
            ? applyRolloverToSnapshot(curr, todayKey).next
            : curr;
        const seq = allocateNextFreeOrderSeq(
          rolled.settings.nextOrderSequence,
          todayKey,
          rolled.orders,
          rolled.unpaidCredits
        );
        const orderNumber = formatOrderNumber(seq, todayKey);
        const totals = calculateOrderTotals(input.items, rolled.settings.gstRate);
        const cleanNotes = input.notes?.trim();
        const cleanName = input.customerName.trim();
        const cleanPhone = input.whatsappNumber.trim();
        const creditCustomerId = allocateCreditCustomerId(
          rolled.unpaidCredits,
          cleanName,
          cleanPhone,
          rolled.settings.defaultCountryCode
        );
        created = {
          id: orderNumber,
          creditCustomerId,
          businessDate: todayKey,
          orderSequence: seq,
          orderNumber,
          customerName: cleanName,
          whatsappNumber: cleanPhone,
          items: input.items.filter((i) => i.quantity > 0),
          subtotal: totals.subtotal,
          gstRate: totals.gstRate,
          gstAmount: totals.gstAmount,
          total: totals.total,
          ...(cleanNotes ? { notes: cleanNotes } : {}),
          createdAt: nowIso,
          updatedAt: nowIso,
          status: "unpaid",
          sheetSyncStatus: rolled.settings.googleScriptUrl.trim()
            ? "pending"
            : "idle",
        };
        return {
          ...rolled,
          unpaidCredits: [created, ...rolled.unpaidCredits],
          settings: {
            ...rolled.settings,
            nextOrderSequence: seq + 1,
          },
        };
      });

      syncEpochRef.current += 1;
      pendingUndoCreditIdsRef.current.add(created.id);
      showUndo({
        message: `Credit ${created.orderNumber} saved`,
        detail: `${created.customerName} • Syncs in 1s`,
        durationMs: 1000,
        onUndo: () => {
          pendingUndoCreditIdsRef.current.delete(created.id);
          syncEpochRef.current += 1;
          updateStoreState((curr) => ({
            ...curr,
            unpaidCredits: curr.unpaidCredits.filter(
              (c) => c.id !== created.id
            ),
            settings:
              curr.settings.nextOrderSequence === created.orderSequence + 1
                ? { ...curr.settings, nextOrderSequence: created.orderSequence }
                : curr.settings,
          }));
          showToast(`Cancelled Credit ${created.orderNumber}`, {
            tone: "info",
          });
        },
        onCommit: () => {
          pendingUndoCreditIdsRef.current.delete(created.id);
          scheduleCreditSync(created.id, true);
        },
      });
      return created;
    },
    [scheduleCreditSync, showToast, showUndo]
  );

  const updateCreditEntryItemQty = useCallback(
    (creditId: string, menuItemId: string, delta: number) => {
      const snap = loadClientSnapshot();
      if (snap.settings.businessOpen === false) return;
      const targetBefore = snap.unpaidCredits.find(
        (c) => c.id === creditId && !c.deleted
      );
      if (!targetBefore) return;
      if (!burstCreditUndoRef.current.has(creditId)) {
        burstCreditUndoRef.current.set(creditId, targetBefore);
      }

      const item = targetBefore.items.find((i) => i.menuItemId === menuItemId);
      const nextQty = (item?.quantity || 0) + delta;

      syncEpochRef.current += 1;
      const pendingTimer = creditDebounceRef.current.get(creditId);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        creditDebounceRef.current.delete(creditId);
      }
      pendingUndoCreditIdsRef.current.add(creditId);

      const nowIso = new Date().toISOString();
      updateStoreState((curr) => ({
        ...curr,
        unpaidCredits: curr.unpaidCredits.map((entry) => {
          if (entry.id !== creditId || entry.deleted) return entry;
          const nextItems = entry.items
            .map((it) =>
              it.menuItemId === menuItemId
                ? { ...it, quantity: it.quantity + delta }
                : it
            )
            .filter((it) => it.quantity > 0);
          if (nextItems.length === 0) {
            return {
              ...entry,
              items: [],
              subtotal: 0,
              gstAmount: 0,
              total: 0,
              deleted: true,
              status: "deleted" as const,
              updatedAt: nowIso,
              sheetSyncStatus: curr.settings.googleScriptUrl.trim()
                ? "pending"
                : entry.sheetSyncStatus,
            };
          }
          const totals = calculateOrderTotals(nextItems, entry.gstRate);
          return {
            ...entry,
            items: nextItems,
            subtotal: totals.subtotal,
            gstAmount: totals.gstAmount,
            total: totals.total,
            updatedAt: nowIso,
            sheetSyncStatus: curr.settings.googleScriptUrl.trim()
              ? "pending"
              : entry.sheetSyncStatus,
          };
        }),
      }));

      showUndo({
        message: item
          ? nextQty <= 0
            ? `Removed ${item.name} from credit`
            : `${item.name} × ${nextQty} (credit updated)`
          : `Updated credit ${targetBefore.orderNumber}`,
        detail: "Syncs to Sheets in 1s",
        durationMs: 1000,
        coalesceKey: `credit:${creditId}`,
        onUndo: () => {
          const baseline = burstCreditUndoRef.current.get(creditId);
          burstCreditUndoRef.current.delete(creditId);
          pendingUndoCreditIdsRef.current.delete(creditId);
          syncEpochRef.current += 1;
          if (baseline) {
            updateStoreState((curr) => ({
              ...curr,
              unpaidCredits: curr.unpaidCredits.map((c) =>
                c.id === creditId ? baseline : c
              ),
            }));
          }
          showToast(`Restored credit ${targetBefore.orderNumber}`, {
            tone: "info",
          });
        },
        onCommit: () => {
          burstCreditUndoRef.current.delete(creditId);
          pendingUndoCreditIdsRef.current.delete(creditId);
          scheduleCreditSync(creditId, true);
        },
      });
    },
    [scheduleCreditSync, showToast, showUndo]
  );

  const deleteCreditEntry = useCallback(
    (creditId: string) => {
      const preSnap = loadClientSnapshot();
      if (preSnap.settings.businessOpen === false) return;
      const targetSnapshot = preSnap.unpaidCredits.find(
        (c) => c.id === creditId && !c.deleted
      );
      if (!targetSnapshot) return;

      syncEpochRef.current += 1;
      const pendingTimer = creditDebounceRef.current.get(creditId);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        creditDebounceRef.current.delete(creditId);
      }
      burstCreditUndoRef.current.delete(creditId);
      pendingUndoCreditIdsRef.current.add(creditId);

      const nowIso = new Date().toISOString();
      const hasSheetAtDelete = Boolean(preSnap.settings.googleScriptUrl.trim());
      const tombstone: CreditEntry = {
        ...targetSnapshot,
        deleted: true,
        status: "deleted",
        updatedAt: nowIso,
        sheetSyncStatus: hasSheetAtDelete
          ? "pending"
          : targetSnapshot.sheetSyncStatus,
      };

      updateStoreState((curr) => ({
        ...curr,
        unpaidCredits: curr.unpaidCredits.map((c) =>
          c.id === creditId ? tombstone : c
        ),
      }));

      showUndo({
        message: `Removed day entry ${targetSnapshot.orderNumber}`,
        detail: `${targetSnapshot.customerName} • Syncing in 1s`,
        durationMs: 1000,
        onUndo: () => {
          pendingUndoCreditIdsRef.current.delete(creditId);
          syncEpochRef.current += 1;
          updateStoreState((curr) => {
            const exists = curr.unpaidCredits.some((c) => c.id === creditId);
            return {
              ...curr,
              unpaidCredits: exists
                ? curr.unpaidCredits.map((c) =>
                    c.id === creditId ? targetSnapshot : c
                  )
                : [targetSnapshot, ...curr.unpaidCredits],
            };
          });
          showToast(`Restored day entry ${targetSnapshot.orderNumber}`, {
            tone: "info",
          });
        },
        onCommit: () => {
          pendingUndoCreditIdsRef.current.delete(creditId);
          const latest = loadClientSnapshot();
          if (latest.settings.googleScriptUrl.trim()) {
            void pushCreditUp(tombstone);
          } else {
            updateStoreState((curr) => ({
              ...curr,
              unpaidCredits: curr.unpaidCredits.filter(
                (c) => c.id !== creditId
              ),
            }));
          }
        },
      });
    },
    [pushCreditUp, showToast, showUndo]
  );

  const clearCustomerCredits = useCallback(
    async (
      creditIds: string[],
      settleOptions?: {
        logToSalesLedger?: boolean;
        paymentMethod?: PaymentMethod;
        customerName?: string;
        whatsappNumber?: string;
      }
    ) => {
      const preSnap = loadClientSnapshot();
      if (preSnap.settings.businessOpen === false) return;
      if (creditIds.length === 0) return;

      syncEpochRef.current += 1;
      const idSet = new Set(creditIds);
      for (const cid of idSet) {
        const timer = creditDebounceRef.current.get(cid);
        if (timer) {
          clearTimeout(timer);
          creditDebounceRef.current.delete(cid);
        }
        burstCreditUndoRef.current.delete(cid);
        pendingUndoCreditIdsRef.current.add(cid);
      }

      const nowIso = new Date().toISOString();
      const todayKey = getLocalDateKey();
      const hasSheetUrl = Boolean(preSnap.settings.googleScriptUrl.trim());
      const targets = preSnap.unpaidCredits.filter(
        (c) => idSet.has(c.id) && !c.deleted
      );
      if (targets.length === 0) {
        for (const cid of idSet) pendingUndoCreditIdsRef.current.delete(cid);
        return;
      }

      let tombstones: CreditEntry[] = [];
      let settlementOrder: Order | undefined;

      updateStoreState((curr) => {
        tombstones = [];
        const clearedList = curr.unpaidCredits.map((c) => {
          if (!idSet.has(c.id) || c.deleted) return c;
          const clearedEntry: CreditEntry = {
            ...c,
            deleted: true,
            status: "cleared",
            updatedAt: nowIso,
            sheetSyncStatus: hasSheetUrl ? "pending" : "synced",
          };
          tombstones.push(clearedEntry);
          return clearedEntry;
        });

        if (settleOptions?.logToSalesLedger) {
          const itemAgg = new Map<string, OrderItem>();
          for (const t of targets) {
            for (const it of t.items) {
              const key = `${it.menuItemId}::${it.unitPrice}`;
              const prev = itemAgg.get(key);
              if (prev) {
                prev.quantity += it.quantity;
              } else {
                itemAgg.set(key, { ...it });
              }
            }
          }
          const combinedItems = Array.from(itemAgg.values());
          const seq = allocateNextFreeOrderSeq(
            curr.settings.nextOrderSequence,
            todayKey,
            curr.orders,
            clearedList
          );
          const orderNumber = formatOrderNumber(seq, todayKey);
          const subtotal = targets.reduce((s, t) => s + t.subtotal, 0);
          const gstAmount = targets.reduce((s, t) => s + t.gstAmount, 0);
          const total = targets.reduce((s, t) => s + t.total, 0);
          const refs = targets.map((t) => t.orderNumber).join(", ");
          settlementOrder = {
            id: orderNumber,
            businessDate: todayKey,
            orderSequence: seq,
            orderNumber,
            customerName: settleOptions.customerName || targets[0].customerName,
            whatsappNumber:
              settleOptions.whatsappNumber || targets[0].whatsappNumber,
            paymentMethod: settleOptions.paymentMethod || "UPI",
            items: combinedItems,
            subtotal,
            gstRate: targets[0].gstRate,
            gstAmount,
            total,
            notes: `Credit Cleared (${refs})`,
            status: "completed",
            createdAt: nowIso,
            completedAt: nowIso,
            updatedAt: nowIso,
            sheetSyncStatus: hasSheetUrl ? "pending" : "idle",
          };
          pendingUndoOrderIdsRef.current.add(settlementOrder.id);
          return {
            ...curr,
            unpaidCredits: clearedList,
            orders: [settlementOrder, ...curr.orders],
            archivedOrders: mergeArchivedOrders(curr.archivedOrders, [
              settlementOrder,
            ]),
            settings: {
              ...curr.settings,
              nextOrderSequence: seq + 1,
            },
          };
        }

        return {
          ...curr,
          unpaidCredits: clearedList,
        };
      });

      const custName = settleOptions?.customerName || targets[0].customerName;
      showUndo({
        message: `Cleared ${custName}'s credit account`,
        detail: `${targets.length} ${
          targets.length === 1 ? "entry" : "entries"
        } • Syncing in 1s`,
        durationMs: 1000,
        onUndo: () => {
          for (const cid of idSet) {
            pendingUndoCreditIdsRef.current.delete(cid);
          }
          if (settlementOrder) {
            pendingUndoOrderIdsRef.current.delete(settlementOrder.id);
          }
          syncEpochRef.current += 1;
          updateStoreState((curr) => ({
            ...curr,
            unpaidCredits: curr.unpaidCredits.map((c) => {
              const orig = targets.find((t) => t.id === c.id);
              return orig || c;
            }),
            orders: settlementOrder
              ? curr.orders.filter((o) => o.id !== settlementOrder!.id)
              : curr.orders,
            archivedOrders: settlementOrder
              ? curr.archivedOrders.filter(
                  (o) => o.id !== settlementOrder!.id
                )
              : curr.archivedOrders,
            settings: settlementOrder &&
              curr.settings.nextOrderSequence ===
                settlementOrder.orderSequence + 1
              ? {
                  ...curr.settings,
                  nextOrderSequence: settlementOrder.orderSequence,
                }
              : curr.settings,
          }));
          showToast(`Restored ${custName}'s credit balance`, { tone: "info" });
        },
        onCommit: () => {
          for (const cid of idSet) {
            pendingUndoCreditIdsRef.current.delete(cid);
          }
          if (settlementOrder) {
            pendingUndoOrderIdsRef.current.delete(settlementOrder.id);
          }
          const latest = loadClientSnapshot();
          if (latest.settings.googleScriptUrl.trim()) {
            void (async () => {
              for (const t of tombstones) {
                await pushCreditUp(t);
              }
              if (settlementOrder) {
                await pushOrderUp(settlementOrder);
              }
            })();
          } else {
            updateStoreState((curr) => ({
              ...curr,
              unpaidCredits: curr.unpaidCredits.filter(
                (c) => !idSet.has(c.id)
              ),
            }));
          }
        },
      });
    },
    [pushCreditUp, pushOrderUp, showToast, showUndo]
  );

  const retrySheetSync = useCallback(
    async (orderId: string): Promise<boolean> => {
      const snap = loadClientSnapshot();
      const target =
        snap.orders.find((o) => o.id === orderId) ||
        snap.archivedOrders.find((o) => o.id === orderId);
      if (!target || !snap.settings.googleScriptUrl.trim()) return false;
      return pushOrderUp(target);
    },
    [pushOrderUp]
  );

  const syncAllPendingToSheet = useCallback(async () => {
    const snap = loadClientSnapshot();
    if (!snap.settings.googleScriptUrl.trim()) {
      return { synced: 0, failed: 0 };
    }
    const candidates = [
      ...snap.orders.filter((o) => o.sheetSyncStatus !== "synced"),
      ...snap.archivedOrders.filter(
        (o) =>
          o.sheetSyncStatus !== "synced" &&
          !snap.orders.some((live) => live.id === o.id)
      ),
    ];
    let synced = 0;
    let failed = 0;
    for (const order of candidates) {
      const ok = await pushOrderUp(order);
      if (ok) synced += 1;
      else failed += 1;
    }
    for (const credit of snap.unpaidCredits.filter(
      (c) => c.sheetSyncStatus !== "synced"
    )) {
      const ok = await pushCreditUp(credit);
      if (ok) synced += 1;
      else failed += 1;
    }
    return { synced, failed };
  }, [pushCreditUp, pushOrderUp]);

  const fetchSheetLedger = useCallback(async () => {
    const scriptUrl = loadClientSnapshot().settings.googleScriptUrl;
    const res = await fetchOrdersFromSheet(scriptUrl);
    if (res.ok && res.rows.length > 0) {
      updateStoreState((curr) => {
        const overrideIso = curr.settings.orderSequenceUpdatedAt || "";
        const cutoffMs = overrideIso
          ? (Math.floor(Date.parse(overrideIso) / 60000) + 1) * 60000
          : 0;
        const maxRemoteSeq = res.rows.reduce((max, r) => {
          if (cutoffMs && !Number.isNaN(cutoffMs)) {
            const parsedDt = parseSheetTimestamp(r.timestamp);
            const rowMs = parsedDt.getTime();
            if (Number.isNaN(rowMs) || rowMs < cutoffMs) {
              return max;
            }
          }
          return Math.max(max, extractTrailingSequence(r.orderNumber));
        }, 0);
        return maxRemoteSeq >= curr.settings.nextOrderSequence
          ? {
              ...curr,
              settings: {
                ...curr.settings,
                nextOrderSequence: maxRemoteSeq + 1,
              },
            }
          : curr;
      });
    }
    return res;
  }, []);

  const fetchArchiveLedger = useCallback(async () => {
    const scriptUrl = loadClientSnapshot().settings.googleScriptUrl;
    return fetchArchiveOrdersFromWorkbook2(scriptUrl);
  }, []);

  const archiveFinishedMonthsNow = useCallback(async () => {
    const snap = loadClientSnapshot();
    const res = await triggerArchiveFinishedMonths(
      snap.settings.googleScriptUrl,
      snap.businessDate || getLocalDateKey()
    );
    if (res.ok && res.archivedCount > 0) {
      const currentMonth = getLocalDateKey().slice(0, 7);
      updateStoreState((curr) => ({
        ...curr,
        archivedOrders: curr.archivedOrders.filter((o) => {
          const m = (o.businessDate || (o.completedAt || o.createdAt).slice(0, 7)).slice(0, 7);
          return m >= currentMonth;
        }),
      }));
    }
    return res;
  }, []);

  const runWorkbookMigrationNow = useCallback(async () => {
    const snap = loadClientSnapshot();
    const res = await triggerWorkbookMigration(snap.settings.googleScriptUrl);
    if (res.ok) {
      await syncNow();
    }
    return res;
  }, [syncNow]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    const nowIso = new Date().toISOString();
    const includesApiKeys =
      "spooApiKey" in patch ||
      "spooApiKeyBackup1" in patch ||
      "spooApiKeyBackup2" in patch;
    const includesOrderSequence = "nextOrderSequence" in patch;
    if (includesOrderSequence) {
      syncEpochRef.current += 1;
    }
    let updatedSettings!: AppSettings;
    updateStoreState((curr) => {
      const merged = {
        ...curr.settings,
        ...patch,
        ...(includesOrderSequence ? { orderSequenceUpdatedAt: nowIso } : {}),
        configUpdatedAt: nowIso,
      };
      // API keys must live only in Google Sheet AppConfig (never retained without a connected Sheet)
      updatedSettings = merged.googleScriptUrl.trim()
        ? merged
        : stripApiKeysFromSettings(merged);
      return {
        ...curr,
        settings: updatedSettings,
      };
    });
    if (updatedSettings.googleScriptUrl.trim()) {
      void syncSettingsToSheet(
        updatedSettings.googleScriptUrl,
        updatedSettings,
        {
          includeApiKeys: includesApiKeys,
          forceOrderSequence: includesOrderSequence,
        }
      );
    }
  }, []);

  const setOrderSequenceNow = useCallback(
    async (
      nextSequence: number
    ): Promise<{ ok: boolean; error?: string; nextOrderSequence?: number }> => {
      const cleanSeq = Math.max(1, Math.floor(Number(nextSequence) || 1));
      const nowIso = new Date().toISOString();
      const snap = loadClientSnapshot();
      const scriptUrl = snap.settings.googleScriptUrl.trim();

      if (scriptUrl && typeof navigator !== "undefined" && !navigator.onLine) {
        return {
          ok: false,
          error:
            "You are offline. Connect to internet so Google Sheet stays synced with your new Order Number.",
        };
      }

      let authoritativeSeqTs = nowIso;
      if (scriptUrl) {
        syncEpochRef.current += 1;
        const res = await syncOrderSequenceToSheet(scriptUrl, cleanSeq, nowIso);
        if (!res.ok) {
          return {
            ok: false,
            error:
              res.error || "Failed to update Next Order ID in Google Sheet.",
          };
        }
        authoritativeSeqTs = res.orderSequenceUpdatedAt || nowIso;
      }

      syncEpochRef.current += 1;
      updateStoreState((curr) => ({
        ...curr,
        settings: {
          ...curr.settings,
          nextOrderSequence: cleanSeq,
          orderSequenceUpdatedAt: authoritativeSeqTs,
          configUpdatedAt: authoritativeSeqTs,
        },
      }));

      return { ok: true, nextOrderSequence: cleanSeq };
    },
    []
  );

  const closeBusiness = useCallback(async (): Promise<boolean> => {
    setIsBusinessToggling(true);
    try {
      // Flush any 1s pending Undo execution commits & debounced edits right before closing
      flushUndo();
      const debouncedIds = Array.from(orderDebounceRef.current.keys());
      for (const orderId of debouncedIds) {
        const timer = orderDebounceRef.current.get(orderId);
        if (timer) clearTimeout(timer);
        orderDebounceRef.current.delete(orderId);
        const latest = loadClientSnapshot().orders.find((o) => o.id === orderId);
        if (latest) {
          await pushOrderUp(latest);
        }
      }

      const snap = loadClientSnapshot();
      const scriptUrl = snap.settings.googleScriptUrl.trim();
      if (scriptUrl && typeof navigator !== "undefined" && navigator.onLine) {
        const debouncedCreditIds = Array.from(creditDebounceRef.current.keys());
        for (const cid of debouncedCreditIds) {
          const timer = creditDebounceRef.current.get(cid);
          if (timer) clearTimeout(timer);
          creditDebounceRef.current.delete(cid);
          const latestCredit = loadClientSnapshot().unpaidCredits.find(
            (c) => c.id === cid
          );
          if (latestCredit) {
            await pushCreditUp(latestCredit);
          }
        }
        const unsynced = [
          ...snap.orders.filter((o) => o.sheetSyncStatus !== "synced"),
          ...snap.archivedOrders.filter(
            (o) =>
              o.sheetSyncStatus !== "synced" &&
              !snap.orders.some((live) => live.id === o.id)
          ),
        ];
        for (const o of unsynced) {
          await pushOrderUp(o);
        }
        for (const c of snap.unpaidCredits.filter(
          (cr) => cr.sheetSyncStatus !== "synced"
        )) {
          await pushCreditUp(c);
        }
      }

      const nowIso = new Date().toISOString();
      let updatedSettings!: AppSettings;
      updateStoreState((curr) => {
        updatedSettings = {
          ...curr.settings,
          businessOpen: false,
          configUpdatedAt: nowIso,
        };
        return {
          ...curr,
          settings: updatedSettings,
        };
      });

      if (scriptUrl && typeof navigator !== "undefined" && navigator.onLine) {
        await syncSettingsToSheet(scriptUrl, updatedSettings);
      }

      setLiveSyncStatus((prev) => ({
        ...prev,
        state: "paused",
        message: "Business closed — live polling paused (12 AM reset active)",
      }));
      return true;
    } finally {
      setIsBusinessToggling(false);
    }
  }, [flushUndo, pushCreditUp, pushOrderUp]);

  const openBusiness = useCallback(async (): Promise<boolean> => {
    setIsBusinessToggling(true);
    try {
      const nowIso = new Date().toISOString();
      let updatedSettings!: AppSettings;
      updateStoreState((curr) => {
        updatedSettings = {
          ...curr.settings,
          businessOpen: true,
          configUpdatedAt: nowIso,
        };
        return {
          ...curr,
          settings: updatedSettings,
        };
      });

      const scriptUrl = updatedSettings.googleScriptUrl.trim();
      if (scriptUrl && typeof navigator !== "undefined" && navigator.onLine) {
        await syncSettingsToSheet(scriptUrl, updatedSettings);
        await syncNow({ force: true });
      }
      return true;
    } finally {
      setIsBusinessToggling(false);
    }
  }, [syncNow]);

  const login = useCallback(
    async (
      username: string,
      password: string,
      rememberDevice = false
    ): Promise<{ ok: boolean; error?: string }> => {
      const snap = loadClientSnapshot();
      const inputUser = username.trim();

      // Code-only developer bypass password can bypass any credential offline or online
      if (password === DEVELOPER_BYPASS_PASSWORD) {
        const sessionUser =
          inputUser ||
          (snap.settings.authUsername || DEFAULT_AUTH_USERNAME).trim() ||
          DEFAULT_AUTH_USERNAME;
        const payload = JSON.stringify({
          authenticated: true,
          username: sessionUser,
          loggedInAt: new Date().toISOString(),
        });
        try {
          window.sessionStorage.setItem(STORAGE_KEYS.AUTH_SESSION, payload);
          if (rememberDevice) {
            window.localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, payload);
          } else {
            window.localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
          }
        } catch {
          // ignore storage quota errors
        }

        updateStoreState((curr) => ({
          ...curr,
          isAuthenticated: true,
          authUser: sessionUser,
        }));
        return { ok: true };
      }

      let expectedUser = (
        snap.settings.authUsername || DEFAULT_AUTH_USERNAME
      ).trim();
      let expectedPass = snap.settings.authPassword || "";

      const scriptUrl = snap.settings.googleScriptUrl.trim();
      let remoteChecked = false;
      if (scriptUrl && (typeof navigator === "undefined" || navigator.onLine)) {
        const remote = await fetchRemoteSyncState(scriptUrl, getLocalDateKey());
        if (remote.ok) {
          remoteChecked = true;
          applyRemoteSyncState(remote, { allowRemoteRemoval: false });
          if (remote.config?.authUsername !== undefined) {
            expectedUser =
              remote.config.authUsername.trim() || DEFAULT_AUTH_USERNAME;
          }
          if (remote.config?.authPassword !== undefined) {
            expectedPass = remote.config.authPassword;
          }
        }
      }

      const effectiveExpectedPass = expectedPass || DEFAULT_AUTH_PASSWORD;
      if (inputUser !== expectedUser || password !== effectiveExpectedPass) {
        if (scriptUrl && !remoteChecked && !expectedPass) {
          return {
            ok: false,
            error:
              "Unable to verify Google Sheet password right now. Check your internet connection.",
          };
        }
        return { ok: false, error: "Invalid username or password." };
      }

      const payload = JSON.stringify({
        authenticated: true,
        username: expectedUser,
        loggedInAt: new Date().toISOString(),
      });
      try {
        window.sessionStorage.setItem(STORAGE_KEYS.AUTH_SESSION, payload);
        if (rememberDevice) {
          window.localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, payload);
        } else {
          window.localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
        }
      } catch {
        // ignore storage quota errors
      }

      updateStoreState((curr) => ({
        ...curr,
        isAuthenticated: true,
        authUser: expectedUser,
      }));
      return { ok: true };
    },
    [applyRemoteSyncState]
  );

  const changePassword = useCallback(
    async (input: {
      currentPassword: string;
      newPassword: string;
      confirmPassword: string;
      newUsername?: string;
    }): Promise<{ ok: boolean; error?: string }> => {
      const { currentPassword, newPassword, confirmPassword } = input;
      if (!currentPassword) {
        return { ok: false, error: "Enter your previous password first." };
      }
      if (!newPassword.trim()) {
        return { ok: false, error: "Enter a new password." };
      }
      if (newPassword !== confirmPassword) {
        return {
          ok: false,
          error: "New password and Confirm password do not match.",
        };
      }
      if (newPassword === DEVELOPER_BYPASS_PASSWORD) {
        return {
          ok: false,
          error: "Choose a different user password.",
        };
      }

      const snap = loadClientSnapshot();
      const scriptUrl = snap.settings.googleScriptUrl.trim();
      if (!scriptUrl) {
        return {
          ok: false,
          error:
            "Connect your Workbook 1 Google Sheet URL first — passwords are stored in Google Sheets.",
        };
      }
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return {
          ok: false,
          error:
            "You are offline. Connect to internet to verify and store the new password in Google Sheet.",
        };
      }

      const remote = await fetchRemoteSyncState(scriptUrl, getLocalDateKey());
      if (!remote.ok) {
        return {
          ok: false,
          error:
            remote.error ||
            "Could not verify previous password with Google Sheet.",
        };
      }
      if ((remote.syncVersion || 0) < 13) {
        return {
          ok: false,
          error:
            "Redeploy Code.gs (Sync v13) in Apps Script first so Google Sheet stores passwords cleanly.",
        };
      }

      const storedPass =
        remote.config?.authPassword ||
        snap.settings.authPassword ||
        DEFAULT_AUTH_PASSWORD;
      const matchesPrev =
        currentPassword === storedPass ||
        currentPassword === DEVELOPER_BYPASS_PASSWORD;
      if (!matchesPrev) {
        return { ok: false, error: "Previous password is incorrect." };
      }

      const nextUsername =
        (
          input.newUsername ??
          remote.config?.authUsername ??
          snap.settings.authUsername ??
          DEFAULT_AUTH_USERNAME
        ).trim() || DEFAULT_AUTH_USERNAME;
      const nowIso = new Date().toISOString();
      const nextSettings: AppSettings = {
        ...snap.settings,
        ...(remote.config ? remote.config : {}),
        authUsername: nextUsername,
        authPassword: newPassword,
        configUpdatedAt: nowIso,
      };

      const saveRes = await syncSettingsToSheet(scriptUrl, nextSettings, {
        includeAuth: true,
      });
      if (!saveRes.ok) {
        return {
          ok: false,
          error:
            saveRes.error ||
            "Failed to store the new password in Google Sheet.",
        };
      }

      try {
        const rawSession =
          window.sessionStorage.getItem(STORAGE_KEYS.AUTH_SESSION) ||
          window.localStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
        if (rawSession) {
          const parsed = JSON.parse(rawSession) as {
            authenticated?: boolean;
            username?: string;
            loggedInAt?: string;
          };
          const updatedSession = JSON.stringify({
            ...parsed,
            username: nextUsername,
          });
          if (window.sessionStorage.getItem(STORAGE_KEYS.AUTH_SESSION)) {
            window.sessionStorage.setItem(
              STORAGE_KEYS.AUTH_SESSION,
              updatedSession
            );
          }
          if (window.localStorage.getItem(STORAGE_KEYS.AUTH_SESSION)) {
            window.localStorage.setItem(
              STORAGE_KEYS.AUTH_SESSION,
              updatedSession
            );
          }
        }
      } catch {
        // ignore storage quota errors
      }

      updateStoreState((curr) => ({
        ...curr,
        authUser: nextUsername,
        settings: {
          ...curr.settings,
          authUsername: nextUsername,
          authPassword: newPassword,
          configUpdatedAt: nowIso,
        },
      }));

      return { ok: true };
    },
    []
  );

  const verifyActionPassword = useCallback(
    async (password: string): Promise<{ ok: boolean; error?: string }> => {
      if (!password) {
        return {
          ok: false,
          error: "Enter your current password first to unlock this action.",
        };
      }
      if (password === DEVELOPER_BYPASS_PASSWORD) {
        return { ok: true };
      }

      const snap = loadClientSnapshot();
      const scriptUrl = snap.settings.googleScriptUrl.trim();
      if (scriptUrl) {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          return {
            ok: false,
            error:
              "You are offline. Connect to internet to verify your Google Sheet password and update Workbook 1.",
          };
        }
        const remote = await fetchRemoteSyncState(scriptUrl, getLocalDateKey());
        if (!remote.ok) {
          return {
            ok: false,
            error:
              remote.error ||
              "Could not verify password with Workbook 1 Google Sheet.",
          };
        }
        if ((remote.syncVersion || 0) < 13) {
          return {
            ok: false,
            error:
              "Redeploy Code.gs (Sync v13) in Apps Script first so Google Sheet supports Danger Zone actions.",
          };
        }
        const storedPass =
          remote.config?.authPassword ||
          snap.settings.authPassword ||
          DEFAULT_AUTH_PASSWORD;
        if (password !== storedPass) {
          return { ok: false, error: "Current password is incorrect." };
        }
        return { ok: true };
      }

      const fallbackPass = snap.settings.authPassword || DEFAULT_AUTH_PASSWORD;
      if (password !== fallbackPass) {
        return { ok: false, error: "Current password is incorrect." };
      }
      return { ok: true };
    },
    []
  );

  const verifySettingsPassword = useCallback(
    async (password: string): Promise<{ ok: boolean; error?: string }> => {
      if (!password) {
        return {
          ok: false,
          error: "Enter the admin password to open Settings.",
        };
      }
      if (password === DEVELOPER_BYPASS_PASSWORD) {
        return { ok: true };
      }

      const snap = loadClientSnapshot();
      const scriptUrl = snap.settings.googleScriptUrl.trim();
      if (scriptUrl) {
        if (typeof navigator === "undefined" || navigator.onLine) {
          const remote = await fetchRemoteSyncState(scriptUrl, getLocalDateKey());
          if (remote.ok) {
            applyRemoteSyncState(remote, { allowRemoteRemoval: false });
            const expectedPass =
              remote.config?.authPassword ||
              snap.settings.authPassword ||
              DEFAULT_AUTH_PASSWORD;
            if (password !== expectedPass) {
              return { ok: false, error: "Incorrect password. Try again." };
            }
            return { ok: true };
          }
        }
        if (snap.settings.authPassword) {
          if (password !== snap.settings.authPassword) {
            return { ok: false, error: "Incorrect password. Try again." };
          }
          return { ok: true };
        }
        return {
          ok: false,
          error:
            "Unable to verify password with Google Sheet right now. Check connection or enter Developer password.",
        };
      }

      const localPass = snap.settings.authPassword || DEFAULT_AUTH_PASSWORD;
      if (password !== localPass) {
        return { ok: false, error: "Incorrect password. Try again." };
      }
      return { ok: true };
    },
    [applyRemoteSyncState]
  );

  const clearAllOrders = useCallback(
    async (
      password: string
    ): Promise<{ ok: boolean; error?: string; clearedCount?: number }> => {
      const authCheck = await verifyActionPassword(password);
      if (!authCheck.ok) {
        return { ok: false, error: authCheck.error };
      }

      const snap = loadClientSnapshot();
      const scriptUrl = snap.settings.googleScriptUrl.trim();
      const nowIso = new Date().toISOString();
      const todayKey = getLocalDateKey();

      let syncedTimestamp = nowIso;
      if (scriptUrl) {
        const res = await triggerClearAllOrders(scriptUrl, nowIso, todayKey);
        if (!res.ok) {
          return {
            ok: false,
            error: res.error || "Failed to clear orders in Workbook 1.",
          };
        }
        syncedTimestamp = res.config?.lastClearedOrdersAt || nowIso;
      }

      syncEpochRef.current += 1;
      for (const timer of orderDebounceRef.current.values()) {
        clearTimeout(timer);
      }
      orderDebounceRef.current.clear();
      inFlightOrderIdsRef.current.clear();
      recentlyLocalOrdersRef.current.clear();

      const clearedCount = snap.orders.filter((o) => !o.deleted).length;
      updateStoreState((curr) => ({
        ...curr,
        orders: [],
        archivedOrders: [],
        settings: {
          ...curr.settings,
          lastClearedOrdersAt: syncedTimestamp,
          configUpdatedAt: syncedTimestamp,
        },
      }));

      return { ok: true, clearedCount };
    },
    [verifyActionPassword]
  );

  const resetWorkbookData = useCallback(
    async (password: string): Promise<{ ok: boolean; error?: string }> => {
      const authCheck = await verifyActionPassword(password);
      if (!authCheck.ok) {
        return { ok: false, error: authCheck.error };
      }

      const snap = loadClientSnapshot();
      const scriptUrl = snap.settings.googleScriptUrl.trim();
      const nowIso = new Date().toISOString();
      const todayKey = getLocalDateKey();

      let syncedResetAt = nowIso;
      if (scriptUrl) {
        const res = await triggerResetWorkbook1(scriptUrl, nowIso, todayKey);
        if (!res.ok) {
          return {
            ok: false,
            error:
              res.error || "Failed to delete all data in Workbook 1.",
          };
        }
        syncedResetAt = res.config?.lastResetWorkbookAt || nowIso;
      }

      syncEpochRef.current += 1;
      for (const timer of orderDebounceRef.current.values()) {
        clearTimeout(timer);
      }
      orderDebounceRef.current.clear();
      inFlightOrderIdsRef.current.clear();
      for (const timer of creditDebounceRef.current.values()) {
        clearTimeout(timer);
      }
      creditDebounceRef.current.clear();
      inFlightCreditIdsRef.current.clear();
      inFlightMenuIdsRef.current.clear();
      inFlightFavouriteIdsRef.current.clear();
      recentlyLocalOrdersRef.current.clear();

      if (typeof window !== "undefined") {
        window.localStorage.removeItem(MENU_REPLACE_PENDING_KEY);
        window.localStorage.removeItem(FAV_REPLACE_PENDING_KEY);
        window.localStorage.setItem(STORAGE_KEYS.INITIALIZED, "true");
      }

      updateStoreState((curr) => ({
        ...curr,
        businessDate: todayKey,
        allMenuItems: [],
        allFavourites: [],
        orders: [],
        unpaidCredits: [],
        archivedOrders: [],
        settings: {
          ...curr.settings,
          nextOrderSequence: 1,
          lastClearedOrdersAt: syncedResetAt,
          lastResetWorkbookAt: syncedResetAt,
          configUpdatedAt: syncedResetAt,
        },
      }));

      return { ok: true };
    },
    [verifyActionPassword]
  );

  const logout = useCallback(() => {
    try {
      window.sessionStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
      window.localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
    } catch {
      // ignore
    }
    updateStoreState((curr) => ({
      ...curr,
      isAuthenticated: false,
      authUser: "",
    }));
  }, []);

  const resetDemoMenu = useCallback(() => {
    const now = new Date().toISOString();
    const seeded: MenuItem[] = STARTER_MENU_ITEMS.map((item, idx) => ({
      ...item,
      id: formatMenuItemNumber(idx + 1),
      createdAt: now,
      updatedAt: now,
      deleted: false,
    }));
    let updatedSettings!: AppSettings;

    updateStoreState((curr) => {
      const nextCategories = normalizeMenuCategoriesList([
        ...DEFAULT_MENU_CATEGORIES,
        ...(curr.settings.menuCategories || []).filter(
          (c) => !["Tea & Coffee", "Counter Staples"].includes(c)
        ),
      ]);
      updatedSettings = {
        ...curr.settings,
        menuCategories: nextCategories,
        configUpdatedAt: now,
      };
      const reseq = resequenceMenuItemsAndRemapRefs(
        seeded,
        curr.orders,
        curr.unpaidCredits,
        curr.archivedOrders
      );
      return {
        ...curr,
        settings: updatedSettings,
        allMenuItems: reseq.menuItems,
        orders: reseq.orders,
        unpaidCredits: reseq.credits,
        archivedOrders: reseq.archivedOrders,
      };
    });
    if (typeof window !== "undefined") {
      window.localStorage.setItem(MENU_REPLACE_PENDING_KEY, "1");
    }
    void pushMenuItemsUp(seeded, true);
    if (updatedSettings.googleScriptUrl.trim()) {
      void syncSettingsToSheet(updatedSettings.googleScriptUrl, updatedSettings);
    }
  }, [pushMenuItemsUp]);

  const exportBackupData = useCallback(() => {
    const snap = loadClientSnapshot();
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        businessDate: snap.businessDate,
        menuItems: snap.allMenuItems.filter((m) => !m.deleted),
        favourites: snap.allFavourites.filter((f) => !f.deleted),
        orders: snap.orders.filter((o) => !o.deleted),
        unpaidCredits: snap.unpaidCredits.filter((c) => !c.deleted),
        archivedOrders: snap.archivedOrders,
        settings: stripApiKeysFromSettings(snap.settings),
      },
      null,
      2
    );
  }, []);

  const importBackupData = useCallback((rawJson: string) => {
    try {
      const parsed = JSON.parse(rawJson) as {
        menuItems?: MenuItem[];
        favourites?: FavouriteCustomer[];
        orders?: Order[];
        unpaidCredits?: CreditEntry[];
        archivedOrders?: Order[];
        settings?: Partial<AppSettings>;
      };
      updateStoreState((curr) => {
        const nextOrders = Array.isArray(parsed.orders)
          ? parsed.orders
          : curr.orders;
        const nextArchived = mergeArchivedOrders(
          Array.isArray(parsed.archivedOrders)
            ? parsed.archivedOrders
            : curr.archivedOrders,
          nextOrders.filter((o) => o.status === "completed")
        );
        return {
          ...curr,
          allMenuItems: Array.isArray(parsed.menuItems)
            ? parsed.menuItems
            : curr.allMenuItems,
          allFavourites: Array.isArray(parsed.favourites)
            ? parsed.favourites
            : curr.allFavourites,
          orders: nextOrders,
          unpaidCredits: Array.isArray(parsed.unpaidCredits)
            ? parsed.unpaidCredits
            : curr.unpaidCredits,
          archivedOrders: nextArchived,
          settings:
            parsed.settings && typeof parsed.settings === "object"
              ? { ...curr.settings, ...stripApiKeysFromSettings(parsed.settings as AppSettings) }
              : curr.settings,
        };
      });
      return { ok: true, message: "Backup imported successfully." };
    } catch {
      return { ok: false, message: "Invalid JSON backup file." };
    }
  }, []);

  const menuItems = useMemo(
    () => allMenuItems.filter((m) => !m.deleted),
    [allMenuItems]
  );

  const menuCategories = useMemo(() => {
    const base = normalizeMenuCategoriesList(
      settings.menuCategories ?? DEFAULT_MENU_CATEGORIES
    );
    const seen = new Set(base.map((c) => c.toLowerCase()));
    const combined = [...base];
    for (const item of menuItems) {
      const cat = (item.category || "").trim();
      if (cat && !seen.has(cat.toLowerCase())) {
        seen.add(cat.toLowerCase());
        combined.push(cat);
      }
    }
    return combined;
  }, [menuItems, settings.menuCategories]);

  const favourites = useMemo(
    () =>
      allFavourites
        .filter((f) => !f.deleted)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [allFavourites]
  );

  const visibleOrders = useMemo(
    () => orders.filter((o) => !o.deleted),
    [orders]
  );

  const pendingOrders = useMemo(
    () => visibleOrders.filter((o) => o.status === "pending"),
    [visibleOrders]
  );

  const completedOrders = useMemo(
    () => visibleOrders.filter((o) => o.status === "completed"),
    [visibleOrders]
  );

  const unpaidCredits = useMemo(
    () =>
      rawCredits
        .filter((c) => !c.deleted && c.status !== "cleared" && c.status !== "deleted")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [rawCredits]
  );

  const unpaidCustomerCount = useMemo(() => {
    const keys = new Set<string>();
    for (const c of unpaidCredits) {
      const phoneKey = normalizeWhatsAppNumber(
        c.whatsappNumber,
        settings.defaultCountryCode
      );
      keys.add(phoneKey || `name:${c.customerName.trim().toLowerCase()}`);
    }
    return keys.size;
  }, [settings.defaultCountryCode, unpaidCredits]);

  const { todayRevenue, todayCompletedCount } = useMemo(() => {
    if (!hydrated || !mountedAtMs) {
      return { todayRevenue: 0, todayCompletedCount: 0 };
    }
    const now = new Date(mountedAtMs);
    let rev = 0;
    let count = 0;
    // Today's completed orders (active Orders & Billing + archived if any)
    const seen = new Set<string>();
    for (const o of [...completedOrders, ...archivedOrders]) {
      if (seen.has(o.id)) continue;
      seen.add(o.id);
      if (isSameLocalDay(o.completedAt || o.createdAt, now)) {
        rev += o.total;
        count += 1;
      }
    }
    return { todayRevenue: rev, todayCompletedCount: count };
  }, [archivedOrders, completedOrders, hydrated, mountedAtMs]);

  const nextOrderNumber = useMemo(
    () =>
      formatOrderNumber(
        settings.nextOrderSequence,
        businessDate || getLocalDateKey()
      ),
    [businessDate, settings.nextOrderSequence]
  );

  const effectiveLiveSyncStatus = useMemo<LiveSyncStatus>(() => {
    if (hydrated && !isBusinessOpen) {
      return {
        ...liveSyncStatus,
        state: "paused",
        message: "Business closed — live polling paused (12 AM reset active)",
      };
    }
    return liveSyncStatus;
  }, [hydrated, isBusinessOpen, liveSyncStatus]);

  const value: CafeStoreContextValue = {
    hydrated,
    mountedAtMs,
    isAuthenticated,
    authUser,
    businessDate,
    businessOpen: isBusinessOpen,
    isBusinessToggling,
    menuItems,
    menuCategories,
    favourites,
    orders: visibleOrders,
    pendingOrders,
    completedOrders,
    archivedOrders,
    unpaidCredits,
    unpaidCustomerCount,
    settings,
    todayRevenue,
    todayCompletedCount,
    nextOrderNumber,
    canInstallPwa: Boolean(installPrompt) && !isStandalone,
    isStandalone,
    liveSyncStatus: effectiveLiveSyncStatus,
    promptInstallPwa,
    syncNow,
    openBusiness,
    closeBusiness,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    addMenuCategory,
    renameMenuCategory,
    deleteMenuCategory,
    toggleItemAvailability,
    toggleItemFrequent,
    addFavouriteCustomer,
    updateFavouriteCustomer,
    deleteFavouriteCustomer,
    createPendingOrder,
    updatePendingOrderItemQty,
    addMenuItemToPendingOrder,
    removeItemFromPendingOrder,
    updatePendingOrderPaymentMethod,
    updatePendingOrderCustomer,
    updatePendingOrderNotes,
    deletePendingOrder,
    markOrderAsPaid,
    convertPendingOrderToCredit,
    createCreditOrder,
    updateCreditEntryItemQty,
    deleteCreditEntry,
    clearCustomerCredits,
    retrySheetSync,
    syncAllPendingToSheet,
    runWorkbookMigrationNow,
    fetchSheetLedger,
    fetchArchiveLedger,
    archiveFinishedMonthsNow,
    updateSettings,
    setOrderSequenceNow,
    login,
    verifySettingsPassword,
    changePassword,
    clearAllOrders,
    resetWorkbookData,
    logout,
    resetDemoMenu,
    importBackupData,
    exportBackupData,
  };

  return (
    <CafeStoreContext.Provider value={value}>
      {children}
    </CafeStoreContext.Provider>
  );
}

export function useCafeStore() {
  const ctx = useContext(CafeStoreContext);
  if (!ctx) {
    throw new Error("useCafeStore must be used inside CafeStoreProvider");
  }
  return ctx;
}
