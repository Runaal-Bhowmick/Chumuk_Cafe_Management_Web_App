"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CloudCheck,
  CloudOff,
  History,
  Printer,
  RefreshCw,
  Search,
} from "lucide-react";
import { InvoiceModal } from "@/components/InvoiceModal";
import {
  extractTrailingSequence,
  formatCurrency,
  formatDisplayDateTime,
  getLocalDateKey,
  parseSheetTimestamp,
  parseSheetTimestampToIso,
} from "@/lib/format";
import { useCafeStore } from "@/lib/store";
import type { Order, PaymentMethod, SheetLedgerRow } from "@/lib/types";
import { useToast } from "@/components/ToastProvider";

function ledgerRowToOrder(row: SheetLedgerRow): Order {
  const parsedDate = parseSheetTimestamp(row.timestamp || "");
  const ts =
    parseSheetTimestampToIso(row.timestamp || "") || new Date().toISOString();
  const parsedSeq = extractTrailingSequence(row.orderNumber);
  const method: PaymentMethod =
    row.paymentMethod === "Cash" || row.paymentMethod === "Both"
      ? row.paymentMethod
      : "UPI";

  const items =
    Array.isArray(row.items) && row.items.length > 0
      ? row.items.map((it, idx) => ({
          menuItemId: `sheet_${row.orderNumber}_${idx}`,
          name: it.name,
          unitPrice: Number(it.unitPrice) || 0,
          quantity: Number(it.quantity) || 1,
        }))
      : [
          {
            menuItemId: `sheet_${row.orderNumber}_summary`,
            name: row.itemizedList || "Order Items",
            unitPrice: Number(row.subtotal) || Number(row.total) || 0,
            quantity: 1,
          },
        ];

  return {
    id: row.orderNumber,
    businessDate: getLocalDateKey(parsedDate),
    orderNumber: row.orderNumber,
    orderSequence: parsedSeq,
    customerName: row.customerName || "Customer",
    whatsappNumber: row.whatsappNumber || "",
    paymentMethod: method,
    items,
    subtotal: Number(row.subtotal) || 0,
    gstRate: Number(row.gstRate) || 0,
    gstAmount: Number(row.gst) || 0,
    total: Number(row.total) || 0,
    ...(row.notes?.trim() ? { notes: row.notes.trim() } : {}),
    status: "completed",
    createdAt: ts,
    completedAt: ts,
    updatedAt: ts,
    sheetSyncStatus: "synced",
  };
}

export default function OrderHistoryPage() {
  const {
    completedOrders,
    archivedOrders,
    settings,
    retrySheetSync,
    syncAllPendingToSheet,
    fetchSheetLedger,
  } = useCafeStore();
  const { showToast } = useToast();

  const [query, setQuery] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [sheetRows, setSheetRows] = useState<SheetLedgerRow[]>([]);
  const [syncNotice, setSyncNotice] = useState("");

  const refreshFromSheet = useCallback(async (notify = false) => {
    if (!settings.googleScriptUrl.trim()) return;
    setLoadingRemote(true);
    try {
      const res = await fetchSheetLedger();
      if (res.ok) {
        setSheetRows(res.rows);
        if (notify) {
          showToast("Order history refreshed", {
            detail: `${res.rows.length} sheet record(s)`,
          });
        }
      } else if (notify) {
        showToast(res.error || "Failed to fetch sheet history", {
          tone: "error",
        });
      }
    } finally {
      setLoadingRemote(false);
    }
  }, [fetchSheetLedger, settings.googleScriptUrl, showToast]);

  useEffect(() => {
    const url = settings.googleScriptUrl.trim();
    if (!url) return;
    let active = true;
    fetchSheetLedger()
      .then((res) => {
        if (active && res.ok) {
          setSheetRows(res.rows);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [fetchSheetLedger, settings.googleScriptUrl]);

  const allHistoryOrders = useMemo(() => {
    const byOrderNumber = new Map<string, Order>();
    for (const row of sheetRows) {
      if (!row.orderNumber) continue;
      byOrderNumber.set(row.orderNumber, ledgerRowToOrder(row));
    }
    for (const o of [...archivedOrders, ...completedOrders]) {
      byOrderNumber.set(o.orderNumber, o);
    }
    return Array.from(byOrderNumber.values()).sort((a, b) =>
      (b.completedAt || b.createdAt).localeCompare(a.completedAt || a.createdAt)
    );
  }, [archivedOrders, completedOrders, sheetRows]);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allHistoryOrders;
    return allHistoryOrders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.whatsappNumber.toLowerCase().includes(q)
    );
  }, [allHistoryOrders, query]);

  const unsyncedCount = useMemo(
    () =>
      allHistoryOrders.filter((o) => o.sheetSyncStatus !== "synced").length,
    [allHistoryOrders]
  );

  const handleSyncAll = async () => {
    setSyncingAll(true);
    setSyncNotice("");
    try {
      const res = await syncAllPendingToSheet();
      const summary = `Synced ${res.synced} order(s)${
        res.failed ? `, ${res.failed} failed` : ""
      }.`;
      setSyncNotice(summary);
      showToast(summary, { tone: res.failed ? "error" : "success" });
      await refreshFromSheet(false);
    } finally {
      setSyncingAll(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#D4802A]">
            Current Month Bills (Workbook 1)
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#590505]">
            Order History
          </h1>
          <p className="mt-0.5 font-mono text-[11px] text-[#6E4B43]">
            Shows completed orders from Workbook 1; moves to Workbook 2 &amp; resets at month-end.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {settings.googleScriptUrl && (
            <button
              type="button"
              disabled={loadingRemote}
              onClick={() => void refreshFromSheet(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2 text-xs font-bold text-[#590505] hover:bg-[#F8ECE2] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingRemote ? "animate-spin" : ""}`}
              />
              <span>Fetch Sheet History</span>
            </button>
          )}
          {settings.googleScriptUrl && unsyncedCount > 0 && (
            <button
              type="button"
              disabled={syncingAll}
              onClick={handleSyncAll}
              className="inline-flex items-center gap-2 rounded-xl bg-[#590505] px-4 py-2.5 text-xs font-extrabold text-[#FBE5C8] hover:bg-[#3B0202] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncingAll ? "animate-spin" : ""}`}
              />
              <span>Sync {unsyncedCount} Unsynced to Sheet</span>
            </button>
          )}
        </div>
      </div>

      {syncNotice && (
        <div className="rounded-xl border border-[#E5D1C1] bg-[#E8F6EF] px-4 py-2.5 text-xs font-bold text-[#590505]">
          {syncNotice}
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E4B43]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search order #, customer name, or WhatsApp number..."
          className="w-full rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] py-3 pl-11 pr-4 text-sm text-[#2D0A0A] placeholder:text-[#96736A] shadow-soft focus:border-[#590505] focus:outline-none"
        />
      </div>

      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E5D1C1] bg-[#FFF9F2] p-8 text-center">
          <History className="mx-auto h-8 w-8 text-[#96736A]" />
          <p className="mt-2 text-sm font-bold text-[#2D0A0A]">
            No completed orders yet
          </p>
          <p className="mt-1 text-xs text-[#6E4B43]">
            Completed payments for the current month stay in Workbook 1 here and
            move automatically to Workbook 2 at month-end.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => (
            <div
              key={order.id}
              className="flex flex-col gap-3 rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#590505] px-2.5 py-0.5 font-mono text-xs font-bold text-[#FBE5C8]">
                    {order.orderNumber}
                  </span>
                  <span className="text-base font-extrabold text-[#2D0A0A]">
                    {order.customerName}
                  </span>
                  <span className="rounded-full border border-[#D4802A]/40 bg-[#FDECD7] px-2 py-0.5 font-mono text-[11px] font-bold text-[#590505]">
                    {order.paymentMethod}
                  </span>
                  {order.sheetSyncStatus === "synced" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F6EF] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0B5C45]">
                      <CloudCheck className="h-3 w-3" />
                      Synced
                    </span>
                  ) : settings.googleScriptUrl ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await retrySheetSync(order.id);
                        showToast(
                          ok
                            ? `Order ${order.orderNumber} synced`
                            : `Sync failed for ${order.orderNumber}`,
                          { tone: ok ? "success" : "error" }
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2 py-0.5 font-mono text-[11px] font-bold text-[#92400E]"
                    >
                      <CloudOff className="h-3 w-3" />
                      Retry Sync
                    </button>
                  ) : null}
                </div>
                <p className="text-xs text-[#6E4B43]">
                  {order.items.map((i) => `${i.name} × ${i.quantity}`).join(", ")}
                </p>
                {order.notes?.trim() && (
                  <p className="text-xs font-medium text-[#590505]">
                    Note: {order.notes.trim()}
                  </p>
                )}
                <p className="font-mono text-[11px] text-[#96736A]">
                  WA: {order.whatsappNumber || "Not provided"} •{" "}
                  {formatDisplayDateTime(order.completedAt || order.createdAt)}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <span className="font-mono text-lg font-extrabold text-[#590505]">
                  {formatCurrency(order.total, settings.currencySymbol, true)}
                </span>
                <Link
                  href={`/invoice/${encodeURIComponent(order.orderNumber || order.id)}`}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#590505]/25 bg-[#FFF9F2] px-3 py-2 text-xs font-bold text-[#590505] hover:bg-[#F2DFCF]"
                >
                  <Printer className="h-3.5 w-3.5 text-[#D4802A]" />
                  <span>E-Bill</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(order)}
                  className="rounded-xl border border-[#E5D1C1] bg-[#FBEADB] px-3.5 py-2 text-xs font-bold text-[#590505] hover:bg-[#F8ECE2]"
                >
                  Invoice
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <InvoiceModal
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
      />
    </div>
  );
}
