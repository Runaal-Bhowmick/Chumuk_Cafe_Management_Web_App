"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudCheck,
  CloudOff,
  Minus,
  Plus,
  PlusCircle,
  ReceiptText,
  RefreshCw,
  Search,
  Trash2,
  Wallet,
} from "lucide-react";
import { BusinessClosedNotice } from "@/components/BusinessStatusControls";
import { InvoiceModal } from "@/components/InvoiceModal";
import { PaymentMethodCheckboxes } from "@/components/PaymentMethodCheckboxes";
import { formatCurrency, formatDisplayDateTime } from "@/lib/format";
import { useCafeStore } from "@/lib/store";
import type { Order } from "@/lib/types";
import { useToast } from "@/components/ToastProvider";

type OrdersTab = "pending" | "completed";

export default function OrdersAndBillingPage() {
  const {
    hydrated,
    businessOpen,
    pendingOrders,
    completedOrders,
    menuItems,
    settings,
    businessDate,
    liveSyncStatus,
    syncNow,
    updatePendingOrderItemQty,
    addMenuItemToPendingOrder,
    removeItemFromPendingOrder,
    updatePendingOrderPaymentMethod,
    updatePendingOrderCustomer,
    updatePendingOrderNotes,
    deletePendingOrder,
    convertPendingOrderToCredit,
    retrySheetSync,
  } = useCafeStore();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<OrdersTab>("pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [addItemSearch, setAddItemSearch] = useState("");
  const [invoiceOrderId, setInvoiceOrderId] = useState<string | null>(null);
  const [paidToast, setPaidToast] = useState<Order | null>(null);
  const customerSnapshotRef = useRef<Record<string, string>>({});
  const notesSnapshotRef = useRef<Record<string, string>>({});

  const availableMenuItems = useMemo(
    () => menuItems.filter((item) => item.available),
    [menuItems]
  );

  const filteredAddItems = useMemo(() => {
    const q = addItemSearch.trim().toLowerCase();
    if (!q) return availableMenuItems;
    return availableMenuItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.category || "").toLowerCase().includes(q)
    );
  }, [addItemSearch, availableMenuItems]);

  const filteredPending = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return pendingOrders;
    return pendingOrders.filter(
      (o) =>
        o.customerName.toLowerCase().includes(q) ||
        o.whatsappNumber.toLowerCase().includes(q) ||
        o.orderNumber.toLowerCase().includes(q)
    );
  }, [pendingOrders, searchQuery]);

  const filteredCompleted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return completedOrders;
    return completedOrders.filter(
      (o) =>
        o.customerName.toLowerCase().includes(q) ||
        o.whatsappNumber.toLowerCase().includes(q) ||
        o.orderNumber.toLowerCase().includes(q)
    );
  }, [completedOrders, searchQuery]);

  const activeInvoiceOrder = useMemo(() => {
    if (!invoiceOrderId) return null;
    return (
      pendingOrders.find((o) => o.id === invoiceOrderId) ||
      completedOrders.find((o) => o.id === invoiceOrderId) ||
      null
    );
  }, [completedOrders, invoiceOrderId, pendingOrders]);

  const isStoreClosed = hydrated && !businessOpen;

  const toggleExpand = (orderId: string) => {
    if (isStoreClosed) return;
    setExpandedOrderId((curr) => (curr === orderId ? null : orderId));
    setAddItemSearch("");
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#D4802A]">
            Active Queue &amp; Checkout
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#590505]">
            Orders &amp; Billing
          </h1>
          <p className="mt-0.5 font-mono text-[11px] text-[#6E4B43]">
            Active date: {businessDate || "Today"} • Resets daily at 12:00 AM (records saved in Google Sheet)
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
                    ? "Live orders synced with Google Sheets"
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

      {/* Business Closed lock notice */}
      {isStoreClosed && (
        <BusinessClosedNotice
          title="Counter Operations & Live Sync Paused"
          description="Pending orders remain visible for review. Editing, deleting, completing payments, and background sync are paused until you Open Business. 12:00 AM reset stays active."
        />
      )}

      {/* Outdated Apps Script deployment notice */}
      {settings.googleScriptUrl &&
        liveSyncStatus.state === "synced" &&
        (!liveSyncStatus.syncVersion || liveSyncStatus.syncVersion < 9) && (
          <div className="animate-scene-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4802A]/50 bg-[#FFF5E8] p-3.5 text-xs text-[#590505]">
            <div>
              <p className="font-extrabold">
                Google Apps Script update available (Sync v9 — spoo.me Shortener Config &amp; E-Bill Lookup)
              </p>
              <p className="mt-0.5 text-[#6E4B43]">
                Open Settings → Copy Code.gs Script, paste it into Apps Script, then choose Deploy → Manage deployments → Edit → New version → Deploy.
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

      {/* Paid confirmation toast */}
      {paidToast && (
        <div className="animate-scene-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#10B981]/40 bg-[#E8F6EF] p-4">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-[#0B5C45]" />
            <div>
              <p className="text-sm font-extrabold text-[#590505]">
                Order #{paidToast.orderNumber} marked Paid &amp; moved to Completed
              </p>
              <p className="text-xs text-[#0B5C45]">
                {paidToast.customerName} •{" "}
                {formatCurrency(paidToast.total, settings.currencySymbol, true)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveTab("completed");
              setPaidToast(null);
            }}
            className="rounded-lg bg-[#590505] px-3 py-1.5 text-xs font-bold text-[#FBE5C8]"
          >
            View Completed Tab
          </button>
        </div>
      )}

      {/* Tabs: Pending Payment | Completed Payment */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E5D1C1] bg-[#F2DFCF] p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab("pending")}
          className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-extrabold transition-all ${
            activeTab === "pending"
              ? "bg-[#590505] text-[#FBE5C8] shadow-soft"
              : "text-[#6E4B43] hover:text-[#2D0A0A]"
          }`}
        >
          <Clock className="h-4 w-4" />
          <span>Pending Payment</span>
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-xs ${
              activeTab === "pending"
                ? "bg-[#D4802A] text-[#3B0202]"
                : "bg-[#FFF9F2] text-[#590505]"
            }`}
          >
            {pendingOrders.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("completed")}
          className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-extrabold transition-all ${
            activeTab === "completed"
              ? "bg-[#590505] text-[#FBE5C8] shadow-soft"
              : "text-[#6E4B43] hover:text-[#2D0A0A]"
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>Completed Payment</span>
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-xs ${
              activeTab === "completed"
                ? "bg-[#D4802A] text-[#3B0202]"
                : "bg-[#FFF9F2] text-[#590505]"
            }`}
          >
            {completedOrders.length}
          </span>
        </button>
      </div>

      {/* Search bar by Customer Name or WhatsApp Number */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E4B43]" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by customer name, WhatsApp number, or order #..."
          aria-label="Search orders by customer name or WhatsApp number"
          className="w-full rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] py-3 pl-11 pr-4 text-sm font-medium text-[#2D0A0A] placeholder:text-[#96736A] shadow-soft focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
        />
      </div>

      {/* Pending Payment Tab */}
      {activeTab === "pending" && (
        <div key="pending-tab-scene" className="animate-scene-enter space-y-3.5">
          {filteredPending.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E5D1C1] bg-[#FFF9F2] p-8 text-center">
              <p className="text-sm font-bold text-[#2D0A0A]">
                {searchQuery.trim()
                  ? "No pending orders match that name or WhatsApp number."
                  : "No pending orders in the queue."}
              </p>
              <Link
                href="/new-order"
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#590505] px-4 py-2 text-xs font-extrabold text-[#FBE5C8]"
              >
                <Plus className="h-3.5 w-3.5 text-[#D4802A]" />
                <span>Start New Order</span>
              </Link>
            </div>
          ) : (
            filteredPending.map((order) => {
              const isExpanded = !isStoreClosed && expandedOrderId === order.id;
              return (
                <div
                  key={order.id}
                  className={`overflow-hidden rounded-2xl border bg-[#FFF9F2] transition-[border-color,box-shadow] duration-200 ${
                    isExpanded
                      ? "border-[#590505]/70 shadow-glass"
                      : "border-[#E5D1C1] shadow-soft"
                  }`}
                >
                  {/* Tap-to-Expand Order Card Header */}
                  <button
                    type="button"
                    disabled={isStoreClosed}
                    onClick={() => toggleExpand(order.id)}
                    aria-expanded={isExpanded}
                    className={`no-press-scale flex w-full items-center justify-between gap-3 p-4 text-left transition-colors duration-200 disabled:cursor-default ${
                      isExpanded ? "bg-[#FAF2EA]" : "bg-[#FFF9F2] hover:bg-[#FAF2EA]"
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-[#D4802A]/50 bg-[#FDECD7] px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#590505]">
                          {order.orderNumber}
                        </span>
                        <h2 className="text-base font-extrabold text-[#2D0A0A] truncate">
                          {order.customerName}
                        </h2>
                        <span className="rounded-full bg-[#E8F6EF] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0B5C45]">
                          {order.paymentMethod}
                        </span>
                      </div>
                      <p className="font-mono text-xs text-[#6E4B43]">
                        WA: {order.whatsappNumber || "Not provided"} •{" "}
                        {order.items.reduce((s, i) => s + i.quantity, 0)} items
                        {" • "}
                        {formatDisplayDateTime(order.createdAt)}
                      </p>
                      {order.notes?.trim() && (
                        <p className="mt-1 inline-block rounded-lg border border-[#D4802A]/40 bg-[#FDECD7]/70 px-2 py-0.5 text-xs font-medium text-[#590505]">
                          Note: {order.notes.trim()}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="font-mono text-lg font-extrabold text-[#590505]">
                          {formatCurrency(
                            order.subtotal,
                            settings.currencySymbol
                          )}
                        </p>
                        <p className="text-[11px] font-semibold text-[#6E4B43]">
                          {isExpanded ? "Editing" : "Tap to edit"}
                        </p>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="h-5 w-5 text-[#590505]" />
                      ) : (
                        <ChevronDown className="h-5 w-5 text-[#6E4B43]" />
                      )}
                    </div>
                  </button>

                  {/* Expanded Live Order Editing Controls (smooth accordion reveal & clean surface) */}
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
                      <div className="space-y-4 border-t border-[#E5D1C1] bg-[#FAF2EA] p-4">
                      {/* Existing Items with +, -, Delete */}
                      <div className="space-y-2">
                        <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#6E4B43]">
                          Live Order Items
                        </p>
                        {order.items.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-[#EF4444]/40 bg-[#FEE2E2]/40 p-3 text-xs font-semibold text-[#B91C1C]">
                            All items removed. Add at least one item below before
                            billing.
                          </p>
                        ) : (
                          order.items.map((item) => (
                            <div
                              key={item.menuItemId}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3 py-2.5"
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
                                      item.unitPrice * item.quantity,
                                      settings.currencySymbol
                                    )}
                                  </span>
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextQty = item.quantity - 1;
                                    updatePendingOrderItemQty(
                                      order.id,
                                      item.menuItemId,
                                      -1
                                    );
                                    showToast(
                                      nextQty <= 0
                                        ? `Removed ${item.name} from ${order.orderNumber}`
                                        : `${item.name} qty updated to ${nextQty}`,
                                      {
                                        detail: order.orderNumber,
                                        tone: nextQty <= 0 ? "info" : "success",
                                      }
                                    );
                                  }}
                                  aria-label={`Decrease ${item.name}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5D1C1] bg-[#FFF9F2] text-[#590505] hover:bg-[#FAF2EA]"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="min-w-6 text-center font-mono text-sm font-extrabold">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextQty = item.quantity + 1;
                                    updatePendingOrderItemQty(
                                      order.id,
                                      item.menuItemId,
                                      1
                                    );
                                    showToast(
                                      `${item.name} qty updated to ${nextQty}`,
                                      { detail: order.orderNumber }
                                    );
                                  }}
                                  aria-label={`Increase ${item.name}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#590505] text-[#FBE5C8] hover:bg-[#3B0202]"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    removeItemFromPendingOrder(
                                      order.id,
                                      item.menuItemId
                                    );
                                    showToast(
                                      `Removed ${item.name} from ${order.orderNumber}`,
                                      { tone: "info" }
                                    );
                                  }}
                                  aria-label={`Delete ${item.name}`}
                                  className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#EF4444]/30 bg-[#FEE2E2]/70 text-[#B91C1C] hover:bg-[#FEE2E2]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Add Another New Item on the Spot */}
                      <div className="space-y-2.5 rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-3.5">
                        <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#590505]">
                          Add Another Item on the Spot
                        </p>
                        <input
                          type="search"
                          value={addItemSearch}
                          onChange={(e) => setAddItemSearch(e.target.value)}
                          placeholder="Search available items to add..."
                          className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3 py-2 text-xs text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
                        />
                        <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pt-0.5">
                          {filteredAddItems.length === 0 ? (
                            <p className="text-xs text-[#6E4B43]">
                              No available matching items.
                            </p>
                          ) : (
                            filteredAddItems.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  addMenuItemToPendingOrder(order.id, m);
                                  showToast(
                                    `Added ${m.name} to ${order.orderNumber}`
                                  );
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5D1C1] bg-[#FAF2EA] px-2.5 py-1.5 text-xs font-bold text-[#590505] hover:border-[#590505] hover:bg-[#F3E7DC]"
                              >
                                <Plus className="h-3 w-3 text-[#0B5C45]" />
                                <span>{m.name}</span>
                                <span className="font-mono text-[11px] text-[#6E4B43]">
                                  {formatCurrency(
                                    m.price,
                                    settings.currencySymbol
                                  )}
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Update Customer Name & WhatsApp Number */}
                      <div className="space-y-2.5 rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-3.5">
                        <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#6E4B43]">
                          Customer Details
                        </p>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor={`edit-name-${order.id}`}
                              className="mb-1 block text-[11px] font-bold text-[#2D0A0A]"
                            >
                              Customer Name
                            </label>
                            <input
                              id={`edit-name-${order.id}`}
                              type="text"
                              value={order.customerName}
                              onFocus={() => {
                                customerSnapshotRef.current[order.id] = `${order.customerName}|${order.whatsappNumber}`;
                              }}
                              onChange={(e) =>
                                updatePendingOrderCustomer(order.id, {
                                  customerName: e.target.value,
                                })
                              }
                              onBlur={() => {
                                const prevSnap = customerSnapshotRef.current[order.id];
                                const curSnap = `${order.customerName}|${order.whatsappNumber}`;
                                if (prevSnap !== undefined && prevSnap !== curSnap) {
                                  showToast(
                                    `Customer updated on ${order.orderNumber}`,
                                    { detail: order.customerName.trim() || undefined }
                                  );
                                }
                              }}
                              placeholder="Customer name"
                              className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3 py-2 text-xs font-medium text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`edit-wa-${order.id}`}
                              className="mb-1 block text-[11px] font-bold text-[#2D0A0A]"
                            >
                              WhatsApp Number (Optional)
                            </label>
                            <input
                              id={`edit-wa-${order.id}`}
                              type="tel"
                              inputMode="tel"
                              value={order.whatsappNumber}
                              onFocus={() => {
                                customerSnapshotRef.current[order.id] = `${order.customerName}|${order.whatsappNumber}`;
                              }}
                              onChange={(e) =>
                                updatePendingOrderCustomer(order.id, {
                                  whatsappNumber: e.target.value,
                                })
                              }
                              onBlur={() => {
                                const prevSnap = customerSnapshotRef.current[order.id];
                                const curSnap = `${order.customerName}|${order.whatsappNumber}`;
                                if (prevSnap !== undefined && prevSnap !== curSnap) {
                                  showToast(
                                    `Customer updated on ${order.orderNumber}`,
                                    { detail: order.whatsappNumber.trim() || undefined }
                                  );
                                }
                              }}
                              placeholder="Optional WhatsApp number"
                              className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3 py-2 font-mono text-xs font-medium text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor={`edit-notes-${order.id}`}
                            className="mb-1 block text-[11px] font-bold text-[#2D0A0A]"
                          >
                            Customization Notes
                          </label>
                          <textarea
                            id={`edit-notes-${order.id}`}
                            rows={2}
                            value={order.notes || ""}
                            onFocus={() => {
                              notesSnapshotRef.current[order.id] = order.notes || "";
                            }}
                            onChange={(e) =>
                              updatePendingOrderNotes(order.id, e.target.value)
                            }
                            onBlur={() => {
                              const prevNotes = notesSnapshotRef.current[order.id];
                              const curNotes = order.notes || "";
                              if (prevNotes !== undefined && prevNotes !== curNotes) {
                                showToast(
                                  `Notes updated on ${order.orderNumber}`,
                                  {
                                    detail: curNotes.trim() || "Cleared",
                                    tone: "info",
                                  }
                                );
                              }
                            }}
                            placeholder="Optional customization notes..."
                            className="w-full resize-y rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3 py-2 text-xs font-medium text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Update Payment Method */}
                      <div className="space-y-2">
                        <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#6E4B43]">
                          Payment Method
                        </p>
                        <PaymentMethodCheckboxes
                          value={order.paymentMethod}
                          onChange={(method) => {
                            updatePendingOrderPaymentMethod(order.id, method);
                            showToast(`Payment method set to ${method}`, {
                              detail: `Order ${order.orderNumber}`,
                              tone: "info",
                            });
                          }}
                          namePrefix={`edit-${order.id}`}
                        />
                        <button
                          type="button"
                          disabled={isStoreClosed || order.items.length === 0}
                          onClick={() => {
                            if (isStoreClosed || order.items.length === 0) {
                              return;
                            }
                            if (expandedOrderId === order.id) {
                              setExpandedOrderId(null);
                            }
                            if (invoiceOrderId === order.id) {
                              setInvoiceOrderId(null);
                            }
                            convertPendingOrderToCredit(order.id);
                            showToast(
                              `Moved ${order.orderNumber} to Unpaid Credits`,
                              { detail: order.customerName, tone: "info" }
                            );
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#D4802A]/60 bg-[#FFF5E8] px-3.5 py-2.5 text-left transition-all hover:border-[#590505] hover:bg-[#FDECD7] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#D4802A]/20 text-[#590505]">
                              <Wallet className="h-4 w-4 text-[#D4802A]" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[#590505]">
                                Change to Unpaid Credits (Pay Later)
                              </p>
                              <p className="text-[11px] text-[#6E4B43]">
                                Moves this order out of Pending Payment into the Unpaid Credits ledger
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full border border-[#590505]/25 bg-[#590505] px-2.5 py-1 font-mono text-[11px] font-extrabold text-[#FBE5C8]">
                            Move
                          </span>
                        </button>
                      </div>

                      {/* Live Subtotal & GST Preview */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 text-xs">
                        <span className="font-semibold text-[#2D0A0A]">
                          Live Subtotal:{" "}
                          <strong className="font-mono">
                            {formatCurrency(
                              order.subtotal,
                              settings.currencySymbol,
                              true
                            )}
                          </strong>
                        </span>
                        <span className="font-semibold text-[#6E4B43]">
                          GST ({settings.gstRate}%):{" "}
                          <strong className="font-mono text-[#2D0A0A]">
                            {formatCurrency(
                              (order.subtotal * settings.gstRate) / 100,
                              settings.currencySymbol,
                              true
                            )}
                          </strong>
                        </span>
                      </div>
                      </div>
                    </div>
                  </div>

                  {/* Footer Action: Delete Order + Complete Payment */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E5D1C1] bg-[#FFF9F2] px-4 py-3">
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-[#6E4B43]">
                      {order.items
                        .slice(0, 3)
                        .map((i) => `${i.name}×${i.quantity}`)
                        .join(", ")}
                      {order.items.length > 3 ? "..." : ""}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isStoreClosed}
                        onClick={() => {
                          if (isStoreClosed) return;
                          if (expandedOrderId === order.id) {
                            setExpandedOrderId(null);
                          }
                          if (invoiceOrderId === order.id) {
                            setInvoiceOrderId(null);
                          }
                          deletePendingOrder(order.id);
                        }}
                        aria-label={`Delete Order ${order.orderNumber}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#EF4444]/35 bg-[#FEE2E2]/80 px-3.5 py-2.5 text-xs font-extrabold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete Order</span>
                      </button>
                      <button
                        type="button"
                        disabled={isStoreClosed || order.items.length === 0}
                        onClick={() => {
                          if (!isStoreClosed) setInvoiceOrderId(order.id);
                        }}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#590505] px-4 py-2.5 text-xs font-extrabold text-[#FBE5C8] shadow-soft transition-colors hover:bg-[#3B0202] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ReceiptText className="h-4 w-4 text-[#D4802A]" />
                        <span>Complete Payment</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Completed Payment Tab */}
      {activeTab === "completed" && (
        <div key="completed-tab-scene" className="animate-scene-enter space-y-3">
          {filteredCompleted.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E5D1C1] bg-[#FFF9F2] p-8 text-center">
              <p className="text-sm font-bold text-[#2D0A0A]">
                No completed payments yet.
              </p>
              <p className="mt-1 text-xs text-[#6E4B43]">
                Orders marked as paid move here automatically.
              </p>
            </div>
          ) : (
            filteredCompleted.map((order) => (
              <div
                key={order.id}
                className="flex flex-col gap-3 rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#590505] px-2.5 py-0.5 font-mono text-xs font-bold text-[#FBE5C8]">
                      {order.orderNumber}
                    </span>
                    <h3 className="text-base font-extrabold text-[#2D0A0A]">
                      {order.customerName}
                    </h3>
                    <span className="rounded-full border border-[#D4802A]/40 bg-[#FDECD7] px-2 py-0.5 font-mono text-[11px] font-bold text-[#590505]">
                      {order.paymentMethod}
                    </span>
                    {order.sheetSyncStatus === "synced" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F6EF] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0B5C45]">
                        <CloudCheck className="h-3 w-3" />
                        Sheet Synced
                      </span>
                    )}
                    {order.sheetSyncStatus === "pending" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2 py-0.5 font-mono text-[11px] font-bold text-[#92400E]">
                        <RefreshCw className="h-3 w-3 animate-spin" />
                        Syncing...
                      </span>
                    )}
                    {order.sheetSyncStatus === "failed" && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await retrySheetSync(order.id);
                          showToast(
                            ok
                              ? `Order ${order.orderNumber} synced to Sheet`
                              : `Sheet sync failed for ${order.orderNumber}`,
                            { tone: ok ? "success" : "error" }
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] px-2 py-0.5 font-mono text-[11px] font-bold text-[#B91C1C] hover:bg-[#FECACA]"
                      >
                        <CloudOff className="h-3 w-3" />
                        Retry Sync
                      </button>
                    )}
                  </div>
                  <p className="font-mono text-xs text-[#6E4B43]">
                    WA: {order.whatsappNumber || "Not provided"} •{" "}
                    {formatDisplayDateTime(order.completedAt || order.createdAt)}
                  </p>
                  {order.notes?.trim() && (
                    <p className="text-xs font-medium text-[#590505]">
                      Note: {order.notes.trim()}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <div className="text-left sm:text-right">
                    <p className="font-mono text-lg font-extrabold text-[#590505]">
                      {formatCurrency(order.total, settings.currencySymbol, true)}
                    </p>
                    <p className="font-mono text-[11px] text-[#6E4B43]">
                      GST {order.gstRate}% included
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInvoiceOrderId(order.id)}
                    className="rounded-xl border border-[#E5D1C1] bg-[#FBEADB] px-3.5 py-2 text-xs font-bold text-[#590505] hover:bg-[#F8ECE2]"
                  >
                    View Invoice
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Phase 5 & 6 Digital Invoice + WhatsApp + Mark as Paid Modal */}
      <InvoiceModal
        order={activeInvoiceOrder}
        onClose={() => setInvoiceOrderId(null)}
        onMarkedPaid={(completedOrder) => setPaidToast(completedOrder)}
      />
    </div>
  );
}
