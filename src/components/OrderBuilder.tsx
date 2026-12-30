"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  StickyNote,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  calculateOrderTotals,
  formatCurrency,
  normalizeWhatsAppNumber,
} from "@/lib/format";
import { useCafeStore } from "@/lib/store";
import type { MenuItem, Order, OrderItem, PaymentMethod } from "@/lib/types";
import { PaymentMethodCheckboxes } from "./PaymentMethodCheckboxes";
import { HoldConfirmButton } from "./HoldConfirmButton";
import { useToast } from "./ToastProvider";

interface OrderBuilderProps {
  searchQuery?: string;
  onSearchQueryChange?: (value: string) => void;
  showSearchInput?: boolean;
  autoFocusSearch?: boolean;
  onOrderCreated?: (order: Order) => void;
  compactHeader?: boolean;
}

export function OrderBuilder({
  searchQuery: controlledQuery,
  onSearchQueryChange,
  showSearchInput = true,
  autoFocusSearch = false,
  onOrderCreated,
  compactHeader = false,
}: OrderBuilderProps) {
  const {
    menuItems,
    menuCategories,
    favourites,
    pendingOrders,
    unpaidCredits,
    settings,
    nextOrderNumber,
    createPendingOrder,
    createCreditOrder,
  } = useCafeStore();
  const { showToast } = useToast();

  const [internalQuery, setInternalQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("__frequent__");
  const query =
    controlledQuery !== undefined ? controlledQuery : internalQuery;
  const setQuery = (next: string) => {
    if (onSearchQueryChange) onSearchQueryChange(next);
    else setInternalQuery(next);
  };

  const [cart, setCart] = useState<Record<string, OrderItem>>({});
  const [customerName, setCustomerName] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("UPI");
  const [isUnpaid, setIsUnpaid] = useState(false);
  const [formError, setFormError] = useState("");
  const [createdSummary, setCreatedSummary] = useState<{
    id: string;
    orderNumber: string;
    customerName: string;
    total: number;
    paymentLabel: string;
    kind: "pending" | "unpaid";
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocusSearch && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [autoFocusSearch]);

  const trimmedQuery = query.trim().toLowerCase();
  const isSearching = trimmedQuery.length > 0;

  const frequentItems = useMemo(
    () => menuItems.filter((item) => item.isFrequent),
    [menuItems]
  );

  const searchResults = useMemo(() => {
    if (!isSearching) return [];
    const matches = menuItems.filter(
      (item) =>
        item.name.toLowerCase().includes(trimmedQuery) ||
        item.description.toLowerCase().includes(trimmedQuery) ||
        (item.category || "").toLowerCase().includes(trimmedQuery)
    );
    // Exact or prefix matches first
    return matches.sort((a, b) => {
      const aName = a.name.toLowerCase();
      const bName = b.name.toLowerCase();
      const aExact = aName === trimmedQuery ? 0 : aName.startsWith(trimmedQuery) ? 1 : 2;
      const bExact = bName === trimmedQuery ? 0 : bName.startsWith(trimmedQuery) ? 1 : 2;
      if (aExact !== bExact) return aExact - bExact;
      if (a.available !== b.available) return a.available ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [isSearching, menuItems, trimmedQuery]);

  const activeCategory = useMemo(() => {
    if (selectedCategory === "__frequent__" || selectedCategory === "__all__") {
      return selectedCategory;
    }
    return menuCategories.some(
      (c) => c.toLowerCase() === selectedCategory.toLowerCase()
    )
      ? selectedCategory
      : "__frequent__";
  }, [menuCategories, selectedCategory]);

  const visibleItems = useMemo(() => {
    if (isSearching) return searchResults;
    if (activeCategory === "__frequent__") return frequentItems;
    if (activeCategory === "__all__") {
      return [...menuItems].sort((a, b) => {
        if (a.available !== b.available) return a.available ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    }
    return menuItems
      .filter(
        (item) =>
          (item.category || "").trim().toLowerCase() ===
          activeCategory.toLowerCase()
      )
      .sort((a, b) => {
        if (a.available !== b.available) return a.available ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [activeCategory, frequentItems, isSearching, menuItems, searchResults]);

  const cartItems = useMemo(
    () => Object.values(cart).filter((c) => c.quantity > 0),
    [cart]
  );

  const totals = useMemo(
    () => calculateOrderTotals(cartItems, settings.gstRate),
    [cartItems, settings.gstRate]
  );

  const adjustQty = (item: MenuItem, delta: number) => {
    if (delta > 0 && !item.available) return;
    setFormError("");
    setCreatedSummary(null);
    setCart((prev) => {
      const current = prev[item.id];
      const nextQty = (current?.quantity || 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      }
      return {
        ...prev,
        [item.id]: {
          menuItemId: item.id,
          name: item.name,
          unitPrice: item.price,
          quantity: nextQty,
        },
      };
    });
  };

  const removeCartItem = (menuItemId: string) => {
    const removed = cart[menuItemId];
    setCart((prev) => {
      const copy = { ...prev };
      delete copy[menuItemId];
      return copy;
    });
    if (removed) {
      showToast(`Removed ${removed.name} from cart`, { tone: "info" });
    }
  };

  const [selectedFavouriteId, setSelectedFavouriteId] = useState("");

  const handleFavouriteDropdownChange = (favId: string) => {
    setSelectedFavouriteId(favId);
    if (!favId) {
      return;
    }
    const found = favourites.find((f) => f.id === favId);
    if (found) {
      setCustomerName(found.name);
      setWhatsappNumber(found.whatsappNumber);
      setFormError("");
      showToast(`Selected ${found.name}`, {
        detail: found.whatsappNumber || "Saved regular customer",
        tone: "info",
      });
    }
  };

  const validateOrderForm = () => {
    setFormError("");

    if (cartItems.length === 0) {
      setFormError("Add at least one item to start the order.");
      return false;
    }
    if (!customerName.trim()) {
      setFormError("Enter the customer's name.");
      return false;
    }
    const trimmedPhone = whatsappNumber.trim();
    if (trimmedPhone) {
      const normalizedPhone = normalizeWhatsAppNumber(
        trimmedPhone,
        settings.defaultCountryCode
      );
      if (!normalizedPhone || normalizedPhone.length < 10) {
        setFormError(
          "Enter a valid 10-digit WhatsApp number (or leave blank)."
        );
        return false;
      }
    }
    return true;
  };

  const confirmAndCreateOrder = () => {
    if (!validateOrderForm()) return;

    if (isUnpaid) {
      const credit = createCreditOrder({
        customerName: customerName.trim(),
        whatsappNumber: whatsappNumber.trim(),
        items: cartItems,
        notes: notes.trim() || undefined,
      });

      setCart({});
      setSelectedFavouriteId("");
      setCustomerName("");
      setWhatsappNumber("");
      setNotes("");
      setPaymentMethod("UPI");
      setIsUnpaid(false);
      setQuery("");
      setCreatedSummary({
        id: credit.id,
        orderNumber: credit.orderNumber,
        customerName: credit.customerName,
        total: credit.total,
        paymentLabel: "Unpaid Credit",
        kind: "unpaid",
      });
      showToast(`Added to Unpaid Credits (${credit.orderNumber})`, {
        detail: `${credit.customerName} • ${formatCurrency(
          credit.total,
          settings.currencySymbol,
          true
        )}`,
      });
      return;
    }

    const order = createPendingOrder({
      customerName: customerName.trim(),
      whatsappNumber: whatsappNumber.trim(),
      paymentMethod,
      items: cartItems,
      notes: notes.trim() || undefined,
    });

    setCart({});
    setSelectedFavouriteId("");
    setCustomerName("");
    setWhatsappNumber("");
    setNotes("");
    setPaymentMethod("UPI");
    setIsUnpaid(false);
    setQuery("");
    setCreatedSummary({
      id: order.id,
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      total: order.total,
      paymentLabel: order.paymentMethod,
      kind: "pending",
    });
    showToast(`Order ${order.orderNumber} created`, {
      detail: `${order.customerName} • ${formatCurrency(
        order.total,
        settings.currencySymbol,
        true
      )} (${order.paymentMethod})`,
    });
    if (onOrderCreated) onOrderCreated(order);
  };

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateOrderForm()) {
      showToast("Press & hold Create Order to confirm", {
        tone: "info",
        durationMs: 1800,
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Optional integrated search bar (hidden on Home when Home's top Global Search Bar drives it) */}
      {showSearchInput && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#6E4B43]" />
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search menu items (e.g., Manchurian, Tea)..."
            aria-label="Search menu items"
            className="w-full rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] py-3.5 pl-12 pr-11 text-base font-medium text-[#2D0A0A] placeholder:text-[#96736A] shadow-soft focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#6E4B43] hover:bg-[#FBEADB] hover:text-[#2D0A0A]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* Confirmation Banner after creating order or unpaid credit (auto-hides if Undo cancels) */}
      {createdSummary &&
        ((createdSummary.kind === "pending" &&
          pendingOrders.some((o) => o.id === createdSummary.id)) ||
          (createdSummary.kind === "unpaid" &&
            unpaidCredits.some(
              (c) => c.id === createdSummary.id && !c.deleted
            ))) && (
        <div
          key={createdSummary.id}
          className={`animate-scene-enter flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
            createdSummary.kind === "unpaid"
              ? "border-[#D4802A]/50 bg-[#FFF5E8]"
              : "border-[#10B981]/40 bg-[#E8F6EF]"
          }`}
        >
          <div className="flex items-start gap-3">
            <CheckCircle2
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                createdSummary.kind === "unpaid"
                  ? "text-[#D4802A]"
                  : "text-[#0B5C45]"
              }`}
            />
            <div>
              <p className="text-sm font-extrabold text-[#590505]">
                {createdSummary.kind === "unpaid"
                  ? `Credit ${createdSummary.orderNumber} added to Unpaid Credits`
                  : `Order ${createdSummary.orderNumber} added to Pending Payment`}
              </p>
              <p
                className={`text-xs ${
                  createdSummary.kind === "unpaid"
                    ? "text-[#6E4B43]"
                    : "text-[#0B5C45]"
                }`}
              >
                {createdSummary.customerName} •{" "}
                {formatCurrency(
                  createdSummary.total,
                  settings.currencySymbol,
                  true
                )}{" "}
                ({createdSummary.paymentLabel})
              </p>
            </div>
          </div>
          <Link
            href={createdSummary.kind === "unpaid" ? "/credits" : "/orders"}
            className="inline-flex items-center justify-center gap-1.5 rounded-[10px] bg-[#590505] px-4 py-2 text-xs font-bold text-[#FBE5C8] hover:bg-[#3B0202]"
          >
            <span>
              {createdSummary.kind === "unpaid"
                ? "Open Unpaid Credits"
                : "Open Orders & Billing"}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Frequent Recommendations OR Exact Search Results */}
        <section className="space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {isSearching ? (
                <Search className="h-4 w-4 text-[#590505]" />
              ) : (
                <Sparkles className="h-4 w-4 text-[#D4802A]" />
              )}
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#590505] font-mono">
                {isSearching
                  ? `Search Results (${visibleItems.length})`
                  : activeCategory === "__frequent__"
                  ? `Frequent Recommendations (${visibleItems.length})`
                  : activeCategory === "__all__"
                  ? `All Menu Items (${visibleItems.length})`
                  : `${activeCategory} (${visibleItems.length})`}
              </h2>
            </div>
            {!compactHeader && (
              <Link
                href="/menu"
                className="text-xs font-bold text-[#590505] underline decoration-[#D4802A] underline-offset-4 hover:text-[#7A1515]"
              >
                Edit Menu
              </Link>
            )}
          </div>

          {!isSearching && menuCategories.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedCategory("__frequent__")}
                className={`rounded-full border px-3 py-1 font-mono text-[11px] font-bold transition-colors ${
                  activeCategory === "__frequent__"
                    ? "border-[#590505] bg-[#590505] text-[#FBE5C8]"
                    : "border-[#E5D1C1] bg-[#FFF9F2] text-[#6E4B43] hover:text-[#590505]"
                }`}
              >
                Frequent ({frequentItems.length})
              </button>
              {menuCategories.map((cat) => {
                const count = menuItems.filter(
                  (m) => (m.category || "").trim().toLowerCase() === cat.toLowerCase()
                ).length;
                if (count === 0) return null;
                const active =
                  activeCategory.toLowerCase() === cat.toLowerCase();
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-full border px-3 py-1 font-mono text-[11px] font-bold transition-colors ${
                      active
                        ? "border-[#590505] bg-[#590505] text-[#FBE5C8]"
                        : "border-[#E5D1C1] bg-[#FFF9F2] text-[#6E4B43] hover:text-[#590505]"
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setSelectedCategory("__all__")}
                className={`rounded-full border px-3 py-1 font-mono text-[11px] font-bold transition-colors ${
                  activeCategory === "__all__"
                    ? "border-[#590505] bg-[#590505] text-[#FBE5C8]"
                    : "border-[#E5D1C1] bg-[#FFF9F2] text-[#6E4B43] hover:text-[#590505]"
                }`}
              >
                All Menu ({menuItems.length})
              </button>
            </div>
          )}

          <div
            key={isSearching ? "search-scene" : `cat-scene-${activeCategory}`}
            className="animate-scene-enter"
          >
          {visibleItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E5D1C1] bg-[#FFF9F2] p-6 text-center">
              <p className="text-sm font-bold text-[#2D0A0A]">
                {isSearching
                  ? `No dishes matching "${query.trim()}".`
                  : activeCategory === "__frequent__"
                  ? "No frequent items marked yet."
                  : `No items inside "${activeCategory}".`}
              </p>
              <p className="mt-1 text-xs text-[#6E4B43]">
                {isSearching
                  ? "Try a different dish name or add it in Menu Manager."
                  : activeCategory === "__frequent__"
                  ? "Mark daily staples (Tea, Cigarettes, Fries) in Menu Manager to see them here."
                  : "Assign dishes to this category inside Menu Manager."}
              </p>
              <Link
                href="/menu"
                className="mt-3 inline-flex items-center gap-1.5 rounded-[10px] border border-[#E5D1C1] bg-[#FBEADB] px-3.5 py-2 text-xs font-bold text-[#590505] hover:border-[#590505]/40"
              >
                Go to Menu Manager
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleItems.map((item) => {
                const qtyInCart = cart[item.id]?.quantity || 0;
                const isSoldOut = !item.available;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition-all ${
                      isSoldOut
                        ? "border-[#E5D1C1] bg-[#F2DFCF]/80 opacity-60 grayscale"
                        : qtyInCart > 0
                        ? "border-[#590505] bg-[#F8ECE2] shadow-soft"
                        : "border-[#E5D1C1] bg-[#FFF9F2] shadow-soft"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-[#2D0A0A] truncate">
                          {item.name}
                        </h3>
                        {item.category && (
                          <span className="rounded-full border border-[#E5D1C1] bg-[#FAF2EA] px-2 py-0.5 font-mono text-[10px] font-bold text-[#6E4B43]">
                            {item.category}
                          </span>
                        )}
                        {item.isFrequent && !isSoldOut && (
                          <span className="rounded-full border border-[#D4802A]/40 bg-[#FDECD7] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#590505]">
                            Frequent
                          </span>
                        )}
                        {isSoldOut && (
                          <span className="rounded-full border border-[#EF4444]/30 bg-[#FEE2E2] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#B91C1C]">
                            Sold Out
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <p className="mt-0.5 text-xs text-[#6E4B43] line-clamp-1">
                          {item.description}
                        </p>
                      )}
                      <p className="mt-1 font-mono text-sm font-bold text-[#590505]">
                        {formatCurrency(item.price, settings.currencySymbol)}
                      </p>
                    </div>

                    {/* Immediate +/- Quantity Controls */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isSoldOut || qtyInCart === 0}
                        onClick={() => adjustQty(item, -1)}
                        aria-label={`Decrease ${item.name} quantity`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] text-[#590505] transition-colors hover:bg-[#FBEADB] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span
                        className="min-w-8 text-center font-mono text-sm font-extrabold text-[#2D0A0A]"
                        aria-label={`${item.name} quantity`}
                      >
                        {qtyInCart}
                      </span>
                      <button
                        type="button"
                        disabled={isSoldOut}
                        onClick={() => adjustQty(item, 1)}
                        aria-label={`Increase ${item.name} quantity`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#590505] text-[#FBE5C8] transition-colors hover:bg-[#3B0202] disabled:cursor-not-allowed disabled:bg-[#96736A]"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </section>

        {/* Right: Current Cart, Continuous Order ID, Customer Info & Payment Method */}
        <section className="lg:col-span-5">
          <form
            onSubmit={handleSubmitOrder}
            className="rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-4 shadow-soft space-y-4 sm:p-5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto"
          >
            {/* Header with Continuous Order ID */}
            <div className="flex items-center justify-between border-b border-[#E5D1C1] pb-3">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-[#590505]" />
                <h2 className="text-base font-extrabold text-[#2D0A0A]">
                  Current Order
                </h2>
              </div>
              <div className="rounded-full border border-[#D4802A]/50 bg-[#FDECD7] px-3 py-1">
                <span className="font-mono text-xs font-extrabold text-[#590505]">
                  ID #{nextOrderNumber}
                </span>
              </div>
            </div>

            {/* Cart Items List */}
            {cartItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E5D1C1] bg-[#FBEADB]/70 px-4 py-5 text-center">
                <p className="text-xs font-medium text-[#6E4B43]">
                  Tap <span className="font-bold text-[#590505]">+</span> next to any item to build this order.
                </p>
              </div>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {cartItems.map((ci) => (
                  <div
                    key={ci.menuItemId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E5D1C1] bg-[#FBEADB]/70 px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#2D0A0A] truncate">
                        {ci.name}
                      </p>
                      <p className="font-mono text-xs text-[#6E4B43]">
                        {ci.quantity} ×{" "}
                        {formatCurrency(ci.unitPrice, settings.currencySymbol)} ={" "}
                        <span className="font-bold text-[#590505]">
                          {formatCurrency(
                            ci.unitPrice * ci.quantity,
                            settings.currencySymbol
                          )}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          adjustQty(
                            {
                              id: ci.menuItemId,
                              name: ci.name,
                              description: "",
                              price: ci.unitPrice,
                              available: true,
                              isFrequent: false,
                              createdAt: "",
                              updatedAt: "",
                            },
                            -1
                          )
                        }
                        aria-label={`Decrease ${ci.name}`}
                        className="rounded-lg border border-[#E5D1C1] bg-[#FFF9F2] p-1 text-[#590505] hover:bg-[#F2DFCF]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          adjustQty(
                            {
                              id: ci.menuItemId,
                              name: ci.name,
                              description: "",
                              price: ci.unitPrice,
                              available: true,
                              isFrequent: false,
                              createdAt: "",
                              updatedAt: "",
                            },
                            1
                          )
                        }
                        aria-label={`Increase ${ci.name}`}
                        className="rounded-lg border border-[#E5D1C1] bg-[#FFF9F2] p-1 text-[#590505] hover:bg-[#F2DFCF]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCartItem(ci.menuItemId)}
                        aria-label={`Remove ${ci.name}`}
                        className="rounded-lg p-1 text-[#EF4444] hover:bg-[#FEE2E2]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Totals Summary */}
            <div className="space-y-1.5 rounded-xl bg-[#FBEADB] p-3 text-sm">
              <div className="flex justify-between text-[#6E4B43]">
                <span>Subtotal</span>
                <span className="font-mono font-semibold text-[#2D0A0A]">
                  {formatCurrency(totals.subtotal, settings.currencySymbol, true)}
                </span>
              </div>
              <div className="flex justify-between text-[#6E4B43]">
                <span>GST ({totals.gstRate}%)</span>
                <span className="font-mono font-semibold text-[#2D0A0A]">
                  {formatCurrency(totals.gstAmount, settings.currencySymbol, true)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E5D1C1] pt-1.5 text-base font-extrabold text-[#590505]">
                <span>Total</span>
                <span className="font-mono">
                  {formatCurrency(totals.total, settings.currencySymbol, true)}
                </span>
              </div>
            </div>

            {/* Customer Identification */}
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#6E4B43] font-mono">
                <User className="h-3.5 w-3.5 text-[#D4802A]" />
                <span>Customer Identification</span>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label
                    htmlFor="order-favourite-select"
                    className="block text-xs font-bold text-[#2D0A0A]"
                  >
                    Favourite Customer
                  </label>
                  <Link
                    href="/favourites"
                    className="text-[11px] font-bold text-[#590505] underline decoration-[#D4802A] underline-offset-2 hover:text-[#7A1515]"
                  >
                    {favourites.length > 0 ? "Manage Favourites" : "+ Add Favourite"}
                  </Link>
                </div>
                <select
                  id="order-favourite-select"
                  value={selectedFavouriteId}
                  onChange={(e) =>
                    handleFavouriteDropdownChange(e.target.value)
                  }
                  className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 text-sm font-medium text-[#2D0A0A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
                >
                  <option value="">
                    {favourites.length > 0
                      ? "Select a favourite customer..."
                      : "No favourite customers saved yet..."}
                  </option>
                  {favourites.map((fav) => (
                    <option key={fav.id} value={fav.id}>
                      {fav.whatsappNumber
                        ? `${fav.name} — ${fav.whatsappNumber}`
                        : fav.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="order-customer-name"
                  className="mb-1 block text-xs font-bold text-[#2D0A0A]"
                >
                  Customer Name
                </label>
                <input
                  id="order-customer-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => {
                    setSelectedFavouriteId("");
                    setCustomerName(e.target.value);
                  }}
                  placeholder="e.g., Aarav Sharma"
                  className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 text-sm text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
                />
              </div>
              <div>
                <label
                  htmlFor="order-customer-whatsapp"
                  className="mb-1 block text-xs font-bold text-[#2D0A0A]"
                >
                  WhatsApp Number (Optional)
                </label>
                <input
                  id="order-customer-whatsapp"
                  type="tel"
                  inputMode="tel"
                  value={whatsappNumber}
                  onChange={(e) => {
                    setSelectedFavouriteId("");
                    setWhatsappNumber(e.target.value);
                  }}
                  placeholder="e.g., 9876543210 (optional)"
                  className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 font-mono text-sm text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
                />
              </div>
            </div>

            {/* Customization Notes (Optional) */}
            <div>
              <label
                htmlFor="order-custom-notes"
                className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#2D0A0A]"
              >
                <StickyNote className="h-3.5 w-3.5 text-[#D4802A]" />
                <span>Customization Notes (Optional)</span>
              </label>
              <textarea
                id="order-custom-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Less sugar chai, extra spicy Manchurian, no onion..."
                className="w-full resize-y rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 text-sm text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
              />
            </div>

            {/* Payment Method Checkboxes (UPI, Cash, Both) + Unpaid Credit Checkbox */}
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-[#2D0A0A]">Payment Method</p>
              <div className={isUnpaid ? "opacity-45 pointer-events-none" : ""}>
                <PaymentMethodCheckboxes
                  value={paymentMethod}
                  onChange={setPaymentMethod}
                  namePrefix="new-order-payment"
                />
              </div>

              <label
                htmlFor="new-order-unpaid"
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-all select-none ${
                  isUnpaid
                    ? "border-[#D4802A] bg-[#FFF5E8] shadow-soft"
                    : "border-[#E5D1C1] bg-[#FFF9F2] hover:border-[#590505]/40 hover:bg-[#FBEADB]"
                }`}
              >
                <input
                  id="new-order-unpaid"
                  type="checkbox"
                  checked={isUnpaid}
                  onChange={(e) => setIsUnpaid(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded accent-[#D4802A]"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-[#590505]">
                    Unpaid (Customer Credit / Pay Later)
                  </p>
                  <p className="text-[11px] text-[#6E4B43]">
                    Saves to Unpaid Credits ledger under this customer&apos;s WhatsApp number (or name if blank) so multi-day credits add up cleanly.
                  </p>
                </div>
              </label>
            </div>

            {formError && (
              <p
                role="alert"
                className="rounded-xl border border-[#EF4444]/30 bg-[#FEE2E2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
              >
                {formError}
              </p>
            )}

            <HoldConfirmButton
              label={
                isUnpaid
                  ? `Save Unpaid Credit (${nextOrderNumber})`
                  : `Create Order (${nextOrderNumber})`
              }
              holdingLabel={
                isUnpaid
                  ? `Saving Credit ${nextOrderNumber}...`
                  : `Creating ${nextOrderNumber}...`
              }
              hintText="Hold"
              onBeforeHold={validateOrderForm}
              onComplete={confirmAndCreateOrder}
              onReleaseEarly={() =>
                showToast(
                  isUnpaid
                    ? "Hold briefly to save Unpaid Credit"
                    : "Hold Create Order briefly to confirm",
                  {
                    tone: "info",
                    durationMs: 1700,
                  }
                )
              }
              icon={<ShoppingBag className="h-5 w-5 text-[#D4802A]" />}
              className="w-full min-h-[4.1rem] rounded-2xl px-5 py-4 text-base font-extrabold sm:text-lg"
            />
          </form>
        </section>
      </div>
    </div>
  );
}
