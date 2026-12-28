"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { PrintableInvoiceView } from "@/components/PrintableInvoiceView";

const noopSubscribe = () => () => {};
const getClientPathname = () => window.location.pathname || "";
const getServerPathname = () => "";

/**
 * Custom fallback for static hosting (GitHub Pages):
 * Any direct visit to /invoice/<orderId>/ renders the printable e-bill cleanly
 * instead of a 404 page, while other unknown paths show the standard Not Found message.
 */
export default function NotFoundPage() {
  const pathname = useSyncExternalStore(
    noopSubscribe,
    getClientPathname,
    getServerPathname
  );

  if (!pathname) {
    return <div className="min-h-[40vh]" aria-busy="true" />;
  }

  const match = pathname.match(/\/invoice\/([^/?#]+)/i);
  if (match && match[1]) {
    let decodedId = match[1];
    try {
      decodedId = decodeURIComponent(match[1]);
    } catch {
      // keep raw segment
    }
    return <PrintableInvoiceView overrideId={decodedId} />;
  }

  return (
    <div className="mx-auto max-w-md rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-8 text-center shadow-soft space-y-4">
      <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#D4802A]">
        404 • Page Not Found
      </p>
      <h1 className="text-xl font-extrabold text-[#590505]">
        We couldn&apos;t find that page
      </h1>
      <p className="text-xs text-[#6E4B43]">
        Return to Chumuk Cafe Home or open Orders &amp; Billing.
      </p>
      <div className="flex justify-center gap-2.5 pt-1">
        <Link
          href="/"
          className="rounded-xl bg-[#590505] px-4 py-2 text-xs font-extrabold text-[#FBE5C8] hover:bg-[#3B0202]"
        >
          Go Home
        </Link>
        <Link
          href="/orders"
          className="rounded-xl border border-[#E5D1C1] bg-[#FBEADB] px-4 py-2 text-xs font-bold text-[#590505] hover:bg-[#F2DFCF]"
        >
          Orders &amp; Billing
        </Link>
      </div>
    </div>
  );
}
