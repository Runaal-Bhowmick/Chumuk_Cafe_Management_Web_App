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
import {
  calculateOrderTotals,
  formatOrderNumber,
  getLocalDateKey,
  isSameLocalDay,
  msUntilNextMidnight,
  normalizeWhatsAppNumber,
} from "./format";
import {
  fetchArchiveOrdersFromWorkbook2,
  fetchOrdersFromSheet,
  fetchRemoteSyncState,
  pushAllStateToSheet,
  syncCreditUpsertToSheet,
  syncFavouritesToSheet,
  syncMenuItemsToSheet,
  syncOrderUpsertToSheet,
  syncSettingsToSheet,
  triggerArchiveFinishedMonths,
  triggerRemoteMidnightReset,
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
  spooApiKey: "spoo_lm3jOuc7qusI0CPA5_tz3m5Ed1Fu3pTj-hBR1kEX_y0",
  menuCategories: DEFAULT_MENU_CATEGORIES,
  authUsername: DEFAULT_AUTH_USERNAME,
  authPassword: DEFAULT_AUTH_PASSWORD,
};

const STARTER_MENU_ITEMS: Omit<MenuItem, "createdAt" | "updatedAt">[] = [
  // Hot Fries & Chips
  {
    id: "seed-strips-crispy-hot",
    name: "Crispy Hot Chicken Strips",
    description: "Golden crispy spiced chicken strips served hot with dip.",
    category: "Hot Fries & Chips",
    price: 129,
    available: true,
    isFrequent: false,
  },
  {
    id: "seed-strips-peri-peri",
    name: "Peri-Peri Chicken Strips",
    description: "Crispy chicken strips tossed in zesty peri-peri masala.",
    category: "Hot Fries & Chips",
    price: 139,
    available: true,
    isFrequent: false,
  },
  {
    id: "seed-popcorn-chicken",
    name: "Chicken Popcorn",
    description: "Bite-sized crunchy golden chicken popcorn.",
    category: "Hot Fries & Chips",
    price: 119,
    available: true,
    isFrequent: false,
  },
  {
    id: "seed-popcorn-peri-peri",
    name: "Peri-Peri Chicken Popcorn",
    description: "Crunchy chicken popcorn coated in fiery peri-peri spice.",
    category: "Hot Fries & Chips",
    price: 129,
    available: true,
    isFrequent: false,
  },
  {
    id: "seed-popcorn-korean",
    name: "Korean Style Chicken Popcorn",
    description: "Crispy chicken popcorn glazed in sweet-spicy Korean sauce.",
    category: "Hot Fries & Chips",
    price: 149,
    available: true,
    isFrequent: false,
  },
  {
    id: "seed-fries-salted",
    name: "French Fries (Salted)",
    description: "Classic crisp golden potato fries lightly salted.",
    category: "Hot Fries & Chips",
    price: 69,
    available: true,
    isFrequent: true,
  },
  {
    id: "seed-fries-peri-peri",
    name: "French Fries (Peri-Peri)",
    description: "Golden crisp potato fries dusted with tangy peri-peri spice.",
    category: "Hot Fries & Chips",
    price: 79,
    available: true,
    isFrequent: false,
  },
  // Noodles
  {
    id: "seed-noodles-veg-hakka",
    name: "Veg Hakka",
    description: "Wok-tossed Hakka noodles with crisp bell peppers and cabbage.",
    category: "Noodles",
    price: 89,
    available: true,
    isFrequent: false,
  },
  {
    id: "seed-noodles-chicken-hakka",
    name: "Chicken Hakka",
    description: "Wok-tossed Hakka noodles with tender shredded chicken.",
    category: "Noodles",
    price: 129,
    available: true,
    isFrequent: false,
  },
  {
    id: "seed-noodles-egg-hakka",
    name: "Egg Hakka",
    description: "Street-style wok-tossed Hakka noodles with scrambled egg.",
    category: "Noodles",
    price: 99,
    available: true,
    isFrequent: false,
  },
  // Signature Tea
  {
    id: "seed-tea-cutting",
    name: "Cutting Chai",
    description: "Strong aromatic cafe cutting chai brewed fresh.",
    category: "Signature Tea",
    price: 20,
    available: true,
    isFrequent: true,
  },
  {
    id: "seed-tea-masala",
    name: "Masala Chai",
    description: "Spiced ginger, clove and cinnamon masala tea.",
    category: "Signature Tea",
    price: 30,
    available: true,
    isFrequent: true,
  },
  {
    id: "seed-tea-elaichi",
    name: "Elaichi Chai",
    description: "Fragrant green cardamom brewed signature tea.",
    category: "Signature Tea",
    price: 30,
    available: true,
    isFrequent: false,
  },
  // Wraps
  {
    id: "seed-wrap-chicken-tikka",
    name: "Chicken Tikka Masala Wrap",
    description: "Grilled wrap stuffed with smoky chicken tikka masala and veggies.",
    category: "Wraps",
    price: 129,
    available: true,
    isFrequent: false,
  },
  {
    id: "seed-wrap-mexican-veg",
    name: "Mexican Fiesta Wrap Veg",
    description: "Loaded veg wrap with sweet corn, beans and zesty salsa.",
    category: "Wraps",
    price: 99,
    available: true,
    isFrequent: false,
  },
  {
    id: "seed-wrap-cheesy-veg",
    name: "Cheesy Veg Crunch Wrap",
    description: "Crispy grilled veg wrap oozing with melted cheese.",
    category: "Wraps",
    price: 109,
    available: true,
    isFrequent: false,
  },
  // Momo
  {
    id: "seed-momo-veg",
    name: "Veg Momo 6pc",
    description: "6 pieces of freshly steamed vegetable momos with red chutney.",
    category: "Momo",
    price: 49,
    available: true,
    isFrequent: true,
  },
  {
    id: "seed-momo-chicken",
    name: "Chicken Momo 6pc",
    description: "6 pieces of juicy steamed chicken momos with red chutney.",
    category: "Momo",
    price: 69,
    available: true,
    isFrequent: true,
  },
  {
    id: "seed-momo-fried",
    name: "Fried Momo",
    description: "Golden crispy pan-fried momos served with spicy dip.",
    category: "Momo",
    price: 89,
    available: true,
    isFrequent: false,
  },
  {
    id: "seed-momo-honey-chilli",
    name: "Honey Chilli Momo",
    description: "Crispy momos tossed in glossy honey chilli garlic glaze.",
    category: "Momo",
    price: 99,
    available: true,
    isFrequent: false,
  },
  // Burger
  {
    id: "seed-burger-veg",
    name: "Veg Burger",
    description: "Toasted sesame bun burger with crispy herb veg patty and cheese.",
    category: "Burger",
    price: 49,
    available: true,
    isFrequent: true,
  },
  {
    id: "seed-burger-chicken",
    name: "Chicken Burger",
    description: "Crispy golden chicken patty burger with cheddar and lettuce.",
    category: "Burger",
    price: 69,
    available: true,
    isFrequent: false,
  },
  {
    id: "seed-burger-mac-cheese",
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
  const loadedSettings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...readJsonStorage<Partial<AppSettings>>(STORAGE_KEYS.SETTINGS, {}),
  };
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
  const normalizedOrders: Order[] = loadedOrdersRaw.map((o) => {
    const cleanDate =
      normalizeDateKey(o.businessDate) ||
      (o.createdAt ? getLocalDateKey(new Date(o.createdAt)) : todayKey);
    return {
      ...o,
      businessDate: cleanDate || todayKey,
      updatedAt:
        o.updatedAt || o.completedAt || o.createdAt || new Date().toISOString(),
    };
  });

  // Normalize missing, serial, or UTC-shifted businessDate / updatedAt on stored credits
  const normalizedCredits: CreditEntry[] = loadedCreditsRaw.map((c) => {
    const cleanDate =
      normalizeDateKey(c.businessDate) ||
      (c.createdAt ? getLocalDateKey(new Date(c.createdAt)) : todayKey);
    return {
      ...c,
      businessDate: cleanDate || todayKey,
      updatedAt: c.updatedAt || c.createdAt || new Date().toISOString(),
    };
  });

  // Keep archivedOrders updated with all completed orders seen locally
  loadedArchived = mergeArchivedOrders(
    loadedArchived,
    normalizedOrders.filter((o) => o.status === "completed")
  );

  let snap: PersistedSnapshot = {
    hydrated: true,
    mountedAtMs: Date.now(),
    businessDate: storedBusinessDate,
    allMenuItems: loadedMenu,
    allFavourites: loadedFavourites,
    orders: normalizedOrders,
    unpaidCredits: normalizedCredits,
    archivedOrders: loadedArchived,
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

  const maxExistingSeq = [
    ...snap.orders,
    ...snap.unpaidCredits,
    ...snap.archivedOrders,
  ].reduce(
    (max, o) => Math.max(max, o.orderSequence || Number(o.orderNumber) || 0),
    0
  );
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
    JSON.stringify(next.settings)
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
  login: (
    username: string,
    password: string,
    rememberDevice?: boolean
  ) => { ok: boolean; error?: string };
  logout: () => void;
  resetDemoMenu: () => void;
  importBackupData: (rawJson: string) => { ok: boolean; message: string };
  exportBackupData: () => string;
}

const CafeStoreContext = createContext<CafeStoreContextValue | null>(null);

function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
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
  const parsed = new Date(s);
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
  const cleanDate =
    normalizeDateKey(order.businessDate) ||
    (order.createdAt ? normalizeDateKey(order.createdAt) : "");
  const rawNum = String(order.orderNumber || "").trim();
  const cleanNum = /^\d{6,}$/.test(rawNum)
    ? rawNum
    : formatOrderNumber(order.orderSequence || Number(rawNum) || 1);
  const isDeleted =
    Boolean(order.deleted) || String(order.status) === "deleted";
  return {
    ...order,
    businessDate: cleanDate || order.businessDate,
    orderNumber: cleanNum,
    status: String(order.status) === "deleted" ? "pending" : order.status,
    deleted: isDeleted,
    sheetSyncStatus: "synced",
  };
}

function normalizeRemoteCredit(credit: CreditEntry): CreditEntry {
  const cleanDate =
    normalizeDateKey(credit.businessDate) ||
    (credit.createdAt ? normalizeDateKey(credit.createdAt) : "");
  const rawNum = String(credit.orderNumber || "").trim();
  const cleanNum = /^\d{6,}$/.test(rawNum)
    ? rawNum
    : formatOrderNumber(credit.orderSequence || Number(rawNum) || 1);
  const rawStatus = String(credit.status || "unpaid");
  const isDeleted =
    Boolean(credit.deleted) || rawStatus === "deleted" || rawStatus === "cleared";
  return {
    ...credit,
    businessDate: cleanDate || credit.businessDate,
    orderNumber: cleanNum,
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

  // Track debounced order updates and active uploads so polls never clobber in-flight edits
  const orderDebounceRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const inFlightOrderIdsRef = useRef<Set<string>>(new Set());
  const creditDebounceRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const inFlightCreditIdsRef = useRef<Set<string>>(new Set());
  const inFlightMenuIdsRef = useRef<Set<string>>(new Set());
  const inFlightFavouriteIdsRef = useRef<Set<string>>(new Set());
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
          if (isStalePastDay) {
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
              if (res.deleted && o.deleted) {
                return {
                  ...(canonical && o.updatedAt <= canonical.updatedAt ? canonical : o),
                  deleted: true,
                  sheetSyncStatus: "synced" as const,
                  sheetSyncError: undefined,
                };
              }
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
        const timer = setTimeout(execute, 450);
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
          const nextCredits = curr.unpaidCredits.map((c) => {
            if (c.id !== credit.id) return c;
            if (res.deleted || c.deleted) {
              return {
                ...(canonical && c.updatedAt <= canonical.updatedAt ? canonical : c),
                deleted: true,
                status: c.status === "cleared" ? ("cleared" as const) : ("deleted" as const),
                sheetSyncStatus: "synced" as const,
                sheetSyncError: undefined,
              };
            }
            return canonical && c.updatedAt <= canonical.updatedAt && !canonical.deleted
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

  const pushMenuItemsUp = useCallback(async (items: MenuItem[]) => {
    const scriptUrl = loadClientSnapshot().settings.googleScriptUrl.trim();
    if (!scriptUrl || items.length === 0) return;

    items.forEach((it) => inFlightMenuIdsRef.current.add(it.id));
    try {
      await syncMenuItemsToSheet(scriptUrl, items);
    } finally {
      items.forEach((it) => inFlightMenuIdsRef.current.delete(it.id));
    }
  }, []);

  const pushFavouritesUp = useCallback(async (items: FavouriteCustomer[]) => {
    const scriptUrl = loadClientSnapshot().settings.googleScriptUrl.trim();
    if (!scriptUrl || items.length === 0) return;

    items.forEach((it) => inFlightFavouriteIdsRef.current.add(it.id));
    try {
      await syncFavouritesToSheet(scriptUrl, items);
    } finally {
      items.forEach((it) => inFlightFavouriteIdsRef.current.delete(it.id));
    }
  }, []);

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

        // Merge liveOrders (today's active queue)
        const orderMap = new Map<string, Order>();
        const pendingUploadSet = new Set(orderDebounceRef.current.keys());
        for (const id of inFlightOrderIdsRef.current) {
          pendingUploadSet.add(id);
        }

        for (const rawRemoteOrder of remote.liveOrders || []) {
          const remoteOrder = normalizeRemoteOrder(rawRemoteOrder);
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
            // explicit multi-device deletions carry a deleted tombstone in liveOrders.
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
            orderMap.set(localOrder.id, localOrder);
          }
        }

        const mergedOrders = Array.from(orderMap.values()).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );

        // Merge menuItems
        let mergedMenu = working.allMenuItems;
        if (Array.isArray(remote.menuItems) && remote.menuItems.length > 0) {
          const menuMap = new Map<string, MenuItem>();
          for (const rm of remote.menuItems) {
            menuMap.set(rm.id, rm);
          }
          for (const lm of working.allMenuItems) {
            const rm = menuMap.get(lm.id);
            if (!rm) {
              if (
                inFlightMenuIdsRef.current.has(lm.id) ||
                !lm.id.startsWith("seed-")
              ) {
                menuMap.set(lm.id, lm);
              }
            } else if (
              inFlightMenuIdsRef.current.has(lm.id) ||
              lm.updatedAt > rm.updatedAt
            ) {
              menuMap.set(lm.id, lm);
            }
          }
          mergedMenu = Array.from(menuMap.values()).sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt)
          );
        }

        // Merge favouriteCustomers
        let mergedFavourites = working.allFavourites;
        if (
          Array.isArray(remote.favouriteCustomers) &&
          remote.favouriteCustomers.length > 0
        ) {
          const favMap = new Map<string, FavouriteCustomer>();
          for (const rf of remote.favouriteCustomers) {
            favMap.set(rf.id, rf);
          }
          for (const lf of working.allFavourites) {
            const rf = favMap.get(lf.id);
            if (!rf) {
              favMap.set(lf.id, lf);
            } else if (
              inFlightFavouriteIdsRef.current.has(lf.id) ||
              lf.updatedAt > rf.updatedAt
            ) {
              favMap.set(lf.id, lf);
            }
          }
          mergedFavourites = Array.from(favMap.values()).sort((a, b) =>
            a.name.localeCompare(b.name)
          );
        }

        // Merge shared config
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
              spooApiKey:
                remote.config.spooApiKey !== undefined
                  ? remote.config.spooApiKey
                  : nextSettings.spooApiKey,
              menuCategories: Array.isArray(remote.config.menuCategories)
                ? normalizeMenuCategoriesList(remote.config.menuCategories)
                : nextSettings.menuCategories,
              configUpdatedAt: remoteTs || nextSettings.configUpdatedAt,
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

        for (const rawRemoteCredit of remote.unpaidCredits || []) {
          const rc = normalizeRemoteCredit(rawRemoteCredit);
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
            creditMap.set(lc.id, lc);
          }
        }

        const mergedCredits = Array.from(creditMap.values()).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );

        const highestLocalSeq = [
          ...mergedOrders,
          ...mergedCredits,
          ...working.archivedOrders,
        ].reduce(
          (max, o) => Math.max(max, o.orderSequence || 0),
          0
        );
        nextSettings.nextOrderSequence = Math.max(
          nextSettings.nextOrderSequence,
          remote.nextOrderSequence || 1,
          highestLocalSeq + 1
        );

        const completedToday = mergedOrders.filter(
          (o) => !o.deleted && o.status === "completed"
        );

        return {
          ...working,
          businessDate: effectiveDate,
          allMenuItems: mergedMenu,
          allFavourites: mergedFavourites,
          orders: mergedOrders,
          unpaidCredits: mergedCredits,
          archivedOrders: mergeArchivedOrders(
            working.archivedOrders,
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

      // First push any locally-modified unsynced items/orders/credits
      if (didInitialPushRef.current !== scriptUrl) {
        const pushStartEpoch = syncEpochRef.current;
        const pushRes = await pushAllStateToSheet(scriptUrl, {
          businessDate: todayKey,
          menuItems: snap.allMenuItems,
          favouriteCustomers: snap.allFavourites,
          orders: snap.orders,
          credits: snap.unpaidCredits,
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
            !inFlightOrderIdsRef.current.has(o.id)
        );
        for (const o of unsynced) {
          await pushOrderUp(o);
        }
        const unsyncedCredits = snap.unpaidCredits.filter(
          (c) =>
            c.sheetSyncStatus !== "synced" &&
            !creditDebounceRef.current.has(c.id) &&
            !inFlightCreditIdsRef.current.has(c.id)
        );
        for (const c of unsyncedCredits) {
          await pushCreditUp(c);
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
  }, [applyRemoteSyncState, pushCreditUp, pushOrderUp]);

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
  const isBusinessOpen = settings.businessOpen !== false;
  useEffect(() => {
    if (!hydrated || !settings.googleScriptUrl.trim() || !isBusinessOpen) {
      return;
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
  }, [hydrated, isBusinessOpen, settings.googleScriptUrl, syncNow]);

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
      const now = new Date().toISOString();
      const cleanCategory = (input.category || "").trim();
      const newItem: MenuItem = {
        id: createId("item"),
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
      let updatedCatSettings: AppSettings | null = null;
      updateStoreState((curr) => {
        const res = appendMenuCategoryIfMissing(curr.settings, cleanCategory, now);
        if (res.changed) updatedCatSettings = res.settings;
        return {
          ...curr,
          settings: res.settings,
          allMenuItems: [newItem, ...curr.allMenuItems],
        };
      });
      void pushMenuItemsUp([newItem]);
      if (updatedCatSettings) {
        const s = updatedCatSettings as AppSettings;
        if (s.googleScriptUrl.trim()) {
          void syncSettingsToSheet(s.googleScriptUrl, s);
        }
      }
      return newItem;
    },
    [pushMenuItemsUp]
  );

  const updateMenuItem = useCallback(
    (id: string, patch: Partial<Omit<MenuItem, "id" | "createdAt">>) => {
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
      if (updatedItem) void pushMenuItemsUp([updatedItem]);
      if (updatedCatSettings) {
        const s = updatedCatSettings as AppSettings;
        if (s.googleScriptUrl.trim()) {
          void syncSettingsToSheet(s.googleScriptUrl, s);
        }
      }
    },
    [pushMenuItemsUp]
  );

  const deleteMenuItem = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      let tombstone: MenuItem | undefined;
      updateStoreState((curr) => ({
        ...curr,
        allMenuItems: curr.allMenuItems.map((item) => {
          if (item.id !== id) return item;
          tombstone = { ...item, deleted: true, updatedAt: now };
          return tombstone;
        }),
      }));
      if (tombstone) void pushMenuItemsUp([tombstone]);
    },
    [pushMenuItemsUp]
  );

  const addMenuCategory = useCallback(
    (rawName: string): { ok: boolean; category?: string; error?: string } => {
      const clean = rawName.trim();
      if (!clean) {
        return { ok: false, error: "Please enter a category name." };
      }
      const snap = loadClientSnapshot();
      const currentCats = normalizeMenuCategoriesList(
        snap.settings.menuCategories ?? DEFAULT_MENU_CATEGORIES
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
      if (updatedSettings.googleScriptUrl.trim()) {
        void syncSettingsToSheet(
          updatedSettings.googleScriptUrl,
          updatedSettings
        );
      }
      return { ok: true, category: clean };
    },
    []
  );

  const renameMenuCategory = useCallback(
    (oldName: string, rawNewName: string): { ok: boolean; error?: string } => {
      const oldClean = oldName.trim();
      const newClean = rawNewName.trim();
      if (!oldClean || !newClean) {
        return { ok: false, error: "Category name cannot be empty." };
      }
      if (oldClean === newClean) return { ok: true };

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
      if (touchedItems.length > 0) void pushMenuItemsUp(touchedItems);
      if (updatedSettings.googleScriptUrl.trim()) {
        void syncSettingsToSheet(
          updatedSettings.googleScriptUrl,
          updatedSettings
        );
      }
      return { ok: true };
    },
    [pushMenuItemsUp]
  );

  const deleteMenuCategory = useCallback(
    (rawName: string) => {
      const clean = rawName.trim();
      if (!clean) return;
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
      if (touchedItems.length > 0) void pushMenuItemsUp(touchedItems);
      if (updatedSettings.googleScriptUrl.trim()) {
        void syncSettingsToSheet(
          updatedSettings.googleScriptUrl,
          updatedSettings
        );
      }
    },
    [pushMenuItemsUp]
  );

  const toggleItemAvailability = useCallback(
    (id: string) => {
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
      if (updatedItem) void pushMenuItemsUp([updatedItem]);
    },
    [pushMenuItemsUp]
  );

  const toggleItemFrequent = useCallback(
    (id: string) => {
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
      if (updatedItem) void pushMenuItemsUp([updatedItem]);
    },
    [pushMenuItemsUp]
  );

  const addFavouriteCustomer = useCallback(
    (input: { name: string; whatsappNumber: string }): FavouriteCustomer => {
      const now = new Date().toISOString();
      const newFav: FavouriteCustomer = {
        id: createId("fav"),
        name: input.name.trim(),
        whatsappNumber: input.whatsappNumber.trim(),
        createdAt: now,
        updatedAt: now,
        deleted: false,
      };
      updateStoreState((curr) => ({
        ...curr,
        allFavourites: [...curr.allFavourites, newFav].sort((a, b) =>
          a.name.localeCompare(b.name)
        ),
      }));
      void pushFavouritesUp([newFav]);
      return newFav;
    },
    [pushFavouritesUp]
  );

  const updateFavouriteCustomer = useCallback(
    (
      id: string,
      patch: Partial<Omit<FavouriteCustomer, "id" | "createdAt">>
    ) => {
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
      if (updatedFav) void pushFavouritesUp([updatedFav]);
    },
    [pushFavouritesUp]
  );

  const deleteFavouriteCustomer = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      let tombstone: FavouriteCustomer | undefined;
      updateStoreState((curr) => ({
        ...curr,
        allFavourites: curr.allFavourites.map((fav) => {
          if (fav.id !== id) return fav;
          tombstone = { ...fav, deleted: true, updatedAt: now };
          return tombstone;
        }),
      }));
      if (tombstone) void pushFavouritesUp([tombstone]);
    },
    [pushFavouritesUp]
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
        const seq = Math.max(1, rolled.settings.nextOrderSequence);
        const totals = calculateOrderTotals(input.items, rolled.settings.gstRate);
        const cleanNotes = input.notes?.trim();
        created = {
          id: createId("ord"),
          businessDate: todayKey,
          orderSequence: seq,
          orderNumber: formatOrderNumber(seq),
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
      scheduleOrderSync(created.id, true);
      return created;
    },
    [markLocalOrderTouched, scheduleOrderSync]
  );

  const mutatePendingOrderItems = useCallback(
    (orderId: string, transform: (items: OrderItem[]) => OrderItem[]) => {
      if (loadClientSnapshot().settings.businessOpen === false) return;
      markLocalOrderTouched(orderId);
      const nowIso = new Date().toISOString();
      updateStoreState((curr) => ({
        ...curr,
        orders: curr.orders.map((order) => {
          if (order.id !== orderId || order.status !== "pending") return order;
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
      scheduleOrderSync(orderId, false);
    },
    [markLocalOrderTouched, scheduleOrderSync]
  );

  const updatePendingOrderItemQty = useCallback(
    (orderId: string, menuItemId: string, delta: number) => {
      mutatePendingOrderItems(orderId, (items) =>
        items
          .map((item) =>
            item.menuItemId === menuItemId
              ? { ...item, quantity: item.quantity + delta }
              : item
          )
          .filter((item) => item.quantity > 0)
      );
    },
    [mutatePendingOrderItems]
  );

  const addMenuItemToPendingOrder = useCallback(
    (orderId: string, menuItem: MenuItem) => {
      if (!menuItem.available) return;
      mutatePendingOrderItems(orderId, (items) => {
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
      });
    },
    [mutatePendingOrderItems]
  );

  const removeItemFromPendingOrder = useCallback(
    (orderId: string, menuItemId: string) => {
      mutatePendingOrderItems(orderId, (items) =>
        items.filter((i) => i.menuItemId !== menuItemId)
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
      mutatePendingOrderFields(orderId, { paymentMethod });
    },
    [mutatePendingOrderFields]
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
      if (loadClientSnapshot().settings.businessOpen === false) return;
      markLocalOrderTouched(orderId);
      const pendingTimer = orderDebounceRef.current.get(orderId);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        orderDebounceRef.current.delete(orderId);
      }

      const nowIso = new Date().toISOString();
      let tombstone: Order | undefined;
      let hasSheetUrl = false;

      updateStoreState((curr) => {
        const target = curr.orders.find((o) => o.id === orderId);
        if (!target || target.status !== "pending") return curr;
        hasSheetUrl = Boolean(curr.settings.googleScriptUrl.trim());
        if (!hasSheetUrl) {
          return {
            ...curr,
            orders: curr.orders.filter((o) => o.id !== orderId),
          };
        }
        tombstone = {
          ...target,
          deleted: true,
          updatedAt: nowIso,
          sheetSyncStatus: "pending",
        };
        return {
          ...curr,
          orders: curr.orders.map((o) => (o.id === orderId ? tombstone! : o)),
        };
      });

      if (hasSheetUrl && tombstone) {
        void pushOrderUp(tombstone);
      }
    },
    [markLocalOrderTouched, pushOrderUp]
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

      const target = snap.orders.find((o) => o.id === orderId);
      if (!target) return undefined;

      const completedAt = new Date().toISOString();
      const totals = calculateOrderTotals(target.items, snap.settings.gstRate);
      const hasSheetUrl = Boolean(snap.settings.googleScriptUrl.trim());
      const completedOrder: Order = {
        ...target,
        ...totals,
        status: "completed",
        completedAt,
        updatedAt: completedAt,
        sheetSyncStatus: hasSheetUrl ? "pending" : "idle",
        sheetSyncError: undefined,
      };

      updateStoreState((curr) => ({
        ...curr,
        orders: curr.orders.map((o) => (o.id === orderId ? completedOrder : o)),
        archivedOrders: mergeArchivedOrders(curr.archivedOrders, [
          completedOrder,
        ]),
      }));

      if (hasSheetUrl) {
        await pushOrderUp(completedOrder);
        return (
          loadClientSnapshot().orders.find((o) => o.id === orderId) ||
          completedOrder
        );
      }

      return completedOrder;
    },
    [markLocalOrderTouched, pushOrderUp]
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
        const seq = Math.max(1, rolled.settings.nextOrderSequence);
        const totals = calculateOrderTotals(input.items, rolled.settings.gstRate);
        const cleanNotes = input.notes?.trim();
        created = {
          id: createId("crd"),
          businessDate: todayKey,
          orderSequence: seq,
          orderNumber: formatOrderNumber(seq),
          customerName: input.customerName.trim(),
          whatsappNumber: input.whatsappNumber.trim(),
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
      scheduleCreditSync(created.id, true);
      return created;
    },
    [scheduleCreditSync]
  );

  const updateCreditEntryItemQty = useCallback(
    (creditId: string, menuItemId: string, delta: number) => {
      if (loadClientSnapshot().settings.businessOpen === false) return;
      syncEpochRef.current += 1;
      const nowIso = new Date().toISOString();
      let deletedNow = false;

      updateStoreState((curr) => ({
        ...curr,
        unpaidCredits: curr.unpaidCredits.map((entry) => {
          if (entry.id !== creditId || entry.deleted) return entry;
          const nextItems = entry.items
            .map((item) =>
              item.menuItemId === menuItemId
                ? { ...item, quantity: item.quantity + delta }
                : item
            )
            .filter((item) => item.quantity > 0);
          if (nextItems.length === 0) {
            deletedNow = true;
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

      scheduleCreditSync(creditId, deletedNow);
    },
    [scheduleCreditSync]
  );

  const deleteCreditEntry = useCallback(
    (creditId: string) => {
      if (loadClientSnapshot().settings.businessOpen === false) return;
      syncEpochRef.current += 1;
      const pendingTimer = creditDebounceRef.current.get(creditId);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        creditDebounceRef.current.delete(creditId);
      }

      const nowIso = new Date().toISOString();
      let tombstone: CreditEntry | undefined;
      let hasSheetUrl = false;

      updateStoreState((curr) => {
        const target = curr.unpaidCredits.find((c) => c.id === creditId);
        if (!target || target.deleted) return curr;
        hasSheetUrl = Boolean(curr.settings.googleScriptUrl.trim());
        if (!hasSheetUrl) {
          return {
            ...curr,
            unpaidCredits: curr.unpaidCredits.filter((c) => c.id !== creditId),
          };
        }
        tombstone = {
          ...target,
          deleted: true,
          status: "deleted",
          updatedAt: nowIso,
          sheetSyncStatus: "pending",
        };
        return {
          ...curr,
          unpaidCredits: curr.unpaidCredits.map((c) =>
            c.id === creditId ? tombstone! : c
          ),
        };
      });

      if (hasSheetUrl && tombstone) {
        void pushCreditUp(tombstone);
      }
    },
    [pushCreditUp]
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
      const snap = loadClientSnapshot();
      if (snap.settings.businessOpen === false) return;
      if (creditIds.length === 0) return;

      syncEpochRef.current += 1;
      const idSet = new Set(creditIds);
      for (const cid of idSet) {
        const timer = creditDebounceRef.current.get(cid);
        if (timer) {
          clearTimeout(timer);
          creditDebounceRef.current.delete(cid);
        }
      }

      const nowIso = new Date().toISOString();
      const todayKey = getLocalDateKey();
      const hasSheetUrl = Boolean(snap.settings.googleScriptUrl.trim());
      const targets = snap.unpaidCredits.filter(
        (c) => idSet.has(c.id) && !c.deleted
      );
      if (targets.length === 0) return;

      const tombstones: CreditEntry[] = [];
      let settlementOrder: Order | undefined;

      updateStoreState((curr) => {
        const clearedList = curr.unpaidCredits
          .map((c) => {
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
          })
          .filter((c) => (hasSheetUrl ? true : !idSet.has(c.id)));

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
          const seq = Math.max(1, curr.settings.nextOrderSequence);
          const subtotal = targets.reduce((s, t) => s + t.subtotal, 0);
          const gstAmount = targets.reduce((s, t) => s + t.gstAmount, 0);
          const total = targets.reduce((s, t) => s + t.total, 0);
          const refs = targets.map((t) => `#${t.orderNumber}`).join(", ");
          settlementOrder = {
            id: createId("ord"),
            businessDate: todayKey,
            orderSequence: seq,
            orderNumber: formatOrderNumber(seq),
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

      if (hasSheetUrl) {
        for (const t of tombstones) {
          await pushCreditUp(t);
        }
        if (settlementOrder) {
          await pushOrderUp(settlementOrder);
        }
      }
    },
    [pushCreditUp, pushOrderUp]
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
      const maxRemoteSeq = res.rows.reduce((max, r) => {
        const parsed = Number.parseInt(r.orderNumber, 10);
        return Number.isFinite(parsed) ? Math.max(max, parsed) : max;
      }, 0);
      updateStoreState((curr) =>
        maxRemoteSeq >= curr.settings.nextOrderSequence
          ? {
              ...curr,
              settings: {
                ...curr.settings,
                nextOrderSequence: maxRemoteSeq + 1,
              },
            }
          : curr
      );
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

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    const nowIso = new Date().toISOString();
    let updatedSettings!: AppSettings;
    updateStoreState((curr) => {
      updatedSettings = {
        ...curr.settings,
        ...patch,
        configUpdatedAt: nowIso,
      };
      return {
        ...curr,
        settings: updatedSettings,
      };
    });
    if (updatedSettings.googleScriptUrl.trim()) {
      void syncSettingsToSheet(
        updatedSettings.googleScriptUrl,
        updatedSettings
      );
    }
  }, []);

  const closeBusiness = useCallback(async (): Promise<boolean> => {
    setIsBusinessToggling(true);
    try {
      // Flush any debounced local order edits right before closing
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
  }, [pushCreditUp, pushOrderUp]);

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
    (username: string, password: string, rememberDevice = false) => {
      const snap = loadClientSnapshot();
      const expectedUser = (
        snap.settings.authUsername || DEFAULT_AUTH_USERNAME
      ).trim();
      const expectedPass =
        snap.settings.authPassword || DEFAULT_AUTH_PASSWORD;

      if (username.trim() !== expectedUser || password !== expectedPass) {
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
    []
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
    const starterIdSet = new Set(STARTER_MENU_ITEMS.map((s) => s.id));
    const seeded: MenuItem[] = STARTER_MENU_ITEMS.map((item) => ({
      ...item,
      createdAt: now,
      updatedAt: now,
      deleted: false,
    }));
    const legacyTombstones: MenuItem[] = [];
    let updatedSettings!: AppSettings;

    updateStoreState((curr) => {
      for (const existing of curr.allMenuItems) {
        if (
          !existing.deleted &&
          existing.id.startsWith("seed-") &&
          !starterIdSet.has(existing.id)
        ) {
          legacyTombstones.push({ ...existing, deleted: true, updatedAt: now });
        }
      }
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
      return {
        ...curr,
        settings: updatedSettings,
        allMenuItems: [...seeded, ...legacyTombstones],
      };
    });
    void pushMenuItemsUp([...seeded, ...legacyTombstones]);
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
        settings: snap.settings,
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
              ? { ...curr.settings, ...parsed.settings }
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
    () => formatOrderNumber(settings.nextOrderSequence),
    [settings.nextOrderSequence]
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
    createCreditOrder,
    updateCreditEntryItemQty,
    deleteCreditEntry,
    clearCustomerCredits,
    retrySheetSync,
    syncAllPendingToSheet,
    fetchSheetLedger,
    fetchArchiveLedger,
    archiveFinishedMonthsNow,
    updateSettings,
    login,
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
