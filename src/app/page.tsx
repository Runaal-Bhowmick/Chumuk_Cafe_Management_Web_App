"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  PlusCircle,
  ReceiptText,
  Search,
  ShoppingBag,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
  X,
} from "lucide-react";
import {
  BusinessClosedNotice,
  BusinessToggleButton,
} from "@/components/BusinessStatusControls";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { OrderBuilder } from "@/components/OrderBuilder";
import { formatOrderNumber } from "@/lib/format";
import { useCafeStore } from "@/lib/store";

export default function HomePage() {
  const {
    hydrated,
    businessOpen,
    settings,
    todayRevenue,
    todayCompletedCount,
    pendingOrders,
    unpaidCredits,
    nextOrderNumber,
  } = useCafeStore();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchActive, setSearchActive] = useState(false);

  const unpaidTotalDue = (unpaidCredits || [])
    .filter((entry) => !entry.deleted && (!entry.status || entry.status === "unpaid"))
    .reduce((sum, entry) => sum + (Number(entry.total) || 0), 0);

  const isStoreClosed = hydrated && !businessOpen;
  const showInlineOrdering =
    !isStoreClosed && (searchActive || searchQuery.trim().length > 0);

  return (
    <div className="space-y-6">
      {/* Phase 1: Global Search Bar positioned on the top of the home screen */}
      <section aria-label="Global Item Search">
        <div className="relative flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#6E4B43]" />
            <input
              type="search"
              disabled={isStoreClosed}
              value={isStoreClosed ? "" : searchQuery}
              onFocus={() => {
                if (!isStoreClosed) setSearchActive(true);
              }}
              onChange={(e) => {
                if (isStoreClosed) return;
                setSearchQuery(e.target.value);
                if (!searchActive) setSearchActive(true);
              }}
              placeholder={
                isStoreClosed
                  ? "Business closed — tap Open Business to start orders"
                  : "Search dishes to start an order"
              }
              aria-label="Global Search Bar"
              className="w-full rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] py-3.5 pl-12 pr-11 text-base font-medium text-[#2D0A0A] placeholder:text-[#96736A] shadow-soft focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15 disabled:cursor-not-allowed disabled:bg-[#F2DFCF]/60 disabled:opacity-70"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search query"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#6E4B43] hover:bg-[#FBEADB] hover:text-[#2D0A0A]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          {showInlineOrdering && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSearchActive(false);
              }}
              className="shrink-0 rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] px-4 py-3.5 text-sm font-bold text-[#590505] hover:bg-[#F2DFCF]"
            >
              Close
            </button>
          )}
        </div>
      </section>

      {/* Phase 1: Running Sales Total positioned at the top of the dashboard */}
      <section
        aria-label="Running Sales Total"
        className="relative overflow-hidden rounded-3xl border border-[#590505] bg-[#3B0202] p-6 text-[#FBE5C8] shadow-glass"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#D4802A]/35 bg-[#590505] px-3 py-1">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isStoreClosed ? "bg-[#F59E0B]" : "bg-[#10B981]"
                  }`}
                />
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#D4802A]">
                  {isStoreClosed ? "Business Closed" : "Today's sales"}
                </span>
              </div>
              {hydrated && <BusinessToggleButton variant="hero" />}
            </div>
            <p className="mt-3 font-mono text-4xl font-extrabold tracking-tight text-[#FBE5C8] sm:text-5xl">
              <AnimatedNumber
                value={hydrated ? todayRevenue : 0}
                mode="currency"
                currencySymbol={settings.currencySymbol}
                alwaysShowDecimals
              />
            </p>
            <p className="mt-1.5 text-sm text-[#FBE5C8]/80">
              Real-time revenue from{" "}
              <AnimatedNumber
                value={hydrated ? todayCompletedCount : 0}
                className="font-mono font-bold text-[#D4802A]"
              />{" "}
              completed {todayCompletedCount === 1 ? "order" : "orders"} today
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-2xl border border-white/10 bg-[#590505] px-4 py-2.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#FBE5C8]/80">
                Next Order ID
              </p>
              <p className="font-mono text-base font-extrabold text-[#D4802A]">
                {hydrated ? nextOrderNumber : formatOrderNumber(1)}
              </p>
            </div>
            <Link
              href="/orders"
              className="rounded-2xl border border-[#D4802A]/40 bg-[#590505] px-4 py-2.5 transition-colors hover:bg-[#590505]"
            >
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#FBE5C8]/80">
                Pending Queue
              </p>
              <p className="font-mono text-base font-extrabold text-[#FBE5C8]">
                <AnimatedNumber
                  value={hydrated ? pendingOrders.length : 0}
                  suffix=" Active"
                />
              </p>
            </Link>
          </div>
        </div>
      </section>

      {/* Phase 3 Interactive Ordering OR Closed Lock OR 2x2 Primary Action Buttons */}
      {isStoreClosed ? (
        <section
          key="home-closed-scene"
          aria-label="Business Closed Notice"
        >
          <BusinessClosedNotice showReportLinks />
        </section>
      ) : showInlineOrdering ? (
        <section
          key="home-ordering-scene"
          aria-label="Quick Order Search & Builder"
          className="animate-scene-enter rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2]/70 p-4 sm:p-5 shadow-soft"
        >
          <OrderBuilder
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            showSearchInput={false}
          />
        </section>
      ) : (
        /* Phase 1: 2x2 Primary Action Buttons */
        <section
          key="home-actions-scene"
          aria-label="Primary Actions"
          className="animate-scene-enter grid grid-cols-2 gap-3 sm:gap-4"
        >
          <Link
            href="/new-order"
            className="group flex flex-col justify-between rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-4 text-[#2D0A0A] shadow-soft transition-all hover:border-[#590505]/50 hover:bg-[#F8ECE2] active:scale-[0.99] sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDECD7] text-[#590505] sm:h-11 sm:w-11">
                <ShoppingBag className="h-5 w-5 text-[#D4802A] sm:h-6 sm:w-6" />
              </span>
              <PlusCircle className="h-4 w-4 shrink-0 text-[#6E4B43] group-hover:text-[#590505]" />
            </div>
            <div className="mt-4 sm:mt-5">
              <h2 className="text-base font-extrabold tracking-tight text-[#590505] sm:text-lg">
                New Order
              </h2>
              <p className="mt-1 text-xs text-[#6E4B43]">
                Quick frequent items, search dishes &amp; assign Order{" "}
                {hydrated ? nextOrderNumber : formatOrderNumber(1)}
              </p>
            </div>
          </Link>

          <Link
            href="/orders"
            className="group flex flex-col justify-between rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-4 text-[#2D0A0A] shadow-soft transition-all hover:border-[#590505]/50 hover:bg-[#F8ECE2] active:scale-[0.99] sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDECD7] text-[#590505] sm:h-11 sm:w-11">
                <ReceiptText className="h-5 w-5 text-[#D4802A] sm:h-6 sm:w-6" />
              </span>
              <span className="whitespace-nowrap rounded-full border border-[#D4802A]/40 bg-[#FDECD7] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#590505]">
                <AnimatedNumber
                  value={hydrated ? pendingOrders.length : 0}
                  suffix=" Pending"
                />
              </span>
            </div>
            <div className="mt-4 sm:mt-5">
              <h2 className="text-base font-extrabold tracking-tight text-[#590505] sm:text-lg">
                Orders &amp; Billing
              </h2>
              <p className="mt-1 text-xs text-[#6E4B43]">
                Edit active orders, generate GST bills &amp; send via WhatsApp
              </p>
            </div>
          </Link>

          <Link
            href="/menu"
            className="group flex flex-col justify-between rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-4 text-[#2D0A0A] shadow-soft transition-all hover:border-[#590505]/50 hover:bg-[#F8ECE2] active:scale-[0.99] sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDECD7] text-[#590505] sm:h-11 sm:w-11">
                <UtensilsCrossed className="h-5 w-5 text-[#D4802A] sm:h-6 sm:w-6" />
              </span>
              <PlusCircle className="h-4 w-4 shrink-0 text-[#6E4B43] group-hover:text-[#590505]" />
            </div>
            <div className="mt-4 sm:mt-5">
              <h2 className="text-base font-extrabold tracking-tight text-[#590505] sm:text-lg">
                Add Items
              </h2>
              <p className="mt-1 text-xs text-[#6E4B43]">
                Add dishes, toggle Available / Sold Out &amp; mark frequent staples
              </p>
            </div>
          </Link>

          <Link
            href="/credits"
            className="group flex flex-col justify-between rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-4 text-[#2D0A0A] shadow-soft transition-all hover:border-[#590505]/50 hover:bg-[#F8ECE2] active:scale-[0.99] sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDECD7] text-[#590505] sm:h-11 sm:w-11">
                <Wallet className="h-5 w-5 text-[#D4802A] sm:h-6 sm:w-6" />
              </span>
              <span className="whitespace-nowrap rounded-full border border-[#D4802A]/40 bg-[#FDECD7] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#590505]">
                <AnimatedNumber
                  value={hydrated ? unpaidTotalDue : 0}
                  mode="currency"
                  currencySymbol={settings.currencySymbol}
                  suffix=" Due"
                />
              </span>
            </div>
            <div className="mt-4 sm:mt-5">
              <h2 className="text-base font-extrabold tracking-tight text-[#590505] sm:text-lg">
                Unpaid Credits
              </h2>
              <p className="mt-1 text-xs text-[#6E4B43]">
                Track pay-later customer dues, adjust items &amp; settle via WhatsApp
              </p>
            </div>
          </Link>
        </section>
      )}

      {/* Quick status footer strip linking directly to Analytics */}
      <div className="flex items-center justify-between rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] px-4 py-3 text-xs">
        <div className="flex items-center gap-2 text-[#6E4B43]">
          <TrendingUp className="h-4 w-4 text-[#D4802A]" />
          <span>
            {settings.googleScriptUrl
              ? "Google Sheets ledger connected for automatic completion logging."
              : "Connect your Google Sheet in Settings for automated cloud ledger logging."}
          </span>
        </div>
        <Link
          href={settings.googleScriptUrl ? "/analytics" : "/settings"}
          className="shrink-0 font-bold text-[#590505] underline decoration-[#D4802A] underline-offset-4"
        >
          {settings.googleScriptUrl ? "Analytics" : "Setup Sheet"}
        </Link>
      </div>
    </div>
  );
}
