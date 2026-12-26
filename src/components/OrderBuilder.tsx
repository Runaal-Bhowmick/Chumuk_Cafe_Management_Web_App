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
  Star,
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
import type {
  FavouriteCustomer,
  MenuItem,
  Order,
  OrderItem,
  PaymentMethod,
} from "@/lib/types";
import { PaymentMethodCheckboxes } from "./PaymentMethodCheckboxes";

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
    favourites,
    settings,
    nextOrderNumber,
    createPendingOrder,
  } = useCafeStore();

  const [internalQuery, setInternalQuery] = useState("");
  const query =
    controlledQuery !== undefined ? controlledQuery : internalQuery;
  const setQuery = (next: string) => {
    if (onSearchQueryChange) onSearchQueryChange(next);
    else setInternalQuery(next);
  };

  const [cart, setCart] = useState<Record<string, OrderItem>>({});
  const [customerName, setCustomerName] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("UPI");
  const [formError, setFormError] = useState("");
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);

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
        item.description.toLowerCase().includes(trimmedQuery)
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

  const visibleItems = isSearching ? searchResults : frequentItems;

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
    setCreatedOrder(null);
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
    setCart((prev) => {
      const copy = { ...prev };
      delete copy[menuItemId];
      return copy;
    });
  };

  const matchedFavourite = useMemo(() => {
    const cleanName = customerName.trim().toLowerCase();
    const cleanPhone = whatsappNumber.trim();
    if (!cleanName || !cleanPhone) return null;
    return (
      favourites.find(
        (f) =>
          f.name.trim().toLowerCase() === cleanName &&
          f.whatsappNumber.trim() === cleanPhone
      ) || null
    );
  }, [customerName, favourites, whatsappNumber]);

  const suggestedFavourites = useMemo(() => {
    if (favourites.length === 0 || matchedFavourite) return [];
    const nameQ = customerName.trim().toLowerCase();
    const phoneQ = whatsappNumber.replace(/\D/g, "");
    if (!nameQ && !phoneQ) return favourites.slice(0, 8);
    return favourites
      .filter((fav) => {
        const favName = fav.name.toLowerCase();
        const favPhone = fav.whatsappNumber.replace(/\D/g, "");
        const nameMatch = nameQ ? favName.includes(nameQ) : false;
        const phoneMatch = phoneQ ? favPhone.includes(phoneQ) : false;
        return nameMatch || phoneMatch;
      })
      .slice(0, 8);
  }, [customerName, favourites, matchedFavourite, whatsappNumber]);

  const applyFavouriteCustomer = (fav: FavouriteCustomer) => {
    setCustomerName(fav.name);
    setWhatsappNumber(fav.whatsappNumber);
    setFormError("");
  };

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (cartItems.length === 0) {
      setFormError("Add at least one item to start the order.");
      return;
    }
    if (!customerName.trim()) {
      setFormError("Enter the customer's name.");
      return;
    }
    const normalizedPhone = normalizeWhatsAppNumber(
      whatsappNumber,
      settings.defaultCountryCode
    );
    if (!normalizedPhone || normalizedPhone.length < 10) {
      setFormError("Enter a valid WhatsApp number (e.g. 10-digit mobile number).");
      return;
    }

    const order = createPendingOrder({
      customerName: customerName.trim(),
      whatsappNumber: whatsappNumber.trim(),
      paymentMethod,
      items: cartItems,
    });

    setCart({});
    setCustomerName("");
    setWhatsappNumber("");
    setPaymentMethod("UPI");
    setQuery("");
    setCreatedOrder(order);
    if (onOrderCreated) onOrderCreated(order);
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

      {/* Confirmation Banner after creating order */}
      {createdOrder && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#10B981]/40 bg-[#E8F6EF] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0B5C45]" />
            <div>
              <p className="text-sm font-extrabold text-[#590505]">
                Order #{createdOrder.orderNumber} added to Pending Payment
              </p>
              <p className="text-xs text-[#0B5C45]">
                {createdOrder.customerName} •{" "}
                {formatCurrency(createdOrder.total, settings.currencySymbol, true)}{" "}
                ({createdOrder.paymentMethod})
              </p>
            </div>
          </div>
          <Link
            href="/orders"
            className="inline-flex items-center justify-center gap-1.5 rounded-[10px] bg-[#590505] px-4 py-2 text-xs font-bold text-[#FBE5C8] hover:bg-[#3B0202]"
          >
            <span>Open Orders & Billing</span>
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
                  : `Frequent Recommendations (${visibleItems.length})`}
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

          {visibleItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E5D1C1] bg-[#FFF9F2] p-6 text-center">
              <p className="text-sm font-bold text-[#2D0A0A]">
                {isSearching
                  ? `No dishes matching "${query.trim()}".`
                  : "No frequent items marked yet."}
              </p>
              <p className="mt-1 text-xs text-[#6E4B43]">
                {isSearching
                  ? "Try a different dish name or add it in Menu Manager."
                  : "Mark daily staples (Tea, Cigarettes, Fries) in Menu Manager to see them here."}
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
        </section>

        {/* Right: Current Cart, Continuous Order ID, Customer Info & Payment Method */}
        <section className="lg:col-span-5">
          <form
            onSubmit={handleSubmitOrder}
            className="sticky top-20 rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-4 sm:p-5 shadow-soft space-y-4"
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
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#6E4B43] font-mono">
                  <User className="h-3.5 w-3.5 text-[#D4802A]" />
                  <span>Customer Identification</span>
                </div>
                <Link
                  href="/favourites"
                  className="font-mono text-[11px] font-bold text-[#590505] underline decoration-[#D4802A] underline-offset-4"
                >
                  Favourites ({favourites.length})
                </Link>
              </div>

              {matchedFavourite ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#D4802A]/50 bg-[#FDECD7]/70 px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#590505]">
                    <Star className="h-3.5 w-3.5 fill-[#D4802A] text-[#D4802A]" />
                    <span>Regular: {matchedFavourite.name}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerName("");
                      setWhatsappNumber("");
                    }}
                    className="font-bold text-[#6E4B43] hover:text-[#590505]"
                  >
                    Clear
                  </button>
                </div>
              ) : (
                suggestedFavourites.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#6E4B43]">
                      Favourite Suggestions (Tap to Fill)
                    </p>
                    <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                      {suggestedFavourites.map((fav) => (
                        <button
                          key={fav.id}
                          type="button"
                          onClick={() => applyFavouriteCustomer(fav)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#D4802A]/50 bg-[#FDECD7]/70 px-3 py-1 text-xs font-bold text-[#590505] transition-colors hover:border-[#590505] hover:bg-[#FDECD7]"
                        >
                          <Star className="h-3 w-3 fill-[#D4802A] text-[#D4802A]" />
                          <span>{fav.name}</span>
                          <span className="font-mono text-[10px] text-[#6E4B43]">
                            {fav.whatsappNumber}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )
              )}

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
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g., Aarav Sharma"
                  className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 text-sm text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
                />
              </div>
              <div>
                <label
                  htmlFor="order-customer-whatsapp"
                  className="mb-1 block text-xs font-bold text-[#2D0A0A]"
                >
                  WhatsApp Number
                </label>
                <input
                  id="order-customer-whatsapp"
                  type="tel"
                  inputMode="tel"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="e.g., 9876543210"
                  className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 font-mono text-sm text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
                />
              </div>
            </div>

            {/* Payment Method Checkboxes (UPI, Cash, Both) */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#2D0A0A]">Payment Method</p>
              <PaymentMethodCheckboxes
                value={paymentMethod}
                onChange={setPaymentMethod}
                namePrefix="new-order-payment"
              />
            </div>

            {formError && (
              <p
                role="alert"
                className="rounded-xl border border-[#EF4444]/30 bg-[#FEE2E2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
              >
                {formError}
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-[#590505] px-4 py-3.5 text-sm font-extrabold text-[#FBE5C8] shadow-soft transition-colors hover:bg-[#3B0202] active:scale-[0.99]"
            >
              Create Order #{nextOrderNumber}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
