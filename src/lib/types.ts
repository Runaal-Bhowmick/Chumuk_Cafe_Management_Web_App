export type PaymentMethod = "UPI" | "Cash" | "Both";

export type OrderStatus = "pending" | "completed";

export type SheetSyncStatus = "idle" | "pending" | "synced" | "failed";

export type AnalyticsPeriod = "daily" | "weekly" | "monthly" | "yearly";

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  available: boolean;
  isFrequent: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
}

export interface Order {
  id: string;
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
  status: OrderStatus;
  createdAt: string;
  completedAt?: string;
  sheetSyncStatus: SheetSyncStatus;
  sheetSyncError?: string;
}

export interface AppSettings {
  cafeName: string;
  logoText: string;
  logoImageUrl: string;
  currencySymbol: string;
  gstRate: number;
  defaultCountryCode: string;
  googleScriptUrl: string;
  nextOrderSequence: number;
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
}
