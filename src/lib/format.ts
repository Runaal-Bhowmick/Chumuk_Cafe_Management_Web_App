import { getCachedShortUrl } from "./shortener";
import type { AppSettings, CreditEntry, Order, OrderItem } from "./types";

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

export function formatOrderNumber(seq: number): string {
  const safeSeq = Math.max(1, Math.floor(Number.isFinite(seq) ? seq : 1));
  return String(safeSeq).padStart(6, "0");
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
  const date = new Date(isoString);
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
  const d = new Date(isoString);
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

export function getPreviewAndEBillUrls(
  order: Pick<Order, "id" | "orderNumber">,
  settings: Pick<
    AppSettings,
    "siteBaseUrl" | "whatsappPreviewUrl" | "googleScriptUrl"
  >
): { rawPreviewUrl: string; rawEBillUrl: string } {
  const cleanBaseUrl = (
    settings.siteBaseUrl?.trim() ||
    "https://runaal-bhowmick.github.io/Chumuk_Cafe_Management_Web_App"
  ).replace(/\/+$/, "");
  const rawPreviewUrl = getWhatsAppPreviewRawUrl(settings);
  const billId = encodeURIComponent(order.orderNumber || order.id);
  const sheetSuffix = settings.googleScriptUrl?.trim()
    ? `?sheet=${encodeURIComponent(settings.googleScriptUrl.trim())}`
    : "";
  const rawEBillUrl = `${cleanBaseUrl}/invoice/${billId}/${sheetSuffix}`;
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
    `Order No: #${order.orderNumber}`,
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
    const dt = new Date(entry.createdAt);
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
    lines.push(`${idx + 1}. *${whenText}* (#${entry.orderNumber})`);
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

export function buildWhatsAppLink(
  rawPhone: string,
  message: string,
  defaultCountryCode = "91"
): string {
  const normalized = normalizeWhatsAppNumber(rawPhone, defaultCountryCode);
  if (!normalized) return "";
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
