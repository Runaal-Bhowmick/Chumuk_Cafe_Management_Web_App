"use client";

import React from "react";
import Link from "next/link";
import { ReceiptText } from "lucide-react";
import { BusinessClosedNotice } from "@/components/BusinessStatusControls";
import { OrderBuilder } from "@/components/OrderBuilder";
import { useCafeStore } from "@/lib/store";

export default function NewOrderPage() {
  const { hydrated, businessOpen, pendingOrders } = useCafeStore();
  const isStoreClosed = hydrated && !businessOpen;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#D4802A]">
            Interactive Ordering
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#590505]">
            New Order
          </h1>
        </div>
        <Link
          href="/orders"
          className="inline-flex items-center gap-2 rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2 text-xs font-bold text-[#590505] shadow-soft hover:bg-[#F8ECE2]"
        >
          <ReceiptText className="h-4 w-4 text-[#0B5C45]" />
          <span>Orders &amp; Billing ({pendingOrders.length} Pending)</span>
        </Link>
      </div>

      {isStoreClosed ? (
        <BusinessClosedNotice
          title="Ordering Paused (Business Closed)"
          description="Live syncing and order creation are stopped while Business is Closed. Tap Open Business to resume taking orders."
        />
      ) : (
        <OrderBuilder showSearchInput autoFocusSearch />
      )}
    </div>
  );
}
