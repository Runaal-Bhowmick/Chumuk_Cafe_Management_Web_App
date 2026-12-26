"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  calculateOrderTotals,
  formatOrderNumber,
  isSameLocalDay,
} from "./format";
import { fetchOrdersFromSheet, syncOrderToSheet } from "./sheets";
import type {
  AppSettings,
  MenuItem,
  Order,
  OrderItem,
  PaymentMethod,
  SheetLedgerRow,
} from "./types";

const STORAGE_KEYS = {
  INITIALIZED: "chumuk_initialized_v1",
  MENU: "chumuk_menu_v1",
  ORDERS: "chumuk_orders_v1",
  SETTINGS: "chumuk_settings_v1",
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  cafeName: "Chumuk Cafe",
  logoText: "CHUMUK",
  logoImageUrl: "/logo.jpg",
  currencySymbol: "₹",
  gstRate: 0,
  defaultCountryCode: "91",
  googleScriptUrl: "",
  nextOrderSequence: 1,
};

const STARTER_MENU_ITEMS: Omit<MenuItem, "createdAt" | "updatedAt">[] = [
  {
    id: "seed-tea",
    name: "Masala Chai",
    description: "Freshly brewed spiced ginger & cardamom tea.",
    price: 20,
    available: true,
    isFrequent: true,
  },
  {
    id: "seed-cig",
    name: "Classic Cigarette",
    description: "Single stick counter staple.",
    price: 20,
    available: true,
    isFrequent: true,
  },
  {
    id: "seed-fries",
    name: "Salted French Fries",
    description: "Crispy golden potato fries with peri-peri dip option.",
    price: 70,
    available: true,
    isFrequent: true,
  },
  {
    id: "seed-manchurian",
    name: "Veg Manchurian",
    description: "Crispy veg dumplings tossed in spicy garlic soy sauce.",
    price: 120,
    available: true,
    isFrequent: false,
  },
  {
    id: "seed-cold-coffee",
    name: "Chumuk Cold Coffee",
    description: "Thick blended iced coffee with cocoa dust.",
    price: 90,
    available: true,
    isFrequent: false,
  },
];

interface PersistedSnapshot {
  hydrated: boolean;
  mountedAtMs: number;
  menuItems: MenuItem[];
  orders: Order[];
  settings: AppSettings;
}

const SERVER_SNAPSHOT: PersistedSnapshot = {
  hydrated: false,
  mountedAtMs: 0,
  menuItems: [],
  orders: [],
  settings: DEFAULT_SETTINGS,
};

let clientSnapshot: PersistedSnapshot | null = null;
const listeners = new Set<() => void>();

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

function loadClientSnapshot(): PersistedSnapshot {
  if (clientSnapshot) return clientSnapshot;
  const initialized = window.localStorage.getItem(STORAGE_KEYS.INITIALIZED);
  let loadedMenu = readJsonStorage<MenuItem[]>(STORAGE_KEYS.MENU, []);
  const loadedOrders = readJsonStorage<Order[]>(STORAGE_KEYS.ORDERS, []);
  const loadedSettings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...readJsonStorage<Partial<AppSettings>>(STORAGE_KEYS.SETTINGS, {}),
  };

  if (!initialized && loadedMenu.length === 0) {
    const now = new Date().toISOString();
    loadedMenu = STARTER_MENU_ITEMS.map((item) => ({
      ...item,
      createdAt: now,
      updatedAt: now,
    }));
    window.localStorage.setItem(STORAGE_KEYS.MENU, JSON.stringify(loadedMenu));
    window.localStorage.setItem(STORAGE_KEYS.INITIALIZED, "true");
  } else if (!initialized) {
    window.localStorage.setItem(STORAGE_KEYS.INITIALIZED, "true");
  }

  const maxExistingSeq = loadedOrders.reduce(
    (max, o) => Math.max(max, o.orderSequence || Number(o.orderNumber) || 0),
    0
  );
  if (loadedSettings.nextOrderSequence <= maxExistingSeq) {
    loadedSettings.nextOrderSequence = maxExistingSeq + 1;
  }

  clientSnapshot = {
    hydrated: true,
    mountedAtMs: Date.now(),
    menuItems: loadedMenu,
    orders: loadedOrders,
    settings: loadedSettings,
  };
  return clientSnapshot;
}

function updateStoreState(
  updater: (curr: PersistedSnapshot) => PersistedSnapshot
) {
  const base = loadClientSnapshot();
  const next = { ...updater(base), mountedAtMs: Date.now() };
  clientSnapshot = next;
  window.localStorage.setItem(STORAGE_KEYS.MENU, JSON.stringify(next.menuItems));
  window.localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(next.orders));
  window.localStorage.setItem(
    STORAGE_KEYS.SETTINGS,
    JSON.stringify(next.settings)
  );
  listeners.forEach((listener) => listener());
}

function subscribeStore(listener: () => void) {
  listeners.add(listener);
  const handleStorage = () => {
    clientSnapshot = null;
    loadClientSnapshot();
    listeners.forEach((fn) => fn());
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface CafeStoreContextValue {
  hydrated: boolean;
  mountedAtMs: number;
  menuItems: MenuItem[];
  orders: Order[];
  pendingOrders: Order[];
  completedOrders: Order[];
  settings: AppSettings;
  todayRevenue: number;
  todayCompletedCount: number;
  nextOrderNumber: string;
  canInstallPwa: boolean;
  isStandalone: boolean;
  promptInstallPwa: () => Promise<boolean>;
  addMenuItem: (input: {
    name: string;
    description: string;
    price: number;
    available?: boolean;
    isFrequent?: boolean;
  }) => MenuItem;
  updateMenuItem: (
    id: string,
    patch: Partial<Omit<MenuItem, "id" | "createdAt">>
  ) => void;
  deleteMenuItem: (id: string) => void;
  toggleItemAvailability: (id: string) => void;
  toggleItemFrequent: (id: string) => void;
  createPendingOrder: (input: {
    customerName: string;
    whatsappNumber: string;
    paymentMethod: PaymentMethod;
    items: OrderItem[];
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
  markOrderAsPaid: (orderId: string) => Promise<Order | undefined>;
  retrySheetSync: (orderId: string) => Promise<boolean>;
  syncAllPendingToSheet: () => Promise<{ synced: number; failed: number }>;
  fetchSheetLedger: () => Promise<{
    ok: boolean;
    rows: SheetLedgerRow[];
    error?: string;
  }>;
  updateSettings: (patch: Partial<AppSettings>) => void;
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

export function CafeStoreProvider({ children }: { children: React.ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribeStore,
    loadClientSnapshot,
    () => SERVER_SNAPSHOT
  );

  const { hydrated, mountedAtMs, menuItems, orders, settings } = snapshot;

  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installedOverride, setInstalledOverride] = useState(false);

  const isStandalone =
    installedOverride ||
    (hydrated &&
      (window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((window.navigator as { standalone?: boolean }).standalone)));

  useEffect(() => {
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

  // Background auto-retry unsynced completed orders when online
  useEffect(() => {
    if (!hydrated || !settings.googleScriptUrl.trim()) return;

    const syncUnsynced = async () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      const unsynced = orders.filter(
        (o) =>
          o.status === "completed" &&
          (o.sheetSyncStatus === "pending" || o.sheetSyncStatus === "failed")
      );
      if (unsynced.length === 0) return;

      for (const order of unsynced) {
        const res = await syncOrderToSheet(settings.googleScriptUrl, order);
        updateStoreState((curr) => ({
          ...curr,
          orders: curr.orders.map((o) =>
            o.id === order.id
              ? {
                  ...o,
                  sheetSyncStatus: res.ok ? "synced" : "failed",
                  sheetSyncError: res.ok ? undefined : res.error,
                }
              : o
          ),
        }));
      }
    };

    window.addEventListener("online", syncUnsynced);
    return () => window.removeEventListener("online", syncUnsynced);
  }, [hydrated, orders, settings.googleScriptUrl]);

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
      price: number;
      available?: boolean;
      isFrequent?: boolean;
    }): MenuItem => {
      const now = new Date().toISOString();
      const newItem: MenuItem = {
        id: createId("item"),
        name: input.name.trim(),
        description: input.description.trim(),
        price: Math.max(0, Number(input.price) || 0),
        available: input.available ?? true,
        isFrequent: input.isFrequent ?? false,
        createdAt: now,
        updatedAt: now,
      };
      updateStoreState((curr) => ({
        ...curr,
        menuItems: [newItem, ...curr.menuItems],
      }));
      return newItem;
    },
    []
  );

  const updateMenuItem = useCallback(
    (id: string, patch: Partial<Omit<MenuItem, "id" | "createdAt">>) => {
      const now = new Date().toISOString();
      updateStoreState((curr) => ({
        ...curr,
        menuItems: curr.menuItems.map((item) =>
          item.id === id ? { ...item, ...patch, updatedAt: now } : item
        ),
      }));
    },
    []
  );

  const deleteMenuItem = useCallback((id: string) => {
    updateStoreState((curr) => ({
      ...curr,
      menuItems: curr.menuItems.filter((item) => item.id !== id),
    }));
  }, []);

  const toggleItemAvailability = useCallback((id: string) => {
    const now = new Date().toISOString();
    updateStoreState((curr) => ({
      ...curr,
      menuItems: curr.menuItems.map((item) =>
        item.id === id
          ? { ...item, available: !item.available, updatedAt: now }
          : item
      ),
    }));
  }, []);

  const toggleItemFrequent = useCallback((id: string) => {
    const now = new Date().toISOString();
    updateStoreState((curr) => ({
      ...curr,
      menuItems: curr.menuItems.map((item) =>
        item.id === id
          ? { ...item, isFrequent: !item.isFrequent, updatedAt: now }
          : item
      ),
    }));
  }, []);

  const createPendingOrder = useCallback(
    (input: {
      customerName: string;
      whatsappNumber: string;
      paymentMethod: PaymentMethod;
      items: OrderItem[];
    }): Order => {
      let created!: Order;
      updateStoreState((curr) => {
        const seq = Math.max(1, curr.settings.nextOrderSequence);
        const totals = calculateOrderTotals(input.items, curr.settings.gstRate);
        created = {
          id: createId("ord"),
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
          status: "pending",
          createdAt: new Date().toISOString(),
          sheetSyncStatus: "idle",
        };
        return {
          ...curr,
          orders: [created, ...curr.orders],
          settings: {
            ...curr.settings,
            nextOrderSequence: seq + 1,
          },
        };
      });
      return created;
    },
    []
  );

  const mutatePendingOrderItems = useCallback(
    (orderId: string, transform: (items: OrderItem[]) => OrderItem[]) => {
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
          };
        }),
      }));
    },
    []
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

  const updatePendingOrderPaymentMethod = useCallback(
    (orderId: string, paymentMethod: PaymentMethod) => {
      updateStoreState((curr) => ({
        ...curr,
        orders: curr.orders.map((order) =>
          order.id === orderId && order.status === "pending"
            ? { ...order, paymentMethod }
            : order
        ),
      }));
    },
    []
  );

  const markOrderAsPaid = useCallback(
    async (orderId: string): Promise<Order | undefined> => {
      const target = loadClientSnapshot().orders.find((o) => o.id === orderId);
      if (!target) return undefined;

      const currentSettings = loadClientSnapshot().settings;
      const completedAt = new Date().toISOString();
      const totals = calculateOrderTotals(target.items, currentSettings.gstRate);
      const hasSheetUrl = Boolean(currentSettings.googleScriptUrl.trim());
      const completedOrder: Order = {
        ...target,
        ...totals,
        status: "completed",
        completedAt,
        sheetSyncStatus: hasSheetUrl ? "pending" : "idle",
        sheetSyncError: undefined,
      };

      updateStoreState((curr) => ({
        ...curr,
        orders: curr.orders.map((o) => (o.id === orderId ? completedOrder : o)),
      }));

      // Phase 7: Automated background logging to Google Sheets
      if (hasSheetUrl) {
        const res = await syncOrderToSheet(
          currentSettings.googleScriptUrl,
          completedOrder
        );
        const finalOrder: Order = {
          ...completedOrder,
          sheetSyncStatus: res.ok ? "synced" : "failed",
          sheetSyncError: res.ok ? undefined : res.error,
        };
        updateStoreState((curr) => ({
          ...curr,
          orders: curr.orders.map((o) => (o.id === orderId ? finalOrder : o)),
        }));
        return finalOrder;
      }

      return completedOrder;
    },
    []
  );

  const retrySheetSync = useCallback(async (orderId: string): Promise<boolean> => {
    const snap = loadClientSnapshot();
    const target = snap.orders.find((o) => o.id === orderId);
    if (!target || !snap.settings.googleScriptUrl.trim()) return false;

    updateStoreState((curr) => ({
      ...curr,
      orders: curr.orders.map((o) =>
        o.id === orderId ? { ...o, sheetSyncStatus: "pending" } : o
      ),
    }));

    const res = await syncOrderToSheet(snap.settings.googleScriptUrl, target);
    updateStoreState((curr) => ({
      ...curr,
      orders: curr.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              sheetSyncStatus: res.ok ? "synced" : "failed",
              sheetSyncError: res.ok ? undefined : res.error,
            }
          : o
      ),
    }));
    return res.ok;
  }, []);

  const syncAllPendingToSheet = useCallback(async () => {
    const snap = loadClientSnapshot();
    if (!snap.settings.googleScriptUrl.trim()) {
      return { synced: 0, failed: 0 };
    }
    const candidates = snap.orders.filter(
      (o) => o.status === "completed" && o.sheetSyncStatus !== "synced"
    );
    let synced = 0;
    let failed = 0;
    for (const order of candidates) {
      const ok = await retrySheetSync(order.id);
      if (ok) synced += 1;
      else failed += 1;
    }
    return { synced, failed };
  }, [retrySheetSync]);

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

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    updateStoreState((curr) => ({
      ...curr,
      settings: { ...curr.settings, ...patch },
    }));
  }, []);

  const resetDemoMenu = useCallback(() => {
    const now = new Date().toISOString();
    updateStoreState((curr) => ({
      ...curr,
      menuItems: STARTER_MENU_ITEMS.map((item) => ({
        ...item,
        createdAt: now,
        updatedAt: now,
      })),
    }));
  }, []);

  const exportBackupData = useCallback(() => {
    const snap = loadClientSnapshot();
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        menuItems: snap.menuItems,
        orders: snap.orders,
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
        orders?: Order[];
        settings?: Partial<AppSettings>;
      };
      updateStoreState((curr) => ({
        ...curr,
        menuItems: Array.isArray(parsed.menuItems)
          ? parsed.menuItems
          : curr.menuItems,
        orders: Array.isArray(parsed.orders) ? parsed.orders : curr.orders,
        settings:
          parsed.settings && typeof parsed.settings === "object"
            ? { ...curr.settings, ...parsed.settings }
            : curr.settings,
      }));
      return { ok: true, message: "Backup imported successfully." };
    } catch {
      return { ok: false, message: "Invalid JSON backup file." };
    }
  }, []);

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status === "pending"),
    [orders]
  );

  const completedOrders = useMemo(
    () => orders.filter((o) => o.status === "completed"),
    [orders]
  );

  const { todayRevenue, todayCompletedCount } = useMemo(() => {
    if (!hydrated || !mountedAtMs) return { todayRevenue: 0, todayCompletedCount: 0 };
    const now = new Date(mountedAtMs);
    let rev = 0;
    let count = 0;
    for (const o of completedOrders) {
      if (isSameLocalDay(o.completedAt || o.createdAt, now)) {
        rev += o.total;
        count += 1;
      }
    }
    return { todayRevenue: rev, todayCompletedCount: count };
  }, [completedOrders, hydrated, mountedAtMs]);

  const nextOrderNumber = useMemo(
    () => formatOrderNumber(settings.nextOrderSequence),
    [settings.nextOrderSequence]
  );

  const value: CafeStoreContextValue = {
    hydrated,
    mountedAtMs,
    menuItems,
    orders,
    pendingOrders,
    completedOrders,
    settings,
    todayRevenue,
    todayCompletedCount,
    nextOrderNumber,
    canInstallPwa: Boolean(installPrompt) && !isStandalone,
    isStandalone,
    promptInstallPwa,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    toggleItemAvailability,
    toggleItemFrequent,
    createPendingOrder,
    updatePendingOrderItemQty,
    addMenuItemToPendingOrder,
    removeItemFromPendingOrder,
    updatePendingOrderPaymentMethod,
    markOrderAsPaid,
    retrySheetSync,
    syncAllPendingToSheet,
    fetchSheetLedger,
    updateSettings,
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
