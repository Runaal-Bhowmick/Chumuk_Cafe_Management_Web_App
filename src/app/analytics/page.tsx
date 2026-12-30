"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Calendar,
  Cloud,
  Database,
  RefreshCw,
} from "lucide-react";
import { formatCurrency, parseSheetTimestamp, roundMoney } from "@/lib/format";
import { useCafeStore } from "@/lib/store";
import type { AnalyticsPeriod, SheetLedgerRow } from "@/lib/types";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { useToast } from "@/components/ToastProvider";

interface NormalizedTxn {
  orderNumber: string;
  timestamp: Date;
  paymentMethod: string;
  subtotal: number;
  gst: number;
  total: number;
}

interface ChartBucket {
  key: string;
  label: string;
  revenue: number;
  orders: number;
  gst: number;
}

const PERIOD_TABS: Array<{ key: AnalyticsPeriod; label: string }> = [
  { key: "daily", label: "Daily" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
  { key: "yearly", label: "Yearly" },
];

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function startOfLocalWeek(d: Date): Date {
  const day = d.getDay(); // 0=Sun..6=Sat
  const diffToMon = (day + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - diffToMon);
}

function buildBuckets(
  txns: NormalizedTxn[],
  period: AnalyticsPeriod,
  referenceMs: number
): ChartBucket[] {
  if (!referenceMs) return [];
  const now = new Date(referenceMs);
  const buckets: ChartBucket[] = [];
  const map = new Map<string, ChartBucket>();

  if (period === "daily") {
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
      });
      const bucket = { key, label, revenue: 0, orders: 0, gst: 0 };
      buckets.push(bucket);
      map.set(key, bucket);
    }
    for (const t of txns) {
      const d = startOfLocalDay(t.timestamp);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
      const b = map.get(key);
      if (b) {
        b.revenue = roundMoney(b.revenue + t.total);
        b.gst = roundMoney(b.gst + t.gst);
        b.orders += 1;
      }
    }
    return buckets;
  }

  if (period === "weekly") {
    const currentWeek = startOfLocalWeek(now);
    for (let i = 7; i >= 0; i--) {
      const w = new Date(
        currentWeek.getFullYear(),
        currentWeek.getMonth(),
        currentWeek.getDate() - i * 7
      );
      const key = `${w.getFullYear()}-${String(w.getMonth() + 1).padStart(2, "0")}-${String(
        w.getDate()
      ).padStart(2, "0")}`;
      const label = w.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
      });
      const bucket = { key, label, revenue: 0, orders: 0, gst: 0 };
      buckets.push(bucket);
      map.set(key, bucket);
    }
    for (const t of txns) {
      const w = startOfLocalWeek(t.timestamp);
      const key = `${w.getFullYear()}-${String(w.getMonth() + 1).padStart(2, "0")}-${String(
        w.getDate()
      ).padStart(2, "0")}`;
      const b = map.get(key);
      if (b) {
        b.revenue = roundMoney(b.revenue + t.total);
        b.gst = roundMoney(b.gst + t.gst);
        b.orders += 1;
      }
    }
    return buckets;
  }

  if (period === "monthly") {
    for (let i = 11; i >= 0; i--) {
      const m = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`;
      const label = m.toLocaleDateString("en-IN", {
        month: "short",
        year: "2-digit",
      });
      const bucket = { key, label, revenue: 0, orders: 0, gst: 0 };
      buckets.push(bucket);
      map.set(key, bucket);
    }
    for (const t of txns) {
      const key = `${t.timestamp.getFullYear()}-${String(
        t.timestamp.getMonth() + 1
      ).padStart(2, "0")}`;
      const b = map.get(key);
      if (b) {
        b.revenue = roundMoney(b.revenue + t.total);
        b.gst = roundMoney(b.gst + t.gst);
        b.orders += 1;
      }
    }
    return buckets;
  }

  // Yearly
  const currentYear = now.getFullYear();
  const years = new Set<number>([currentYear - 2, currentYear - 1, currentYear]);
  for (const t of txns) {
    years.add(t.timestamp.getFullYear());
  }
  const sortedYears = Array.from(years).sort((a, b) => a - b);
  for (const y of sortedYears) {
    const key = String(y);
    const bucket = { key, label: key, revenue: 0, orders: 0, gst: 0 };
    buckets.push(bucket);
    map.set(key, bucket);
  }
  for (const t of txns) {
    const key = String(t.timestamp.getFullYear());
    const b = map.get(key);
    if (b) {
      b.revenue = roundMoney(b.revenue + t.total);
      b.gst = roundMoney(b.gst + t.gst);
      b.orders += 1;
    }
  }
  return buckets;
}

export default function AnalyticsPage() {
  const {
    hydrated,
    mountedAtMs,
    completedOrders,
    archivedOrders,
    settings,
    fetchSheetLedger,
    fetchArchiveLedger,
    todayRevenue,
  } = useCafeStore();
  const { showToast } = useToast();

  const [period, setPeriod] = useState<AnalyticsPeriod>("daily");
  const [workbook1Rows, setWorkbook1Rows] = useState<SheetLedgerRow[] | null>(
    null
  );
  const [workbook2Rows, setWorkbook2Rows] = useState<SheetLedgerRow[] | null>(
    null
  );
  const [needsWorkbook2, setNeedsWorkbook2] = useState(false);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [sheetMessage, setSheetMessage] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("");

  const isArchiveView = period === "monthly" || period === "yearly";

  const loadFromSheet = useCallback(async () => {
    if (!settings.googleScriptUrl.trim()) {
      setWorkbook1Rows(null);
      setWorkbook2Rows(null);
      setSheetMessage("");
      return;
    }
    setLoadingSheet(true);
    setSheetMessage("");
    try {
      const [wb1Res, wb2Res] = await Promise.all([
        fetchSheetLedger(),
        fetchArchiveLedger(),
      ]);

      if (wb1Res.ok) {
        setWorkbook1Rows(wb1Res.rows);
      }
      if (wb2Res.ok) {
        setWorkbook2Rows(wb2Res.rows);
        setNeedsWorkbook2(Boolean(wb2Res.needsArchiveWorkbook));
      }

      if (wb1Res.ok || wb2Res.ok) {
        setLastSyncedAt(
          new Date().toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          })
        );
      }
      if (!wb1Res.ok && !isArchiveView) {
        setSheetMessage(
          wb1Res.error || "Using internal cache (Workbook 1 unreachable)."
        );
        showToast("Workbook 1 unreachable — using cache", { tone: "error" });
      } else if (!wb2Res.ok && isArchiveView) {
        setSheetMessage(
          wb2Res.error || "Could not reach Workbook 2 Archive."
        );
        showToast("Could not reach Workbook 2 Archive", { tone: "error" });
      } else {
        showToast("Analytics refreshed from Google Sheets");
      }
    } finally {
      setLoadingSheet(false);
    }
  }, [
    fetchArchiveLedger,
    fetchSheetLedger,
    isArchiveView,
    settings.googleScriptUrl,
    showToast,
  ]);

  useEffect(() => {
    const url = settings.googleScriptUrl.trim();
    if (!url) return;
    let active = true;
    Promise.all([fetchSheetLedger(), fetchArchiveLedger()])
      .then(([wb1Res, wb2Res]) => {
        if (!active) return;
        if (wb1Res.ok) {
          setWorkbook1Rows(wb1Res.rows);
        }
        if (wb2Res.ok) {
          setWorkbook2Rows(wb2Res.rows);
          setNeedsWorkbook2(Boolean(wb2Res.needsArchiveWorkbook));
        }
        if (wb1Res.ok || wb2Res.ok) {
          setSheetMessage("");
          setLastSyncedAt(
            new Date().toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
            })
          );
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [fetchArchiveLedger, fetchSheetLedger, settings.googleScriptUrl]);

  // Daily/Weekly come strictly from Workbook 1 (+ current month cache);
  // Monthly/Yearly come strictly from Workbook 2.
  const mergedTxns = useMemo<NormalizedTxn[]>(() => {
    const byOrder = new Map<string, NormalizedTxn>();

    if (isArchiveView) {
      if (workbook2Rows) {
        for (const row of workbook2Rows) {
          const dt = parseSheetTimestamp(row.timestamp);
          if (Number.isNaN(dt.getTime())) continue;
          const key = row.orderNumber || `${row.timestamp}-${row.total}`;
          byOrder.set(key, {
            orderNumber: row.orderNumber,
            timestamp: dt,
            paymentMethod: row.paymentMethod || "UPI",
            subtotal: Number(row.subtotal) || 0,
            gst: Number(row.gst) || 0,
            total: Number(row.total) || 0,
          });
        }
      }
      return Array.from(byOrder.values()).sort(
        (a, b) => b.timestamp.getTime() - a.timestamp.getTime()
      );
    }

    if (workbook1Rows) {
      for (const row of workbook1Rows) {
        const dt = parseSheetTimestamp(row.timestamp);
        if (Number.isNaN(dt.getTime())) continue;
        const key = row.orderNumber || `${row.timestamp}-${row.total}`;
        byOrder.set(key, {
          orderNumber: row.orderNumber,
          timestamp: dt,
          paymentMethod: row.paymentMethod || "UPI",
          subtotal: Number(row.subtotal) || 0,
          gst: Number(row.gst) || 0,
          total: Number(row.total) || 0,
        });
      }
    }

    for (const o of [...archivedOrders, ...completedOrders]) {
      const dt = new Date(o.completedAt || o.createdAt);
      if (Number.isNaN(dt.getTime())) continue;
      const key = o.orderNumber || o.id;
      if (!byOrder.has(key)) {
        byOrder.set(key, {
          orderNumber: o.orderNumber,
          timestamp: dt,
          paymentMethod: o.paymentMethod,
          subtotal: o.subtotal,
          gst: o.gstAmount,
          total: o.total,
        });
      }
    }

    return Array.from(byOrder.values()).sort(
      (a, b) => b.timestamp.getTime() - a.timestamp.getTime()
    );
  }, [
    archivedOrders,
    completedOrders,
    isArchiveView,
    workbook1Rows,
    workbook2Rows,
  ]);

  const buckets = useMemo(
    () => (hydrated ? buildBuckets(mergedTxns, period, mountedAtMs) : []),
    [hydrated, mergedTxns, mountedAtMs, period]
  );

  const maxBucketRevenue = useMemo(
    () => Math.max(1, ...buckets.map((b) => b.revenue)),
    [buckets]
  );

  const periodTotals = useMemo(() => {
    const revenue = roundMoney(buckets.reduce((s, b) => s + b.revenue, 0));
    const orders = buckets.reduce((s, b) => s + b.orders, 0);
    const gst = roundMoney(buckets.reduce((s, b) => s + b.gst, 0));
    const avg = orders > 0 ? roundMoney(revenue / orders) : 0;
    return { revenue, orders, gst, avg };
  }, [buckets]);

  const currentBucket = buckets[buckets.length - 1];

  const paymentSplit = useMemo(() => {
    const counts = { UPI: 0, Cash: 0, Both: 0 };
    const totals = { UPI: 0, Cash: 0, Both: 0 };
    for (const t of mergedTxns) {
      if (t.paymentMethod === "UPI") {
        counts.UPI += 1;
        totals.UPI = roundMoney(totals.UPI + t.total);
      } else if (t.paymentMethod === "Cash") {
        counts.Cash += 1;
        totals.Cash = roundMoney(totals.Cash + t.total);
      } else {
        counts.Both += 1;
        totals.Both = roundMoney(totals.Both + t.total);
      }
    }
    return { counts, totals };
  }, [mergedTxns]);

  const allTimeRevenue = useMemo(
    () => roundMoney(mergedTxns.reduce((s, t) => s + t.total, 0)),
    [mergedTxns]
  );

  return (
    <div className="space-y-6">
      {/* Header & Data Source Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#D4802A]">
            Sales Analytics
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#590505]">
            Revenue &amp; Performance
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D1C1] bg-[#FFF9F2] px-3 py-1.5 font-mono text-[11px] font-bold text-[#590505]">
            {isArchiveView ? (
              workbook2Rows ? (
                <>
                  <Cloud className="h-3.5 w-3.5 text-[#10B981]" />
                  <span>
                    Workbook 2 Archive{lastSyncedAt ? ` (${lastSyncedAt})` : ""}
                  </span>
                </>
              ) : (
                <>
                  <Database className="h-3.5 w-3.5 text-[#D4802A]" />
                  <span>Workbook 2 (Not Connected)</span>
                </>
              )
            ) : workbook1Rows ? (
              <>
                <Cloud className="h-3.5 w-3.5 text-[#10B981]" />
                <span>
                  Workbook 1 + Cache{lastSyncedAt ? ` (${lastSyncedAt})` : ""}
                </span>
              </>
            ) : (
              <>
                <Database className="h-3.5 w-3.5 text-[#D4802A]" />
                <span>
                  Internal Cache (
                  <AnimatedNumber value={mergedTxns.length} suffix=" orders" />)
                </span>
              </>
            )}
          </span>

          {settings.googleScriptUrl ? (
            <button
              type="button"
              disabled={loadingSheet}
              onClick={loadFromSheet}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#590505] px-3.5 py-2 text-xs font-extrabold text-[#FBE5C8] hover:bg-[#3B0202] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingSheet ? "animate-spin" : ""}`}
              />
              <span>Fetch Sheet Data</span>
            </button>
          ) : (
            <Link
              href="/settings"
              className="rounded-xl border border-[#D4802A] bg-[#FDECD7] px-3.5 py-2 text-xs font-bold text-[#590505]"
            >
              Connect Google Sheet
            </Link>
          )}
        </div>
      </div>

      {isArchiveView && needsWorkbook2 && (
        <p className="rounded-xl border border-[#D4802A]/50 bg-[#FDECD7] px-4 py-2.5 text-xs font-semibold text-[#590505]">
          Add your <strong>Workbook 2 (Archive Sheet)</strong> URL or ID in{" "}
          <Link href="/settings" className="underline font-bold">
            Settings
          </Link>{" "}
          to view Monthly and Yearly archive analytics.
        </p>
      )}

      {isArchiveView &&
        !needsWorkbook2 &&
        workbook2Rows &&
        workbook2Rows.length === 0 && (
          <p className="rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-4 py-2.5 text-xs font-medium text-[#6E4B43]">
            Workbook 2 currently has 0 archived orders. Completed sales from the
            current month move to Workbook 2 automatically when the month ends.
          </p>
        )}

      {sheetMessage && (
        <p className="rounded-xl border border-[#F59E0B]/40 bg-[#FDECD7] px-4 py-2.5 text-xs font-semibold text-[#92400E]">
          {sheetMessage}
        </p>
      )}

      {/* Period Toggle: Daily / Weekly / Monthly / Yearly */}
      <div
        className="grid grid-cols-4 gap-2 rounded-2xl border border-[#E5D1C1] bg-[#F2DFCF] p-1.5"
        role="tablist"
        aria-label="Analytics Timeframe"
      >
        {PERIOD_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={period === tab.key}
            onClick={() => setPeriod(tab.key)}
            className={`rounded-xl py-2.5 text-xs font-extrabold transition-all sm:text-sm ${
              period === tab.key
                ? "bg-[#590505] text-[#FBE5C8] shadow-soft"
                : "text-[#6E4B43] hover:text-[#2D0A0A]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Period Content Scene (animated on Daily/Weekly/Monthly/Yearly switch) */}
      <div key={period} className="animate-scene-enter space-y-6">
      {/* KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#590505] bg-[#3B0202] p-4 text-[#FBE5C8] shadow-soft">
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#D4802A]">
            Today&apos;s Running Total
          </p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-[#FBE5C8]">
            <AnimatedNumber
              value={todayRevenue}
              mode="currency"
              currencySymbol={settings.currencySymbol}
              alwaysShowDecimals
            />
          </p>
          <p className="mt-1 text-xs text-[#FBE5C8]/80">
            Current{" "}
            {period === "daily"
              ? "Day"
              : period === "weekly"
              ? "Week"
              : period === "monthly"
              ? "Month"
              : "Year"}
            :{" "}
            <strong className="font-mono text-[#D4802A]">
              <AnimatedNumber
                value={currentBucket?.revenue || 0}
                mode="currency"
                currencySymbol={settings.currencySymbol}
                alwaysShowDecimals
              />
            </strong>
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-4 shadow-soft">
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#6E4B43]">
            {period.toUpperCase()} Window Revenue
          </p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-[#590505]">
            <AnimatedNumber
              value={periodTotals.revenue}
              mode="currency"
              currencySymbol={settings.currencySymbol}
              alwaysShowDecimals
            />
          </p>
          <p className="mt-1 text-xs text-[#6E4B43]">
            All-time total:{" "}
            <span className="font-mono font-bold text-[#2D0A0A]">
              <AnimatedNumber
                value={allTimeRevenue}
                mode="currency"
                currencySymbol={settings.currencySymbol}
                alwaysShowDecimals
              />
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-4 shadow-soft">
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#6E4B43]">
            Orders in View
          </p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-[#590505]">
            <AnimatedNumber value={periodTotals.orders} />
          </p>
          <p className="mt-1 text-xs text-[#6E4B43]">
            Avg Order:{" "}
            <span className="font-mono font-bold text-[#2D0A0A]">
              <AnimatedNumber
                value={periodTotals.avg}
                mode="currency"
                currencySymbol={settings.currencySymbol}
                alwaysShowDecimals
              />
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-4 shadow-soft">
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#6E4B43]">
            GST Collected
          </p>
          <p className="mt-2 font-mono text-2xl font-extrabold text-[#590505]">
            <AnimatedNumber
              value={periodTotals.gst}
              mode="currency"
              currencySymbol={settings.currencySymbol}
              alwaysShowDecimals
            />
          </p>
          <p className="mt-1 text-xs text-[#6E4B43]">
            Active GST rate:{" "}
            <span className="font-mono font-bold text-[#2D0A0A]">
              <AnimatedNumber value={settings.gstRate} suffix="%" />
            </span>
          </p>
        </div>
      </div>

      {/* Revenue Bar Chart */}
      <section className="rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#590505]" />
            <h2 className="text-base font-extrabold text-[#590505]">
              {period === "daily"
                ? "Daily Revenue (Last 7 Days)"
                : period === "weekly"
                ? "Weekly Revenue (Last 8 Weeks)"
                : period === "monthly"
                ? "Monthly Revenue (Last 12 Months)"
                : "Yearly Revenue"}
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 font-mono text-xs text-[#6E4B43]">
            <Calendar className="h-3.5 w-3.5 text-[#D4802A]" />
            <span>Hover/read totals below each bar</span>
          </span>
        </div>

        <div className="flex h-56 items-end gap-2 overflow-x-auto pb-2 sm:gap-3">
          {buckets.map((bucket, idx) => {
            const pct = Math.max(
              bucket.revenue > 0 ? 8 : 2,
              Math.round((bucket.revenue / maxBucketRevenue) * 100)
            );
            const isLatest = idx === buckets.length - 1;
            return (
              <div
                key={bucket.key}
                className="flex min-w-[52px] flex-1 flex-col items-center gap-2"
              >
                <span className="font-mono text-[10px] font-bold text-[#2D0A0A]">
                  {bucket.revenue > 0 ? (
                    <AnimatedNumber
                      value={bucket.revenue}
                      mode="currency"
                      currencySymbol={settings.currencySymbol}
                    />
                  ) : (
                    "—"
                  )}
                </span>
                <div className="flex h-36 w-full items-end justify-center rounded-xl bg-[#FBEADB] p-1">
                  <div
                    style={{ height: `${pct}%` }}
                    title={`${bucket.label}: ${formatCurrency(
                      bucket.revenue,
                      settings.currencySymbol,
                      true
                    )} (${bucket.orders} orders)`}
                    className={`w-full max-w-[38px] rounded-lg transition-all duration-500 ${
                      bucket.revenue === 0
                        ? "bg-[#E5D1C1]"
                        : isLatest
                        ? "bg-[#D4802A]"
                        : "bg-[#590505]"
                    }`}
                  />
                </div>
                <div className="text-center">
                  <p className="font-mono text-[11px] font-bold text-[#2D0A0A]">
                    {bucket.label}
                  </p>
                  <p className="font-mono text-[10px] text-[#6E4B43]">
                    <AnimatedNumber value={bucket.orders} suffix=" ord" />
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Payment Method Breakdown + Period Table */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft lg:col-span-5 space-y-3">
          <h2 className="text-base font-extrabold text-[#590505]">
            Payment Method Split
          </h2>
          {(["UPI", "Cash", "Both"] as const).map((method) => (
            <div
              key={method}
              className="flex items-center justify-between rounded-xl border border-[#E5D1C1] bg-[#FBEADB] px-3.5 py-2.5"
            >
              <div>
                <p className="text-sm font-extrabold text-[#590505]">{method}</p>
                <p className="font-mono text-xs text-[#6E4B43]">
                  <AnimatedNumber value={paymentSplit.counts[method]} suffix=" orders" />
                </p>
              </div>
              <p className="font-mono text-sm font-extrabold text-[#2D0A0A]">
                <AnimatedNumber
                  value={paymentSplit.totals[method]}
                  mode="currency"
                  currencySymbol={settings.currencySymbol}
                  alwaysShowDecimals
                />
              </p>
            </div>
          ))}
        </section>

        <section className="rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft lg:col-span-7">
          <h2 className="mb-3 text-base font-extrabold text-[#590505]">
            Period Breakdown Table
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5D1C1] font-mono uppercase text-[#6E4B43]">
                <tr>
                  <th className="py-2 pr-3">Period</th>
                  <th className="py-2 px-3 text-right">Orders</th>
                  <th className="py-2 px-3 text-right">GST</th>
                  <th className="py-2 pl-3 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5D1C1]/70">
                {buckets
                  .slice()
                  .reverse()
                  .map((b) => (
                    <tr key={b.key}>
                      <td className="py-2.5 pr-3 font-bold text-[#2D0A0A]">
                        {b.label}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#6E4B43]">
                        <AnimatedNumber value={b.orders} />
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#6E4B43]">
                        <AnimatedNumber
                          value={b.gst}
                          mode="currency"
                          currencySymbol={settings.currencySymbol}
                          alwaysShowDecimals
                        />
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono font-extrabold text-[#590505]">
                        <AnimatedNumber
                          value={b.revenue}
                          mode="currency"
                          currencySymbol={settings.currencySymbol}
                          alwaysShowDecimals
                        />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      </div>
    </div>
  );
}
