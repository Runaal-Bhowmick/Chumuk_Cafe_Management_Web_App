export type PaymentMethod = "UPI" | "Cash" | "Both";

export type OrderStatus = "pending" | "completed";

export type SheetSyncStatus = "idle" | "pending" | "synced" | "failed";

export type AnalyticsPeriod = "daily" | "weekly" | "monthly" | "yearly";

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  category?: string;
  price: number;
  available: boolean;
  isFrequent: boolean;
  createdAt: string;
  updatedAt: string;
  deleted?: boolean;
}

export interface FavouriteCustomer {
  id: string;
  name: string;
  whatsappNumber: string;
  createdAt: string;
  updatedAt: string;
  deleted?: boolean;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
}

export interface Order {
  id: string;
  businessDate: string;
  orderNumber: string;
  orderSequence: number;
  customerName: string;
  whatsappNumber: string;
  paymentMethod: PaymentMethod;
  items: OrderItem[];
  subtotal: number;
  gstRate: number;
  gstAmount: number;
  total: number;
  notes?: string;
  status: OrderStatus;
  createdAt: string;
  completedAt?: string;
  updatedAt: string;
  sheetSyncStatus: SheetSyncStatus;
  sheetSyncError?: string;
  deleted?: boolean;
}

export interface AppSettings {
  cafeName: string;
  logoText: string;
  logoImageUrl: string;
  showHeaderLogoText?: boolean;
  currencySymbol: string;
  gstRate: number;
  defaultCountryCode: string;
  googleScriptUrl: string;
  archiveSpreadsheetInput: string;
  nextOrderSequence: number;
  configUpdatedAt: string;
  businessOpen?: boolean;
  instagramUrl?: string;
  googleBusinessUrl?: string;
  upiVpa?: string;
  invoiceMarqueeText?: string;
  whatsappPreviewUrl?: string;
  siteBaseUrl?: string;
  spooApiKey?: string;
  spooApiKeyBackup1?: string;
  spooApiKeyBackup2?: string;
  menuCategories?: string[];
  authUsername?: string;
  authPassword?: string;
  lastClearedOrdersAt?: string;
  lastResetWorkbookAt?: string;
  orderSequenceUpdatedAt?: string;
}

export interface CreditEntry {
  id: string;
  creditCustomerId?: string;
  businessDate: string;
  orderNumber: string;
  orderSequence: number;
  customerName: string;
  whatsappNumber: string;
  items: OrderItem[];
  subtotal: number;
  gstRate: number;
  gstAmount: number;
  total: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  status?: "unpaid" | "deleted" | "cleared";
  sheetSyncStatus: SheetSyncStatus;
  sheetSyncError?: string;
  deleted?: boolean;
}

export interface SheetLedgerRow {
  timestamp: string;
  orderNumber: string;
  customerName: string;
  whatsappNumber: string;
  paymentMethod: string;
  itemizedList: string;
  quantities: string;
  subtotal: number;
  gst: number;
  total: number;
  gstRate: number;
  items: Array<{ name: string; quantity: number; unitPrice: number }>;
  notes?: string;
}

export interface RemoteSyncState {
  ok: boolean;
  syncVersion?: number;
  businessDate: string;
  lastResetDate: string;
  nextOrderSequence: number;
  liveOrders: Order[];
  unpaidCredits?: CreditEntry[];
  menuItems: MenuItem[];
  favouriteCustomers?: FavouriteCustomer[];
  deletedOrderIds?: Record<string, string>;
  config?: Partial<AppSettings>;
  archiveMessage?: string;
  error?: string;
}
