"use client";

import React, { useMemo, useState } from "react";
import {
  CloudCheck,
  CloudOff,
  History,
  RefreshCw,
  Search,
} from "lucide-react";
import { InvoiceModal } from "@/components/InvoiceModal";
import { formatCurrency, formatDisplayDateTime } from "@/lib/format";
import { useCafeStore } from "@/lib/store";
import type { Order } from "@/lib/types";

export default function OrderHistoryPage() {
  const {
    completedOrders,
    settings,
    retrySheetSync,
    syncAllPendingToSheet,
  } = useCafeStore();

  const [query, setQuery] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncNotice, setSyncNotice] = useState("");

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return completedOrders;
    return completedOrders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.whatsappNumber.toLowerCase().includes(q)
    );
  }, [completedOrders, query]);

  const unsyncedCount = useMemo(
    () => completedOrders.filter((o) => o.sheetSyncStatus !== "synced").length,
    [completedOrders]
  );

  const handleSyncAll = async () => {
    setSyncingAll(true);
    setSyncNotice("");
    try {
      const res = await syncAllPendingToSheet();
      setSyncNotice(`Synced ${res.synced} order(s)${res.failed ? `, ${res.failed} failed` : ""}.`);
    } finally {
      setSyncingAll(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#D4802A]">
            Completed Bills Archive
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#590505]">
            Order History
          </h1>
        </div>

        {settings.googleScriptUrl && unsyncedCount > 0 && (
          <button
            type="button"
            disabled={syncingAll}
            onClick={handleSyncAll}
            className="inline-flex items-center gap-2 rounded-xl bg-[#590505] px-4 py-2.5 text-xs font-extrabold text-[#FBE5C8] hover:bg-[#3B0202] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingAll ? "animate-spin" : ""}`} />
            <span>Sync {unsyncedCount} Unsynced to Sheet</span>
          </button>
        )}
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
            Completed payments appear here with invoice details and Google Sheet sync status.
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
                    #{order.orderNumber}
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
                      onClick={() => retrySheetSync(order.id)}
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
                <p className="font-mono text-[11px] text-[#96736A]">
                  WA: {order.whatsappNumber} •{" "}
                  {formatDisplayDateTime(order.completedAt || order.createdAt)}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <span className="font-mono text-lg font-extrabold text-[#590505]">
                  {formatCurrency(order.total, settings.currencySymbol, true)}
                </span>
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
