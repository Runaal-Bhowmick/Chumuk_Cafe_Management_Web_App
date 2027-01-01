import { getCachedShortUrl } from "./shortener";
import type { AppSettings, CreditEntry, Order, OrderItem } from "./types";

export const DEFAULT_INVOICE_MARQUEE_TEXT =
  "Good Food • Good Mood • Freshly brewed at Chumuk Cafe — Thank you for visiting!";

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function msUntilNextMidnight(from: Date = new Date()): number {
  const next = new Date(
    from.getFullYear(),
    from.getMonth(),
    from.getDate() + 1,
    0,
    0,
    0,
    500
  );
  return Math.max(1000, next.getTime() - from.getTime());
}

export function formatCurrency(
  amount: number,
  symbol = "₹",
  alwaysShowDecimals = false
): string {
  const safe = Number.isFinite(amount) ? roundMoney(amount) : 0;
  const hasFraction = Math.abs(safe - Math.round(safe)) > 0.001;
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: alwaysShowDecimals || hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(safe);
  return `${symbol}${formatted}`;
}

export function parseSheetTimestamp(raw?: string): Date {
  const s = String(raw || "").trim();
  if (!s) return new Date(Number.NaN);
  // Match DD/MM/YY - HH:MM (or DD/MM/YYYY - HH:MM)
  const dm = s.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*[-–]\s*(\d{1,2}):(\d{2})(?::(\d{2}))?$/
  );
  if (dm) {
    const day = Number.parseInt(dm[1], 10);
    const month = Number.parseInt(dm[2], 10) - 1;
    const rawYear = Number.parseInt(dm[3], 10);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    const hour = Number.parseInt(dm[4], 10);
    const minute = Number.parseInt(dm[5], 10);
    const second = dm[6] ? Number.parseInt(dm[6], 10) : 0;
    return new Date(year, month, day, hour, minute, second);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split("-").map((n) => Number.parseInt(n, 10));
    return new Date(y, m - 1, d, 0, 0, 0);
  }
  return new Date(s);
}

export function parseSheetTimestampToIso(raw?: string): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s;
  const parsed = parseSheetTimestamp(s);
  return Number.isNaN(parsed.getTime()) ? s : parsed.toISOString();
}

export function formatDdMmYy(dateOrIso?: string | Date): string {
  if (typeof dateOrIso === "string") {
    const s = dateOrIso.trim();
    const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (ymd && !/T\d{2}:/.test(s)) {
      return `${ymd[3]}${ymd[2]}${ymd[1].slice(-2)}`;
    }
    const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (dmy) {
      const dd = dmy[1].padStart(2, "0");
      const mm = dmy[2].padStart(2, "0");
      const yy = dmy[3].length === 4 ? dmy[3].slice(-2) : dmy[3].padStart(2, "0");
      return `${dd}${mm}${yy}`;
    }
    const dt = parseSheetTimestamp(s);
    if (!Number.isNaN(dt.getTime())) {
      const dd = String(dt.getDate()).padStart(2, "0");
      const mm = String(dt.getMonth() + 1).padStart(2, "0");
      const yy = String(dt.getFullYear()).slice(-2);
      return `${dd}${mm}${yy}`;
    }
  } else if (dateOrIso instanceof Date && !Number.isNaN(dateOrIso.getTime())) {
    const dd = String(dateOrIso.getDate()).padStart(2, "0");
    const mm = String(dateOrIso.getMonth() + 1).padStart(2, "0");
    const yy = String(dateOrIso.getFullYear()).slice(-2);
    return `${dd}${mm}${yy}`;
  }
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yy = String(now.getFullYear()).slice(-2);
  return `${dd}${mm}${yy}`;
}

export function extractTrailingSequence(val?: string | number): number {
  if (typeof val === "number") {
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  }
  const s = String(val || "").trim();
  if (!s) return 0;
  const m = s.match(/(\d+)$/);
  if (!m) return 0;
  const parsed = Number.parseInt(m[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function formatOrderNumber(
  seq: number,
  dateOrIso?: string | Date
): string {
  const safeSeq = Math.max(1, Math.floor(Number.isFinite(seq) ? seq : 1));
  return `CHMK-${formatDdMmYy(dateOrIso)}-${String(safeSeq).padStart(6, "0")}`;
}

export function formatMenuItemNumber(seq: number): string {
  const safeSeq = Math.max(1, Math.floor(Number.isFinite(seq) ? seq : 1));
  return `CHMK-MENU-ID-${String(safeSeq).padStart(3, "0")}`;
}

export function formatFavouriteId(seq: number): string {
  const safeSeq = Math.max(1, Math.floor(Number.isFinite(seq) ? seq : 1));
  return `CHMK-FAV-${String(safeSeq).padStart(3, "0")}`;
}

export function formatUnpaidCreditId(seq: number): string {
  const safeSeq = Math.max(1, Math.floor(Number.isFinite(seq) ? seq : 1));
  return `CHMK-UC-${String(safeSeq).padStart(3, "0")}`;
}

export function calculateOrderTotals(items: OrderItem[], gstRate: number) {
  const subtotal = roundMoney(
    items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  );
  const safeRate = Math.max(0, Number.isFinite(gstRate) ? gstRate : 0);
  const gstAmount = roundMoney((subtotal * safeRate) / 100);
  const total = roundMoney(subtotal + gstAmount);
  return { subtotal, gstRate: safeRate, gstAmount, total };
}

export function normalizeWhatsAppNumber(
  raw: string,
  defaultCountryCode = "91"
): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  const cleanCode = defaultCountryCode.replace(/\D/g, "") || "91";
  if (digits.length === 10) {
    return `${cleanCode}${digits}`;
  }
  if (digits.startsWith("0") && digits.length === 11) {
    return `${cleanCode}${digits.slice(1)}`;
  }
  return digits;
}

export function formatDisplayDateTime(isoString?: string): string {
  if (!isoString) return "";
  const date = parseSheetTimestamp(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function isSameLocalDay(
  isoString: string | undefined,
  referenceDate: Date
): boolean {
  if (!isoString) return false;
  const d = parseSheetTimestamp(isoString);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === referenceDate.getFullYear() &&
    d.getMonth() === referenceDate.getMonth() &&
    d.getDate() === referenceDate.getDate()
  );
}

export function getWhatsAppPreviewRawUrl(
  settings: Pick<AppSettings, "siteBaseUrl" | "whatsappPreviewUrl">
): string {
  const cleanBaseUrl = (
    settings.siteBaseUrl?.trim() ||
    "https://runaal-bhowmick.github.io/Chumuk_Cafe_Management_Web_App"
  ).replace(/\/+$/, "");
  return settings.whatsappPreviewUrl?.trim() || `${cleanBaseUrl}/preview.html`;
}

export function getDeviceSyncRawUrl(
  settings: Pick<AppSettings, "googleScriptUrl" | "siteBaseUrl">,
  runtimeOrigin?: string,
  runtimeBasePath?: string
): string {
  const cleanUrl = (settings.googleScriptUrl || "").trim();
  if (!cleanUrl) return "";
  const isLocalHost =
    Boolean(runtimeOrigin) &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(runtimeOrigin!.trim());
  const hostedBase = (
    settings.siteBaseUrl?.trim() ||
    "https://runaal-bhowmick.github.io/Chumuk_Cafe_Management_Web_App"
  ).replace(/\/+$/, "");
  const baseUrl =
    runtimeOrigin && !isLocalHost
      ? `${runtimeOrigin.replace(/\/+$/, "")}${runtimeBasePath || "/"}`
      : `${hostedBase}/`;
  return `${baseUrl.replace(/\/+$/, "")}/?sheet=${encodeURIComponent(cleanUrl)}`;
}

export function getPreviewAndEBillUrls(
  order: Pick<Order, "id" | "orderNumber">,
  settings: Pick<
    AppSettings,
    | "siteBaseUrl"
    | "whatsappPreviewUrl"
    | "googleScriptUrl"
    | "upiVpa"
    | "invoiceMarqueeText"
  >
): { rawPreviewUrl: string; rawEBillUrl: string } {
  const cleanBaseUrl = (
    settings.siteBaseUrl?.trim() ||
    "https://runaal-bhowmick.github.io/Chumuk_Cafe_Management_Web_App"
  ).replace(/\/+$/, "");
  const rawPreviewUrl = getWhatsAppPreviewRawUrl(settings);
  const billId = encodeURIComponent(order.orderNumber || order.id);
  const query = new URLSearchParams();
  if (settings.googleScriptUrl?.trim()) {
    query.set("sheet", settings.googleScriptUrl.trim());
  }
  if (settings.upiVpa?.trim()) {
    query.set("vpa", settings.upiVpa.trim());
  }
  if (
    settings.invoiceMarqueeText !== undefined &&
    settings.invoiceMarqueeText.trim() !== DEFAULT_INVOICE_MARQUEE_TEXT
  ) {
    query.set("marquee", settings.invoiceMarqueeText.trim());
  }
  const queryStr = query.toString();
  const rawEBillUrl = `${cleanBaseUrl}/invoice/${billId}/${
    queryStr ? `?${queryStr}` : ""
  }`;
  return { rawPreviewUrl, rawEBillUrl };
}

export function buildWhatsAppInvoiceMessage(
  order: Order,
  settings: AppSettings,
  shortLinks?: { previewUrl?: string; eBillUrl?: string }
): string {
  const sym = settings.currencySymbol || "₹";
  const { rawPreviewUrl, rawEBillUrl } = getPreviewAndEBillUrls(order, settings);
  const previewUrl =
    shortLinks?.previewUrl || getCachedShortUrl(rawPreviewUrl) || rawPreviewUrl;
  const eBillUrl =
    shortLinks?.eBillUrl || getCachedShortUrl(rawEBillUrl) || rawEBillUrl;

  const lines: string[] = [
    `*${settings.cafeName || "Chumuk Cafe"}*`,
    `----------------------------`,
    `Check out our menu: ${previewUrl}`,
    `----------------------------`,
    `Order ID: ${order.orderNumber}`,
    `Date: ${formatDisplayDateTime(order.completedAt || order.createdAt)}`,
    `Customer: ${order.customerName}`,
    `Payment Mode: ${order.paymentMethod}`,
    ...(order.notes?.trim() ? [`Notes: ${order.notes.trim()}`] : []),
    `----------------------------`,
    `Digital Bill / E-Bill: ${eBillUrl}`,
    `----------------------------`,
    `*Items:*`,
  ];

  for (const item of order.items) {
    const lineTotal = roundMoney(item.unitPrice * item.quantity);
    lines.push(
      `• ${item.name} × ${item.quantity} = ${formatCurrency(lineTotal, sym, true)}`
    );
  }

  lines.push(`----------------------------`);
  lines.push(`Subtotal: ${formatCurrency(order.subtotal, sym, true)}`);
  lines.push(
    `GST (${order.gstRate}%): ${formatCurrency(order.gstAmount, sym, true)}`
  );
  lines.push(`*Grand Total: ${formatCurrency(order.total, sym, true)}*`);
  lines.push(`----------------------------`);
  lines.push(`Thank you for visiting ${settings.cafeName || "Chumuk Cafe"}!`);

  return lines.join("\n");
}

export function buildWhatsAppCreditMessage(
  customerName: string,
  whatsappNumber: string,
  entries: CreditEntry[],
  settings: AppSettings,
  shortPreviewUrl?: string
): string {
  const sym = settings.currencySymbol || "₹";
  const sorted = [...entries].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );
  const totalBalance = roundMoney(
    sorted.reduce((sum, entry) => sum + entry.total, 0)
  );
  const rawPreviewUrl = getWhatsAppPreviewRawUrl(settings);
  const previewUrl =
    shortPreviewUrl || getCachedShortUrl(rawPreviewUrl) || rawPreviewUrl;

  const lines: string[] = [
    `*${settings.cafeName || "Chumuk Cafe"}*`,
    `----------------------------`,
    `Check out our menu: ${previewUrl}`,
    `----------------------------`,
    `Unpaid Credit / Account Statement`,
    `----------------------------`,
    `Customer: ${customerName}`,
    ...(whatsappNumber ? [`Phone: ${whatsappNumber}`] : []),
    `Pending Entries: ${sorted.length}`,
    `----------------------------`,
  ];

  sorted.forEach((entry, idx) => {
    const dt = parseSheetTimestamp(entry.createdAt);
    const whenText = Number.isNaN(dt.getTime())
      ? entry.businessDate
      : dt.toLocaleString("en-IN", {
          weekday: "short",
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        });
    lines.push(`${idx + 1}. *${whenText}* (${entry.orderNumber})`);
    for (const item of entry.items) {
      const lineTotal = roundMoney(item.unitPrice * item.quantity);
      lines.push(
        `   • ${item.name} × ${item.quantity} = ${formatCurrency(lineTotal, sym, true)}`
      );
    }
    if (entry.notes?.trim()) {
      lines.push(`   Note: ${entry.notes.trim()}`);
    }
    if (entry.gstAmount > 0) {
      lines.push(`   GST (${entry.gstRate}%): ${formatCurrency(entry.gstAmount, sym, true)}`);
    }
    lines.push(`   *Day Total: ${formatCurrency(entry.total, sym, true)}*`);
    lines.push(``);
  });

  lines.push(`----------------------------`);
  lines.push(`*Total Unpaid Balance: ${formatCurrency(totalBalance, sym, true)}*`);
  lines.push(`Thank you! — ${settings.cafeName || "Chumuk Cafe"}`);

  return lines.join("\n");
}

export function buildUpiPaymentUri(options: {
  vpa: string;
  payeeName: string;
  amount: number;
  transactionRef?: string;
  note?: string;
  currency?: string;
}): string {
  const cleanVpa = String(options.vpa || "").trim();
  if (!cleanVpa) return "";
  const cleanName = String(options.payeeName || "").trim() || "Chumuk Cafe";
  const safeAmount = roundMoney(Math.max(0, Number(options.amount) || 0));
  const cleanCurrency =
    String(options.currency || "INR").trim().toUpperCase() || "INR";

  const queryParts: string[] = [
    `pa=${encodeURIComponent(cleanVpa).replace(/%40/gi, "@")}`,
    `pn=${encodeURIComponent(cleanName)}`,
  ];
  if (options.transactionRef?.trim()) {
    queryParts.push(`tr=${encodeURIComponent(options.transactionRef.trim())}`);
  }
  if (options.note?.trim()) {
    queryParts.push(`tn=${encodeURIComponent(options.note.trim())}`);
  }
  queryParts.push(`am=${safeAmount.toFixed(2)}`);
  queryParts.push(`cu=${encodeURIComponent(cleanCurrency)}`);

  return `upi://pay?${queryParts.join("&")}`;
}

export function buildWhatsAppLink(
  rawPhone: string,
  message: string,
  defaultCountryCode = "91"
): string {
  const normalized = normalizeWhatsAppNumber(rawPhone, defaultCountryCode);
  if (!normalized) return "";
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
