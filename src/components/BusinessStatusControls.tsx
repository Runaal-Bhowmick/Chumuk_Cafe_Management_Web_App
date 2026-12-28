"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  History,
  Lock,
  Power,
  RefreshCw,
  Store,
  X,
} from "lucide-react";
import { useCafeStore } from "@/lib/store";
import { useToast } from "./ToastProvider";

interface BusinessToggleButtonProps {
  variant?: "hero" | "drawer" | "compact";
  onAfterToggle?: () => void;
}

export function BusinessToggleButton({
  variant = "hero",
  onAfterToggle,
}: BusinessToggleButtonProps) {
  const {
    hydrated,
    businessOpen,
    isBusinessToggling,
    pendingOrders,
    openBusiness,
    closeBusiness,
  } = useCafeStore();
  const { showToast } = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleOpen = async () => {
    const ok = await openBusiness();
    if (ok) {
      showToast("Business is now Open", {
        detail: "Live sync and counter operations resumed.",
        tone: "success",
      });
      onAfterToggle?.();
    }
  };

  const handleConfirmClose = async () => {
    const ok = await closeBusiness();
    setConfirmOpen(false);
    if (ok) {
      showToast("Business Closed", {
        detail: "Live polling stopped; 12 AM reset & required Sheets tasks stay active.",
        tone: "info",
      });
      onAfterToggle?.();
    }
  };

  const handleClick = () => {
    if (!hydrated || isBusinessToggling) return;
    if (businessOpen) {
      setConfirmOpen(true);
    } else {
      void handleOpen();
    }
  };

  const buttonClasses =
    variant === "drawer"
      ? businessOpen
        ? "flex w-full items-center justify-between gap-2 rounded-2xl border border-[#EF4444]/35 bg-[#FEE2E2]/80 px-3.5 py-2.5 text-xs font-extrabold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
        : "flex w-full items-center justify-between gap-2 rounded-2xl border border-[#10B981]/40 bg-[#E8F6EF] px-3.5 py-2.5 text-xs font-extrabold text-[#0B5C45] transition-colors hover:bg-[#DCF2E7]"
      : variant === "compact"
      ? businessOpen
        ? "inline-flex items-center gap-1.5 rounded-xl border border-[#EF4444]/40 bg-[#FEE2E2]/90 px-3 py-2 text-xs font-extrabold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
        : "inline-flex items-center gap-1.5 rounded-xl bg-[#0B5C45] px-3.5 py-2 text-xs font-extrabold text-[#FBE5C8] shadow-soft transition-colors hover:bg-[#084433]"
      : businessOpen
      ? "inline-flex items-center gap-2 rounded-2xl border border-[#EF4444]/45 bg-[#590505] px-4 py-2.5 text-xs font-extrabold text-[#FBE5C8] shadow-soft transition-colors hover:bg-[#7A1515]"
      : "inline-flex items-center gap-2 rounded-2xl border border-[#10B981]/50 bg-[#0B5C45] px-4 py-2.5 text-xs font-extrabold text-[#FBE5C8] shadow-soft transition-colors hover:bg-[#084433]";

  return (
    <>
      <button
        type="button"
        disabled={!hydrated || isBusinessToggling}
        onClick={handleClick}
        className={`${buttonClasses} disabled:opacity-60`}
      >
        <span className="inline-flex items-center gap-2">
          {isBusinessToggling ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : businessOpen ? (
            <Power className="h-4 w-4 text-[#FCA5A5]" />
          ) : (
            <Store className="h-4 w-4 text-[#6EE7B7]" />
          )}
          <span>
            {isBusinessToggling
              ? businessOpen
                ? "Closing Business..."
                : "Opening Business..."
              : businessOpen
              ? "Close Business"
              : "Open Business"}
          </span>
        </span>
        {variant === "drawer" && (
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${
              businessOpen
                ? "bg-[#B91C1C] text-white"
                : "bg-[#0B5C45] text-[#FBE5C8]"
            }`}
          >
            {businessOpen ? "Open" : "Closed"}
          </span>
        )}
      </button>

      {confirmOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B0202]/65 p-4 backdrop-blur-sm animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            aria-label="Close Business Confirmation"
          >
            <div className="w-full max-w-md rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-2xl animate-modal-pop space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FEE2E2] text-[#B91C1C]">
                    <Power className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-base font-extrabold text-[#590505]">
                      Close Business for Today?
                    </h2>
                    <p className="text-xs text-[#6E4B43]">
                      Pause live syncing &amp; counter ordering until reopened
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  aria-label="Cancel closing business"
                  className="rounded-xl p-1.5 text-[#6E4B43] hover:bg-[#FBEADB] hover:text-[#590505]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {pendingOrders.length > 0 && (
                <div className="flex items-start gap-2 rounded-2xl border border-[#D4802A]/50 bg-[#FFF5E8] p-3 text-xs text-[#590505]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D4802A]" />
                  <span>
                    You still have{" "}
                    <strong>
                      {pendingOrders.length} pending{" "}
                      {pendingOrders.length === 1 ? "order" : "orders"}
                    </strong>{" "}
                    in Orders &amp; Billing. They will flush to Google Sheets and stay paused until you reopen (or archive at 12:00 AM).
                  </span>
                </div>
              )}

              <ul className="space-y-1.5 rounded-2xl border border-[#E5D1C1] bg-[#FBEADB]/60 p-3.5 text-xs text-[#2D0A0A]">
                <li>
                  • <strong>Stops:</strong> 4-second live background sync and New Order / Orders &amp; Billing / Menu edits.
                </li>
                <li>
                  • <strong>Keeps running:</strong> Unsynced flush before sleep, automatic <strong>12:00 AM reset &amp; refresh</strong>, and required Google Sheets ledger/archive updates.
                </li>
              </ul>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isBusinessToggling}
                  onClick={() => setConfirmOpen(false)}
                  className="rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-4 py-2.5 text-xs font-bold text-[#590505] hover:bg-[#FBEADB]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isBusinessToggling}
                  onClick={() => void handleConfirmClose()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#B91C1C] px-4 py-2.5 text-xs font-extrabold text-white shadow-soft hover:bg-[#991B1B] disabled:opacity-50"
                >
                  {isBusinessToggling ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Power className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isBusinessToggling
                      ? "Flushing & Closing..."
                      : "Confirm Close Business"}
                  </span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

interface BusinessClosedNoticeProps {
  title?: string;
  description?: string;
  showReportLinks?: boolean;
}

export function BusinessClosedNotice({
  title = "Business is Currently Closed",
  description = "Live background syncing and counter operations are paused to save script calls. Automatic 12:00 AM reset and required Google Sheets backend updates remain active.",
  showReportLinks = false,
}: BusinessClosedNoticeProps) {
  return (
    <div className="animate-scene-enter rounded-3xl border border-[#590505]/25 bg-[#FFF9F2] p-5 sm:p-6 shadow-soft space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#E5D1C1] bg-[#F2DFCF] text-[#590505]">
            <Lock className="h-5 w-5 text-[#D4802A]" />
          </span>
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#D4802A]">
              Store Paused • 12 AM Reset Active
            </p>
            <h2 className="text-lg font-extrabold tracking-tight text-[#590505]">
              {title}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#6E4B43]">
              {description}
            </p>
          </div>
        </div>

        <div className="shrink-0">
          <BusinessToggleButton variant="hero" />
        </div>
      </div>

      {showReportLinks && (
        <div className="flex flex-wrap gap-2.5 border-t border-[#E5D1C1] pt-3.5">
          <Link
            href="/history"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5D1C1] bg-[#FBEADB] px-3.5 py-2 text-xs font-bold text-[#590505] hover:bg-[#F2DFCF]"
          >
            <History className="h-3.5 w-3.5 text-[#D4802A]" />
            <span>View Order History</span>
          </Link>
          <Link
            href="/analytics"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5D1C1] bg-[#FBEADB] px-3.5 py-2 text-xs font-bold text-[#590505] hover:bg-[#F2DFCF]"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#D4802A]" />
            <span>View Analytics</span>
          </Link>
        </div>
      )}
    </div>
  );
}
