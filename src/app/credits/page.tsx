"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudCheck,
  CloudOff,
  MessageCircle,
  Minus,
  Plus,
  PlusCircle,
  RefreshCw,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { BusinessClosedNotice } from "@/components/BusinessStatusControls";
import { PaymentMethodCheckboxes } from "@/components/PaymentMethodCheckboxes";
import { useToast } from "@/components/ToastProvider";
import {
  buildWhatsAppCreditMessage,
  buildWhatsAppLink,
  formatCurrency,
  getWhatsAppPreviewRawUrl,
  normalizeWhatsAppNumber,
  roundMoney,
} from "@/lib/format";
import {
  getCachedShortUrl,
  isAlreadySpooShortUrl,
  shortenWithSpooMe,
} from "@/lib/shortener";
import { useCafeStore } from "@/lib/store";
import type { CreditEntry, PaymentMethod } from "@/lib/types";

interface CustomerCreditGroup {
  customerKey: string;
  creditCustomerId: string;
  customerName: string;
  whatsappNumber: string;
  entries: CreditEntry[];
  totalDue: number;
  totalItemUnits: number;
  latestCreatedAt: string;
}

function formatDayDateTimeLabel(isoString?: string, fallbackDate = ""): string {
  if (!isoString) return fallbackDate;
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return fallbackDate || isoString;
  return d.toLocaleString("en-IN", {
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export default function UnpaidCreditsPage() {
  const {
    hydrated,
    businessOpen,
    unpaidCredits,
    settings,
    liveSyncStatus,
    syncNow,
    updateCreditEntryItemQty,
    deleteCreditEntry,
    clearCustomerCredits,
  } = useCafeStore();
  const { showToast } = useToast();

  const [searchQuery, setSearchQuery] = useState("");
  const [expandedCustomerKey, setExpandedCustomerKey] = useState<string | null>(
    null
  );
  const [clearModalGroup, setClearModalGroup] =
    useState<CustomerCreditGroup | null>(null);
  const [logToSales, setLogToSales] = useState(true);
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>("UPI");

  const rawPreviewUrl = useMemo(
    () => getWhatsAppPreviewRawUrl(settings),
    [settings]
  );
  const cachedPreviewUrl = getCachedShortUrl(rawPreviewUrl);
  const [shortPreviewByRaw, setShortPreviewByRaw] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    if (!hydrated || isAlreadySpooShortUrl(cachedPreviewUrl)) return;
    let cancelled = false;
    void shortenWithSpooMe(rawPreviewUrl, settings).then((short) => {
      if (!cancelled && short && short !== rawPreviewUrl) {
        setShortPreviewByRaw((prev) => ({ ...prev, [rawPreviewUrl]: short }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [hydrated, rawPreviewUrl, cachedPreviewUrl, settings]);

  const activeShortPreview =
    shortPreviewByRaw[rawPreviewUrl] || cachedPreviewUrl || "";
  const [isClearing, setIsClearing] = useState(false);

  const isStoreClosed = hydrated && !businessOpen;

  const customerGroups = useMemo<CustomerCreditGroup[]>(() => {
    const map = new Map<string, CustomerCreditGroup>();
    // Sort entries chronologically inside each customer card (Day 1 -> Day 2 -> Day 3)
    const chrono = [...unpaidCredits].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    );

    for (const entry of chrono) {
      const normalizedPhone = normalizeWhatsAppNumber(
        entry.whatsappNumber,
        settings.defaultCountryCode
      );
      const key =
        normalizedPhone ||
        `name:${entry.customerName.trim().toLowerCase() || entry.id}`;

      const existing = map.get(key);
      const entryUnits = entry.items.reduce((s, it) => s + it.quantity, 0);

      if (!existing) {
        map.set(key, {
          customerKey: key,
          creditCustomerId: entry.creditCustomerId || "CHMK-UC-001",
          customerName: entry.customerName || "Customer",
          whatsappNumber: entry.whatsappNumber,
          entries: [entry],
          totalDue: roundMoney(entry.total),
          totalItemUnits: entryUnits,
          latestCreatedAt: entry.createdAt,
        });
      } else {
        existing.entries.push(entry);
        if (entry.creditCustomerId && existing.creditCustomerId === "CHMK-UC-001") {
          existing.creditCustomerId = entry.creditCustomerId;
        }
        existing.customerName = entry.customerName || existing.customerName;
        existing.whatsappNumber =
          entry.whatsappNumber || existing.whatsappNumber;
        existing.totalDue = roundMoney(existing.totalDue + entry.total);
        existing.totalItemUnits += entryUnits;
        if (entry.createdAt > existing.latestCreatedAt) {
          existing.latestCreatedAt = entry.createdAt;
        }
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      b.latestCreatedAt.localeCompare(a.latestCreatedAt)
    );
  }, [settings.defaultCountryCode, unpaidCredits]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customerGroups;
    return customerGroups.filter(
      (g) =>
        g.creditCustomerId.toLowerCase().includes(q) ||
        g.customerName.toLowerCase().includes(q) ||
        g.whatsappNumber.toLowerCase().includes(q) ||
        g.entries.some(
          (e) =>
            e.orderNumber.toLowerCase().includes(q) ||
            e.items.some((i) => i.name.toLowerCase().includes(q))
        )
    );
  }, [customerGroups, searchQuery]);

  const grandTotalDue = useMemo(
    () =>
      roundMoney(
        customerGroups.reduce((sum, g) => sum + g.totalDue, 0)
      ),
    [customerGroups]
  );

  const handleOpenClearModal = (group: CustomerCreditGroup) => {
    if (isStoreClosed) return;
    setClearModalGroup(group);
    setLogToSales(true);
    setSettleMethod("UPI");
  };

  const handleConfirmCleared = async () => {
    if (!clearModalGroup || isStoreClosed || isClearing) return;
    setIsClearing(true);
    try {
      const targetGroup = clearModalGroup;
      await clearCustomerCredits(
        targetGroup.entries.map((e) => e.id),
        {
          logToSalesLedger: logToSales,
          paymentMethod: settleMethod,
          customerName: targetGroup.customerName,
          whatsappNumber: targetGroup.whatsappNumber,
        }
      );
      if (expandedCustomerKey === targetGroup.customerKey) {
        setExpandedCustomerKey(null);
      }
      setClearModalGroup(null);
      showToast(`Cleared ${targetGroup.customerName}'s credit account`, {
        detail: `${formatCurrency(
          targetGroup.totalDue,
          settings.currencySymbol,
          true
        )}${logToSales ? ` • Recorded in Sales (${settleMethod})` : ""}`,
        tone: "success",
      });
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#D4802A]">
            Pay-Later Ledger
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#590505]">
            Unpaid Credits
          </h1>
          <p className="mt-0.5 text-xs text-[#6E4B43]">
            Never resets automatically (kept across 12:00 AM &amp; month-end) • Only removed when manually deleted or cleared
          </p>
        </div>

        <div className="flex items-center gap-2">
          {settings.googleScriptUrl && (
            <button
              type="button"
              onClick={async () => {
                if (isStoreClosed) {
                  showToast("Business is closed — open Business to resume live sync", {
                    tone: "info",
                  });
                  return;
                }
                const ok = await syncNow({ force: true });
                showToast(
                  ok
                    ? "Unpaid Credits synced with Google Sheets"
                    : "Sync failed — check Google Sheet connection",
                  { tone: ok ? "success" : "error" }
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3 py-2 text-xs font-bold text-[#590505] hover:bg-[#F8ECE2]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  !isStoreClosed && liveSyncStatus.state === "syncing"
                    ? "animate-spin"
                    : ""
                }`}
              />
              <span>
                {isStoreClosed || liveSyncStatus.state === "paused"
                  ? "Paused (Closed)"
                  : liveSyncStatus.state === "syncing"
                  ? "Syncing..."
                  : liveSyncStatus.lastSyncedAt
                  ? `Synced ${liveSyncStatus.lastSyncedAt}`
                  : "Live Sync"}
              </span>
            </button>
          )}
          <Link
            href="/new-order"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#590505] px-4 py-2.5 text-xs font-extrabold text-[#FBE5C8] shadow-soft hover:bg-[#3B0202]"
          >
            <PlusCircle className="h-4 w-4 text-[#D4802A]" />
            <span>New Order</span>
          </Link>
        </div>
      </div>

      {/* Business Closed Notice */}
      {isStoreClosed && (
        <BusinessClosedNotice
          title="Credit Edits Paused (Business Closed)"
          description="You can view balances and send WhatsApp statements anytime. Adjusting items, deleting days, and clearing accounts resume once Business is Open."
        />
      )}

      {/* Outdated Apps Script banner */}
      {settings.googleScriptUrl &&
        liveSyncStatus.state === "synced" &&
        (!liveSyncStatus.syncVersion || liveSyncStatus.syncVersion < 9) && (
          <div className="animate-scene-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4802A]/50 bg-[#FFF5E8] p-3.5 text-xs text-[#590505]">
            <div>
              <p className="font-extrabold">
                Redeploy Code.gs (Sync v9) to sync Unpaid Credits &amp; settings across devices
              </p>
              <p className="mt-0.5 text-[#6E4B43]">
                Open Settings → Copy Code.gs Script, paste into Apps Script, then click Deploy → Manage deployments → Edit → New version → Deploy.
              </p>
            </div>
            <Link
              href="/settings"
              className="rounded-lg bg-[#590505] px-3 py-1.5 font-bold text-[#FBE5C8] hover:bg-[#3B0202]"
            >
              Open Settings
            </Link>
          </div>
        )}

      {/* Summary Banner */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-4 shadow-soft flex items-center justify-between">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#6E4B43]">
              Customers with Credit
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-[#590505]">
              {hydrated ? customerGroups.length : 0}
            </p>
          </div>
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FDECD7] text-[#590505]">
            <Wallet className="h-5 w-5 text-[#D4802A]" />
          </span>
        </div>

        <div className="rounded-2xl border border-[#590505] bg-[#3B0202] p-4 text-[#FBE5C8] shadow-soft flex items-center justify-between">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#D4802A]">
              Total Unpaid Balance
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-[#FBE5C8]">
              {hydrated
                ? formatCurrency(grandTotalDue, settings.currencySymbol, true)
                : `${settings.currencySymbol}0.00`}
            </p>
          </div>
          <span className="rounded-full border border-[#D4802A]/40 bg-[#590505] px-3 py-1 font-mono text-xs font-bold text-[#FBE5C8]">
            {hydrated ? unpaidCredits.length : 0} Entries
          </span>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E4B43]" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search unpaid customer by name, WhatsApp number, order #, or item..."
          aria-label="Search unpaid credit customers"
          className="w-full rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] py-3 pl-11 pr-4 text-sm font-medium text-[#2D0A0A] placeholder:text-[#96736A] shadow-soft focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
        />
      </div>

      {/* Customer Credit Cards */}
      {filteredGroups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E5D1C1] bg-[#FFF9F2] p-8 text-center">
          <Wallet className="mx-auto h-8 w-8 text-[#D4802A]" />
          <p className="mt-2 text-sm font-bold text-[#2D0A0A]">
            {searchQuery.trim()
              ? "No unpaid credit customer matches that search."
              : "No unpaid credit customers right now."}
          </p>
          <p className="mt-1 text-xs text-[#6E4B43]">
            Tick &ldquo;Unpaid (Customer Credit / Pay Later)&rdquo; when taking an order to log credit here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredGroups.map((group) => {
            const isExpanded = expandedCustomerKey === group.customerKey;
            const waText = buildWhatsAppCreditMessage(
              group.customerName,
              group.whatsappNumber,
              group.entries,
              settings,
              activeShortPreview
            );
            const waUrl = buildWhatsAppLink(
              group.whatsappNumber,
              waText,
              settings.defaultCountryCode
            );

            return (
              <div
                key={group.customerKey}
                className={`overflow-hidden rounded-2xl border bg-[#FFF9F2] transition-[border-color,box-shadow] duration-200 ${
                  isExpanded
                    ? "border-[#590505]/70 shadow-glass"
                    : "border-[#E5D1C1] shadow-soft"
                }`}
              >
                {/* Customer Card Header (Tap to Expand) */}
                <button
                  type="button"
                  onClick={() =>
                    setExpandedCustomerKey((curr) =>
                      curr === group.customerKey ? null : group.customerKey
                    )
                  }
                  aria-expanded={isExpanded}
                  className={`no-press-scale flex w-full items-center justify-between gap-3 p-4 text-left transition-colors duration-200 ${
                    isExpanded
                      ? "bg-[#FAF2EA]"
                      : "bg-[#FFF9F2] hover:bg-[#FAF2EA]"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-[#590505]/30 bg-[#590505] px-2 py-0.5 font-mono text-[10px] font-bold text-[#FBE5C8]">
                        {group.creditCustomerId}
                      </span>
                      <h2 className="text-base font-extrabold text-[#590505] truncate">
                        {group.customerName}
                      </h2>
                      <span className="rounded-full border border-[#D4802A]/50 bg-[#FDECD7] px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-[#590505]">
                        {group.entries.length}{" "}
                        {group.entries.length === 1 ? "visit" : "visits"}
                      </span>
                    </div>
                    <p className="font-mono text-xs text-[#6E4B43]">
                      WA: {group.whatsappNumber || "Not set"} •{" "}
                      {group.totalItemUnits}{" "}
                      {group.totalItemUnits === 1 ? "item" : "items"}
                    </p>
                    <p className="text-[11px] text-[#6E4B43]">
                      Latest: {formatDayDateTimeLabel(group.latestCreatedAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="font-mono text-lg font-extrabold text-[#B91C1C]">
                        {formatCurrency(
                          group.totalDue,
                          settings.currencySymbol,
                          true
                        )}
                      </p>
                      <p className="text-[11px] font-semibold text-[#6E4B43]">
                        {isExpanded ? "Hide days" : "Tap for breakdown"}
                      </p>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="h-5 w-5 text-[#590505]" />
                    ) : (
                      <ChevronDown className="h-5 w-5 text-[#6E4B43]" />
                    )}
                  </div>
                </button>

                {/* Expanded Multi-Day / Time Credit Breakdown with + / - and Delete Day */}
                <div
                  aria-hidden={!isExpanded}
                  inert={!isExpanded ? true : undefined}
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isExpanded
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="space-y-3 border-t border-[#E5D1C1] bg-[#FAF2EA] p-4">
                      <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#6E4B43]">
                        Date, Day &amp; Time Credit History (Adjust +/- or Remove Any Paid Day)
                      </p>

                      {group.entries.map((entry, idx) => (
                        <div
                          key={entry.id}
                          className="rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-3.5 space-y-2.5 shadow-soft"
                        >
                          {/* Date / Day / Time + Delete Day button */}
                          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E5D1C1]/80 pb-2.5">
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#FDECD7] px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-[#590505]">
                                  <CalendarClock className="h-3 w-3 text-[#D4802A]" />
                                  Day Entry #{idx + 1}
                                </span>
                                <span className="font-mono text-xs font-bold text-[#6E4B43]">
                                  Order {entry.orderNumber}
                                </span>
                                {settings.googleScriptUrl && (
                                  <span
                                    title={
                                      entry.sheetSyncStatus === "synced"
                                        ? "Synced to UnpaidCredits Sheet"
                                        : entry.sheetSyncError || "Syncing..."
                                    }
                                    className="inline-flex items-center gap-1 text-[10px] font-bold"
                                  >
                                    {entry.sheetSyncStatus === "synced" ? (
                                      <CloudCheck className="h-3.5 w-3.5 text-[#0B5C45]" />
                                    ) : entry.sheetSyncStatus === "failed" ? (
                                      <CloudOff className="h-3.5 w-3.5 text-[#B91C1C]" />
                                    ) : (
                                      <RefreshCw className="h-3 w-3 animate-spin text-[#D4802A]" />
                                    )}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-extrabold text-[#2D0A0A]">
                                {formatDayDateTimeLabel(
                                  entry.createdAt,
                                  entry.businessDate
                                )}
                              </p>
                              {entry.notes?.trim() && (
                                <p className="mt-1 inline-block rounded-lg border border-[#D4802A]/40 bg-[#FDECD7]/70 px-2 py-0.5 text-[11px] font-medium text-[#590505]">
                                  Note: {entry.notes.trim()}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-extrabold text-[#590505]">
                                {formatCurrency(
                                  entry.total,
                                  settings.currencySymbol,
                                  true
                                )}
                              </span>
                              <button
                                type="button"
                                disabled={isStoreClosed}
                                onClick={() => {
                                  if (isStoreClosed) return;
                                  deleteCreditEntry(entry.id);
                                  showToast(
                                    `Removed day entry ${entry.orderNumber}`,
                                    {
                                      detail: `${group.customerName}'s balance recalculated & synced`,
                                      tone: "info",
                                    }
                                  );
                                }}
                                aria-label={`Delete credit entry ${entry.orderNumber}`}
                                title="Delete this day's credit (repaid)"
                                className="inline-flex items-center gap-1 rounded-xl border border-[#EF4444]/35 bg-[#FEE2E2]/80 px-2.5 py-1.5 text-[11px] font-extrabold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Delete Day</span>
                              </button>
                            </div>
                          </div>

                          {/* Items with + / - recalculation */}
                          <div className="space-y-1.5">
                            {entry.items.map((item) => {
                              const lineTotal = roundMoney(
                                item.unitPrice * item.quantity
                              );
                              return (
                                <div
                                  key={item.menuItemId}
                                  className="flex items-center justify-between gap-2 rounded-xl border border-[#E5D1C1]/80 bg-[#FBEADB]/45 px-3 py-2"
                                >
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-bold text-[#2D0A0A] truncate">
                                      {item.name}
                                    </p>
                                    <p className="font-mono text-xs text-[#6E4B43]">
                                      {formatCurrency(
                                        item.unitPrice,
                                        settings.currencySymbol
                                      )}{" "}
                                      × {item.quantity} ={" "}
                                      <span className="font-bold text-[#590505]">
                                        {formatCurrency(
                                          lineTotal,
                                          settings.currencySymbol,
                                          true
                                        )}
                                      </span>
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={isStoreClosed}
                                      onClick={() => {
                                        if (isStoreClosed) return;
                                        const nextQty = item.quantity - 1;
                                        updateCreditEntryItemQty(
                                          entry.id,
                                          item.menuItemId,
                                          -1
                                        );
                                        showToast(
                                          nextQty <= 0
                                            ? `Removed ${item.name} & updated credit`
                                            : `${item.name} × ${nextQty} (recalculated)`,
                                          { tone: "info" }
                                        );
                                      }}
                                      aria-label={`Decrease ${item.name} in credit ${entry.orderNumber}`}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5D1C1] bg-[#FFF9F2] text-[#590505] hover:bg-[#F2DFCF] disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                      <Minus className="h-3.5 w-3.5" />
                                    </button>
                                    <span className="min-w-6 text-center font-mono text-xs font-extrabold text-[#2D0A0A]">
                                      {item.quantity}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={isStoreClosed}
                                      onClick={() => {
                                        if (isStoreClosed) return;
                                        updateCreditEntryItemQty(
                                          entry.id,
                                          item.menuItemId,
                                          1
                                        );
                                        showToast(
                                          `${item.name} × ${item.quantity + 1} (recalculated)`,
                                          { tone: "info" }
                                        );
                                      }}
                                      aria-label={`Increase ${item.name} in credit ${entry.orderNumber}`}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#590505] text-[#FBE5C8] hover:bg-[#3B0202] disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {entry.gstAmount > 0 && (
                            <p className="text-right font-mono text-[11px] text-[#6E4B43]">
                              Includes GST ({entry.gstRate}%):{" "}
                              {formatCurrency(
                                entry.gstAmount,
                                settings.currencySymbol,
                                true
                              )}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Customer Card Footer: Send via WhatsApp + Cleared */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E5D1C1] bg-[#FFF9F2] px-4 py-3">
                  <span className="text-xs font-bold text-[#6E4B43]">
                    Remaining Total:{" "}
                    <strong className="font-mono text-sm text-[#590505]">
                      {formatCurrency(
                        group.totalDue,
                        settings.currencySymbol,
                        true
                      )}
                    </strong>
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#25D366]/45 bg-[#25D366]/15 px-3.5 py-2.5 text-xs font-extrabold text-[#0B5C45] transition-colors hover:bg-[#25D366]/25"
                      >
                        <MessageCircle className="h-4 w-4 text-[#0B5C45]" />
                        <span>Send via WhatsApp</span>
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={isStoreClosed}
                      onClick={() => handleOpenClearModal(group)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B5C45] px-4 py-2.5 text-xs font-extrabold text-[#FBE5C8] shadow-soft transition-colors hover:bg-[#084433] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <CheckCircle2 className="h-4 w-4 text-[#6EE7B7]" />
                      <span>Cleared</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation Popup for Clearing Customer Credit Account */}
      {clearModalGroup &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B0202]/65 p-4 backdrop-blur-sm animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            aria-label="Mark Customer Credit Cleared"
          >
            <div className="w-full max-w-md rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-2xl animate-modal-pop space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#D4802A]">
                    Settle Unpaid Credit
                  </p>
                  <h2 className="text-lg font-extrabold text-[#590505]">
                    Mark {clearModalGroup.customerName} as Cleared?
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6E4B43]">
                    This clears all {clearModalGroup.entries.length}{" "}
                    {clearModalGroup.entries.length === 1 ? "entry" : "entries"} totaling{" "}
                    <strong className="font-mono text-[#590505]">
                      {formatCurrency(
                        clearModalGroup.totalDue,
                        settings.currencySymbol,
                        true
                      )}
                    </strong>{" "}
                    in the app and updates Google Sheets (<code>UnpaidCredits</code>).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setClearModalGroup(null)}
                  aria-label="Close modal"
                  className="rounded-xl p-1.5 text-[#6E4B43] hover:bg-[#FBEADB] hover:text-[#590505]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3 rounded-2xl border border-[#E5D1C1] bg-[#FBEADB]/60 p-3.5">
                <label
                  htmlFor="credit-log-sales"
                  className="flex cursor-pointer items-start gap-2.5 text-xs font-bold text-[#2D0A0A] select-none"
                >
                  <input
                    id="credit-log-sales"
                    type="checkbox"
                    checked={logToSales}
                    onChange={(e) => setLogToSales(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded accent-[#0B5C45]"
                  />
                  <span>
                    Also record collected{" "}
                    {formatCurrency(
                      clearModalGroup.totalDue,
                      settings.currencySymbol,
                      true
                    )}{" "}
                    into Today&apos;s Sales Ledger &amp; Revenue
                  </span>
                </label>

                {logToSales && (
                  <div className="pt-1">
                    <p className="mb-1.5 text-[11px] font-bold text-[#6E4B43]">
                      Payment Received Via
                    </p>
                    <PaymentMethodCheckboxes
                      value={settleMethod}
                      onChange={setSettleMethod}
                      namePrefix="clear-credit-payment"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isClearing}
                  onClick={() => setClearModalGroup(null)}
                  className="rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-4 py-2.5 text-xs font-bold text-[#590505] hover:bg-[#FBEADB]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isClearing}
                  onClick={() => void handleConfirmCleared()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0B5C45] px-4 py-2.5 text-xs font-extrabold text-[#FBE5C8] shadow-soft hover:bg-[#084433] disabled:opacity-50"
                >
                  {isClearing ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#6EE7B7]" />
                  )}
                  <span>{isClearing ? "Clearing..." : "Confirm Cleared"}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
