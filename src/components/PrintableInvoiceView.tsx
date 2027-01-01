"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  Printer,
  Smartphone,
  Star,
} from "lucide-react";
import QRCode from "qrcode";
import { withBasePath } from "@/lib/basePath";
import {
  DEFAULT_INVOICE_MARQUEE_TEXT,
  buildUpiPaymentUri,
  calculateOrderTotals,
  formatCurrency,
  formatDisplayDateTime,
  roundMoney,
} from "@/lib/format";
import { fetchOrderInvoiceById } from "@/lib/sheets";
import { getCachedShortUrl, shortenWithSpooMe } from "@/lib/shortener";
import { useCafeStore } from "@/lib/store";
import type { AppSettings, Order } from "@/lib/types";
import { ChumukLoopBanner } from "./ChumukLoopBanner";

interface PrintableInvoiceViewProps {
  overrideId?: string;
}

const noopSubscribe = () => () => {};
const getClientSearch = () => window.location.search || "";
const getServerSearch = () => "";

function normalizeLookupToken(val: string) {
  const clean = decodeURIComponent(val).trim().replace(/^#/, "");
  const stripped = clean.replace(/^0+/, "");
  return { raw: clean.toLowerCase(), stripped: stripped.toLowerCase() };
}

function orderMatchesToken(
  token: { raw: string; stripped: string },
  candidateId?: string,
  candidateOrderNum?: string
): boolean {
  if (!token.raw) return false;
  if (candidateId && candidateId.trim().toLowerCase() === token.raw) {
    return true;
  }
  if (candidateOrderNum) {
    const cleanNum = candidateOrderNum.trim().replace(/^#/, "").toLowerCase();
    const numStripped = cleanNum.replace(/^0+/, "");
    if (
      cleanNum === token.raw ||
      (token.stripped && numStripped === token.stripped)
    ) {
      return true;
    }
  }
  return false;
}

interface RemoteFetchState {
  key: string;
  order: Order | null;
  config: Partial<AppSettings> | null;
  error: string;
}

interface ShortenedSocialState {
  key: string;
  instagramUrl: string;
  googleBusinessUrl: string;
}

export function PrintableInvoiceView({ overrideId }: PrintableInvoiceViewProps) {
  const params = useParams<{ id?: string | string[] }>();
  const urlSearch = useSyncExternalStore(
    noopSubscribe,
    getClientSearch,
    getServerSearch
  );
  const {
    hydrated,
    orders,
    archivedOrders,
    unpaidCredits,
    settings,
  } = useCafeStore();

  const rawParam = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const searchParams = useMemo(
    () => new URLSearchParams(urlSearch),
    [urlSearch]
  );

  const targetId = useMemo(() => {
    const queryId = searchParams.get("id") || "";
    const candidate = overrideId ?? rawParam ?? queryId;
    try {
      return decodeURIComponent(String(candidate || "")).trim();
    } catch {
      return String(candidate || "").trim();
    }
  }, [overrideId, rawParam, searchParams]);

  const scriptUrlFromQuery = searchParams.get("sheet")?.trim() || "";
  const vpaFromQuery = searchParams.get("vpa")?.trim() || "";
  const hasMarqueeQuery = searchParams.has("marquee");
  const marqueeFromQuery = hasMarqueeQuery
    ? (searchParams.get("marquee") || "").trim()
    : null;
  const effectiveScriptUrl =
    settings.googleScriptUrl.trim() || scriptUrlFromQuery;

  const localMatchedOrder = useMemo<Order | null>(() => {
    if (!hydrated || !targetId) return null;
    const token = normalizeLookupToken(targetId);

    const live = orders.find((o) =>
      orderMatchesToken(token, o.id, o.orderNumber)
    );
    if (live) return live;

    const archived = archivedOrders.find((o) =>
      orderMatchesToken(token, o.id, o.orderNumber)
    );
    if (archived) return archived;

    const credit = unpaidCredits.find((c) =>
      orderMatchesToken(token, c.id, c.orderNumber)
    );
    if (credit) {
      return {
        ...credit,
        paymentMethod: "UPI",
        status: "completed",
        notes: credit.notes
          ? `Unpaid Credit • ${credit.notes}`
          : "Unpaid Credit (Pay Later)",
      };
    }

    return null;
  }, [archivedOrders, hydrated, orders, targetId, unpaidCredits]);

  const requestKey =
    hydrated && targetId && effectiveScriptUrl
      ? `${effectiveScriptUrl}::${targetId}`
      : "";

  const [remoteState, setRemoteState] = useState<RemoteFetchState>({
    key: "",
    order: null,
    config: null,
    error: "",
  });

  useEffect(() => {
    if (!requestKey || !targetId || !effectiveScriptUrl) return;

    let cancelled = false;
    fetchOrderInvoiceById(effectiveScriptUrl, targetId)
      .then((res) => {
        if (cancelled) return;
        setRemoteState({
          key: requestKey,
          order: res.ok && res.found && res.order ? res.order : null,
          config: res.config || null,
          error: !res.ok
            ? res.error || "Unable to fetch invoice from Google Sheets."
            : "",
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setRemoteState({
          key: requestKey,
          order: null,
          config: null,
          error:
            err instanceof Error
              ? err.message
              : "Network error loading invoice details.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [effectiveScriptUrl, requestKey, targetId]);

  const activeRemote = remoteState.key === requestKey ? remoteState : null;
  const loadingRemote = Boolean(requestKey) && activeRemote === null;
  const remoteChecked = !requestKey || activeRemote !== null;

  const resolvedSettings = useMemo<AppSettings>(
    () => ({
      ...settings,
      ...(activeRemote?.config || {}),
    }),
    [activeRemote, settings]
  );

  // Prefer fresh remote match from Google Sheets, falling back cleanly to localStorage
  const rawOrder = activeRemote?.order || localMatchedOrder;

  const billOrder = useMemo<Order | null>(() => {
    if (!rawOrder) return null;
    if (rawOrder.status === "completed") return rawOrder;
    const totals = calculateOrderTotals(rawOrder.items, resolvedSettings.gstRate);
    return {
      ...rawOrder,
      ...totals,
    };
  }, [rawOrder, resolvedSettings.gstRate]);

  // Configurable GST breakups (CGST + SGST split when GST > 0)
  const gstBreakup = useMemo(() => {
    if (!billOrder) {
      return { cgstRate: 0, sgstRate: 0, cgstAmount: 0, sgstAmount: 0 };
    }
    const halfRate = roundMoney(billOrder.gstRate / 2);
    const cgstAmount = roundMoney(billOrder.gstAmount / 2);
    const sgstAmount = roundMoney(billOrder.gstAmount - cgstAmount);
    return {
      cgstRate: halfRate,
      sgstRate: roundMoney(billOrder.gstRate - halfRate),
      cgstAmount,
      sgstAmount,
    };
  }, [billOrder]);

  const rawInstagramHref =
    resolvedSettings.instagramUrl?.trim() || "https://www.instagram.com/";
  const rawGoogleBusinessHref =
    resolvedSettings.googleBusinessUrl?.trim() ||
    `https://www.google.com/search?q=${encodeURIComponent(
      resolvedSettings.cafeName || "Chumuk Cafe"
    )}`;

  const socialKey = hydrated
    ? `${rawInstagramHref}::${rawGoogleBusinessHref}::${
        resolvedSettings.spooApiKey || ""
      }::${resolvedSettings.spooApiKeyBackup1 || ""}::${
        resolvedSettings.spooApiKeyBackup2 || ""
      }`
    : "";

  const [shortSocialState, setShortSocialState] =
    useState<ShortenedSocialState>({
      key: "",
      instagramUrl: "",
      googleBusinessUrl: "",
    });

  useEffect(() => {
    if (!socialKey) return;
    let cancelled = false;
    Promise.all([
      shortenWithSpooMe(rawInstagramHref, resolvedSettings),
      shortenWithSpooMe(rawGoogleBusinessHref, resolvedSettings),
    ]).then(([shortIg, shortGoogle]) => {
      if (cancelled) return;
      setShortSocialState({
        key: socialKey,
        instagramUrl: shortIg,
        googleBusinessUrl: shortGoogle,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [rawGoogleBusinessHref, rawInstagramHref, resolvedSettings, socialKey]);

  const activeSocial =
    shortSocialState.key === socialKey ? shortSocialState : null;
  const instagramHref =
    activeSocial?.instagramUrl || getCachedShortUrl(rawInstagramHref);
  const googleBusinessHref =
    activeSocial?.googleBusinessUrl || getCachedShortUrl(rawGoogleBusinessHref);

  const activeLogoSrc = withBasePath(
    resolvedSettings.logoImageUrl.trim() || "/logo.jpg"
  );

  const upiVpa = (vpaFromQuery || resolvedSettings.upiVpa || "").trim();
  const effectiveMarqueeText = (
    marqueeFromQuery !== null
      ? marqueeFromQuery
      : resolvedSettings.invoiceMarqueeText ?? DEFAULT_INVOICE_MARQUEE_TEXT
  ).trim();
  const upiPaymentUri = useMemo(() => {
    if (!billOrder || !upiVpa || billOrder.total <= 0) return "";
    return buildUpiPaymentUri({
      vpa: upiVpa,
      payeeName: resolvedSettings.cafeName || "Chumuk Cafe",
      amount: billOrder.total,
      transactionRef: billOrder.orderNumber || billOrder.id,
      note: `${resolvedSettings.cafeName || "Chumuk Cafe"} Bill ${
        billOrder.orderNumber || billOrder.id
      }`,
      currency: "INR",
    });
  }, [billOrder, resolvedSettings.cafeName, upiVpa]);

  const [qrState, setQrState] = useState<{ uri: string; dataUrl: string }>({
    uri: "",
    dataUrl: "",
  });

  useEffect(() => {
    if (!upiPaymentUri) return;
    let cancelled = false;
    QRCode.toDataURL(upiPaymentUri, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#2D0A0A",
        light: "#FFFFFF",
      },
    })
      .then((dataUrl) => {
        if (cancelled) return;
        setQrState({ uri: upiPaymentUri, dataUrl });
      })
      .catch(() => {
        if (cancelled) return;
        setQrState({ uri: upiPaymentUri, dataUrl: "" });
      });
    return () => {
      cancelled = true;
    };
  }, [upiPaymentUri]);

  const inlineQrDataUrl =
    upiPaymentUri && qrState.uri === upiPaymentUri ? qrState.dataUrl : "";

  const isLoading = !hydrated || (!billOrder && loadingRemote);
  const isInvalidOrMissing =
    hydrated && !billOrder && !loadingRemote && remoteChecked;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 pb-10">
      {/* Big Animated "Chumuk" Logo Banner (continuous name animation, no progress bar) */}
      <ChumukLoopBanner
        cafeName={resolvedSettings.cafeName}
        logoImageUrl={resolvedSettings.logoImageUrl}
      />

      {/* Loading State */}
      {isLoading && (
        <div className="animate-scene-enter rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-8 text-center shadow-soft space-y-3">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#D4802A]" />
          <p className="text-base font-extrabold text-[#590505]">
            Fetching E-Bill #{targetId || "..."}
          </p>
          <p className="text-xs text-[#6E4B43]">
            Looking up order details from Google Sheets and local cache...
          </p>
        </div>
      )}

      {/* Invalid / Not Found Order State */}
      {isInvalidOrMissing && (
        <div className="animate-scene-enter rounded-3xl border border-[#EF4444]/35 bg-[#FFF9F2] p-6 sm:p-8 text-center shadow-soft space-y-3">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEE2E2] text-[#B91C1C]">
            <AlertCircle className="h-6 w-6" />
          </span>
          <div className="space-y-1">
            <h1 className="text-lg font-extrabold text-[#590505]">
              Invoice Not Found
            </h1>
            <p className="text-xs text-[#6E4B43]">
              {targetId
                ? `No order or credit bill matching ID "${targetId}" was found in Google Sheets or this device.`
                : "No Order ID was provided in the URL."}
            </p>
            {activeRemote?.error && (
              <p className="pt-1 font-mono text-[11px] font-semibold text-[#B91C1C]">
                {activeRemote.error}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Printable E-Bill Sheet */}
      {billOrder && (
        <article
          aria-label={`Printable Invoice ${billOrder.orderNumber}`}
          className="animate-scene-enter rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft print-reset sm:p-7 space-y-5"
        >
          {/* Cafe Branding Header Row */}
          <div className="flex flex-col gap-3 border-b border-[#E5D1C1] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeLogoSrc}
                alt={resolvedSettings.cafeName}
                className="h-12 w-12 shrink-0 rounded-full border-2 border-[#D4802A]/75 object-cover"
              />
              <div>
                <h1 className="text-xl font-extrabold tracking-tight text-[#590505]">
                  {resolvedSettings.cafeName || "Chumuk Cafe"}
                </h1>
                <p className="text-xs font-semibold text-[#6E4B43]">
                  Tax Invoice &amp; Digital E-Bill
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#D4802A]/45 bg-[#FDECD7] px-3 py-1 font-mono text-xs font-extrabold text-[#590505]">
                Order ID: {billOrder.orderNumber}
              </div>
              <p className="font-mono text-xs text-[#6E4B43]">
                {formatDisplayDateTime(
                  billOrder.completedAt || billOrder.createdAt
                )}
              </p>
            </div>
          </div>

          {/* Customer, Payment & Status Metadata (Always shows Cleared) */}
          <div className="grid gap-3 rounded-2xl border border-[#E5D1C1] bg-[#FBEADB]/65 p-4 text-xs sm:grid-cols-3">
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#6E4B43]">
                Customer Name
              </p>
              <p className="mt-0.5 text-sm font-extrabold text-[#2D0A0A]">
                {billOrder.customerName}
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#6E4B43]">
                WhatsApp Number
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-[#2D0A0A]">
                {billOrder.whatsappNumber || "Not Provided"}
              </p>
            </div>
            <div>
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#6E4B43]">
                Payment &amp; Status
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full border border-[#D4802A]/40 bg-[#FDECD7] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#590505]">
                  {billOrder.paymentMethod}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F6EF] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0B5C45]">
                  <CheckCircle2 className="h-3 w-3" />
                  Cleared
                </span>
              </div>
            </div>
          </div>

          {billOrder.notes?.trim() && (
            <div className="rounded-2xl border border-[#D4802A]/40 bg-[#FFF5E8] px-4 py-2.5 text-xs">
              <span className="font-mono font-bold uppercase tracking-wider text-[#590505]">
                Order Notes:{" "}
              </span>
              <span className="font-medium text-[#2D0A0A]">
                {billOrder.notes.trim()}
              </span>
            </div>
          )}

          {/* Ordered Items Table */}
          <div className="overflow-x-auto rounded-2xl border border-[#E5D1C1]">
            <table className="w-full min-w-[280px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E5D1C1] bg-[#FBEADB] font-mono text-[11px] uppercase tracking-wider text-[#590505]">
                  <th className="px-3.5 py-2.5">Item</th>
                  <th className="px-2.5 py-2.5 text-right">Rate</th>
                  <th className="px-2.5 py-2.5 text-center">Qty</th>
                  <th className="px-3.5 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5D1C1]/70 bg-[#FFF9F2]">
                {billOrder.items.map((item, idx) => (
                  <tr key={`${item.menuItemId}_${idx}`}>
                    <td className="px-3.5 py-2.5 font-bold text-[#2D0A0A]">
                      {item.name}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono text-[#6E4B43]">
                      {formatCurrency(
                        item.unitPrice,
                        resolvedSettings.currencySymbol,
                        true
                      )}
                    </td>
                    <td className="px-2.5 py-2.5 text-center font-mono font-bold text-[#2D0A0A]">
                      {item.quantity}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono font-bold text-[#590505]">
                      {formatCurrency(
                        roundMoney(item.unitPrice * item.quantity),
                        resolvedSettings.currencySymbol,
                        true
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Subtotal, Configurable GST Breakups & Grand Total */}
          <div className="rounded-2xl border border-[#E5D1C1] bg-[#FBEADB]/70 p-4 space-y-2 text-sm">
            <div className="flex items-center justify-between text-[#6E4B43]">
              <span>Subtotal</span>
              <span className="font-mono font-bold text-[#2D0A0A]">
                {formatCurrency(
                  billOrder.subtotal,
                  resolvedSettings.currencySymbol,
                  true
                )}
              </span>
            </div>

            {billOrder.gstRate > 0 ? (
              <div className="space-y-1.5 border-t border-[#E5D1C1]/70 pt-2 text-xs text-[#6E4B43]">
                <div className="flex items-center justify-between">
                  <span>CGST ({gstBreakup.cgstRate}%)</span>
                  <span className="font-mono font-semibold text-[#2D0A0A]">
                    {formatCurrency(
                      gstBreakup.cgstAmount,
                      resolvedSettings.currencySymbol,
                      true
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>SGST ({gstBreakup.sgstRate}%)</span>
                  <span className="font-mono font-semibold text-[#2D0A0A]">
                    {formatCurrency(
                      gstBreakup.sgstAmount,
                      resolvedSettings.currencySymbol,
                      true
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between font-semibold text-[#590505]">
                  <span>Total GST ({billOrder.gstRate}%)</span>
                  <span className="font-mono">
                    {formatCurrency(
                      billOrder.gstAmount,
                      resolvedSettings.currencySymbol,
                      true
                    )}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between text-xs text-[#6E4B43]">
                <span>GST (0%)</span>
                <span className="font-mono font-semibold text-[#2D0A0A]">
                  {formatCurrency(0, resolvedSettings.currencySymbol, true)}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between border-t-2 border-[#590505]/25 pt-2.5 text-lg font-extrabold text-[#590505]">
              <span>Grand Total</span>
              <span className="font-mono text-xl">
                {formatCurrency(
                  billOrder.total,
                  resolvedSettings.currencySymbol,
                  true
                )}
              </span>
            </div>
          </div>

          {/* UPI Pay Now Button & Inline Dynamic QR Code (configured via VPA in Settings / GSheet AppConfig) */}
          {upiPaymentUri && (
            <div className="rounded-2xl border border-[#D4802A]/45 bg-[#FFF5E8] p-4 sm:p-5">
              <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
                <div className="space-y-2 text-center sm:text-left">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#D4802A]">
                    Instant UPI Payment
                  </p>
                  <h2 className="text-base font-extrabold text-[#590505]">
                    Scan QR or Tap Pay Now
                  </h2>
                  <p className="text-xs text-[#6E4B43]">
                    Amount:{" "}
                    <strong className="font-mono text-[#2D0A0A]">
                      {formatCurrency(
                        billOrder.total,
                        resolvedSettings.currencySymbol,
                        true
                      )}
                    </strong>{" "}
                    • VPA:{" "}
                    <span className="font-mono font-semibold text-[#590505]">
                      {upiVpa}
                    </span>
                  </p>

                  <div className="pt-1 no-print">
                    <a
                      href={upiPaymentUri}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#590505] px-5 py-3 text-sm font-extrabold text-[#FBE5C8] shadow-soft transition-colors hover:bg-[#3B0202] sm:w-auto"
                    >
                      <Smartphone className="h-4 w-4 text-[#D4802A]" />
                      <span>Pay Now</span>
                      <ExternalLink className="h-3.5 w-3.5 opacity-75" />
                    </a>
                  </div>
                </div>

                {inlineQrDataUrl && (
                  <div
                    className="flex shrink-0 flex-col items-center rounded-2xl border border-[#E5D1C1] p-2.5 shadow-soft"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={inlineQrDataUrl}
                      alt={`UPI QR Code for ${formatCurrency(
                        billOrder.total,
                        resolvedSettings.currencySymbol,
                        true
                      )}`}
                      width={148}
                      height={148}
                      className="h-36 w-36 object-contain"
                    />
                    <span
                      className="mt-1 font-mono text-[10px] font-bold uppercase tracking-wider"
                      style={{ color: "#590505" }}
                    >
                      Scan with Any UPI App
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Save Bill / Print PDF placed at bottom of bill right before Marquee & Instagram */}
          <div className="no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#590505] px-5 py-3.5 text-sm font-extrabold text-[#FBE5C8] shadow-soft transition-colors hover:bg-[#3B0202]"
            >
              <Printer className="h-4 w-4 text-[#D4802A]" />
              <span>Save Bill / Print PDF</span>
            </button>
          </div>

          {/* Customer-Facing Scrolling Marquee Footer Strip (above Instagram & Google Review links) */}
          {effectiveMarqueeText && (
            <div
              className="invoice-marquee-wrap relative overflow-hidden rounded-2xl border border-[#D4802A]/45 bg-[#590505] py-2.5 text-[#FBE5C8] shadow-soft"
              aria-label="Cafe announcement"
            >
              <div className="animate-invoice-marquee print:hidden items-center text-xs font-bold tracking-wide sm:text-sm">
                {[0, 1].map((dupIdx) => (
                  <div
                    key={dupIdx}
                    aria-hidden={dupIdx === 1 || undefined}
                    className="flex min-w-full shrink-0 items-center justify-around gap-8 px-4"
                  >
                    <span className="inline-flex shrink-0 items-center gap-2.5">
                      <span className="text-[#D4802A]" aria-hidden="true">
                        ★
                      </span>
                      <span>{effectiveMarqueeText}</span>
                    </span>
                  </div>
                ))}
              </div>
              <p className="hidden px-4 text-center text-xs font-bold text-[#FBE5C8] print:block">
                {effectiveMarqueeText}
              </p>
            </div>
          )}

          {/* Instagram & Google Business Rating / Follow Request (Shortened URLs) */}
          <div className="rounded-2xl border border-[#D4802A]/40 bg-[#FFF5E8] p-4 space-y-3">
            <div className="text-center">
              <p className="text-sm font-extrabold text-[#590505]">
                Loved your Chumuk experience?
              </p>
              <p className="mt-0.5 text-xs text-[#6E4B43]">
                Follow us on Instagram for daily specials &amp; drop us a 5-star review on Google!
              </p>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <a
                href={instagramHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 text-xs font-extrabold text-[#590505] shadow-soft hover:border-[#D4802A] hover:bg-[#FDECD7]/50"
              >
                <span className="inline-flex items-center gap-2">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4 shrink-0 text-[#D4802A]"
                    aria-hidden="true"
                  >
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                  <span>Follow on Instagram</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 opacity-60 no-print" />
              </a>

              <a
                href={googleBusinessHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 text-xs font-extrabold text-[#590505] shadow-soft hover:border-[#0B5C45]/50 hover:bg-[#E8F6EF]/60"
              >
                <span className="inline-flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#0B5C45]" />
                  <span>Rate Us on Google</span>
                  <Star className="h-3.5 w-3.5 fill-[#D4802A] text-[#D4802A]" />
                </span>
                <ExternalLink className="h-3.5 w-3.5 opacity-60 no-print" />
              </a>
            </div>
          </div>

          <p className="text-center font-mono text-[11px] text-[#6E4B43]">
            This is a computer-generated digital bill from{" "}
            {resolvedSettings.cafeName || "Chumuk Cafe"}.
          </p>
        </article>
      )}
    </div>
  );
}
