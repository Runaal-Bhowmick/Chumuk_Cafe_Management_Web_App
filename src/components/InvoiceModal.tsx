"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageCircle,
  Printer,
  ReceiptText,
  X,
} from "lucide-react";
import {
  buildWhatsAppInvoiceMessage,
  buildWhatsAppLink,
  calculateOrderTotals,
  formatCurrency,
  formatDisplayDateTime,
  getPreviewAndEBillUrls,
} from "@/lib/format";
import { shortenWithSpooMe } from "@/lib/shortener";
import { useCafeStore } from "@/lib/store";
import type { Order } from "@/lib/types";
import { HoldConfirmButton } from "./HoldConfirmButton";
import { useToast } from "./ToastProvider";

interface InvoiceModalProps {
  order: Order | null;
  onClose: () => void;
  onMarkedPaid?: (completedOrder: Order) => void;
}

export function InvoiceModal({
  order,
  onClose,
  onMarkedPaid,
}: InvoiceModalProps) {
  const { settings, markOrderAsPaid } = useCafeStore();
  const { showToast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [openingWa, setOpeningWa] = useState(false);
  const [shortCache, setShortCache] = useState<{
    key: string;
    previewUrl: string;
    eBillUrl: string;
  }>({ key: "", previewUrl: "", eBillUrl: "" });

  // Recalculate using active settings GST if order is still pending
  const effectiveOrder = useMemo(() => {
    if (!order) return null;
    if (order.status === "completed") return order;
    const totals = calculateOrderTotals(order.items, settings.gstRate);
    return {
      ...order,
      ...totals,
    };
  }, [order, settings.gstRate]);

  const urlPair = useMemo(() => {
    if (!effectiveOrder) return null;
    return getPreviewAndEBillUrls(effectiveOrder, settings);
  }, [effectiveOrder, settings]);

  const shortKey = urlPair
    ? `${urlPair.rawPreviewUrl}::${urlPair.rawEBillUrl}::${settings.spooApiKey || ""}::${settings.spooApiKeyBackup1 || ""}::${settings.spooApiKeyBackup2 || ""}`
    : "";

  useEffect(() => {
    if (!urlPair || !shortKey) return;
    let cancelled = false;
    Promise.all([
      shortenWithSpooMe(urlPair.rawPreviewUrl, settings),
      shortenWithSpooMe(urlPair.rawEBillUrl, settings),
    ]).then(([previewUrl, eBillUrl]) => {
      if (cancelled) return;
      setShortCache({ key: shortKey, previewUrl, eBillUrl });
    });
    return () => {
      cancelled = true;
    };
  }, [settings, shortKey, urlPair]);

  const activeShort = shortCache.key === shortKey ? shortCache : null;

  const whatsappMessage = useMemo(() => {
    if (!effectiveOrder) return "";
    return buildWhatsAppInvoiceMessage(
      effectiveOrder,
      settings,
      activeShort
        ? { previewUrl: activeShort.previewUrl, eBillUrl: activeShort.eBillUrl }
        : undefined
    );
  }, [activeShort, effectiveOrder, settings]);

  const whatsappUrl = useMemo(() => {
    if (!effectiveOrder) return "";
    return buildWhatsAppLink(
      effectiveOrder.whatsappNumber,
      whatsappMessage,
      settings.defaultCountryCode
    );
  }, [effectiveOrder, whatsappMessage, settings.defaultCountryCode]);

  const handleSendWhatsAppClick = async (
    e: React.MouseEvent<HTMLAnchorElement>
  ) => {
    if (!effectiveOrder || !urlPair) return;
    if (activeShort) {
      showToast(`Opening WhatsApp bill for ${effectiveOrder.orderNumber}`, {
        tone: "info",
      });
      return;
    }
    e.preventDefault();
    setOpeningWa(true);
    try {
      const [previewUrl, eBillUrl] = await Promise.all([
        shortenWithSpooMe(urlPair.rawPreviewUrl, settings),
        shortenWithSpooMe(urlPair.rawEBillUrl, settings),
      ]);
      setShortCache({ key: shortKey, previewUrl, eBillUrl });
      const msg = buildWhatsAppInvoiceMessage(effectiveOrder, settings, {
        previewUrl,
        eBillUrl,
      });
      const url = buildWhatsAppLink(
        effectiveOrder.whatsappNumber,
        msg,
        settings.defaultCountryCode
      );
      if (url) {
        showToast(`Opening WhatsApp bill for ${effectiveOrder.orderNumber}`, {
          tone: "info",
        });
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } finally {
      setOpeningWa(false);
    }
  };

  const isOpen = Boolean(effectiveOrder);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!effectiveOrder || typeof document === "undefined") return null;

  const handleMarkPaid = async () => {
    setSubmitting(true);
    try {
      const completed = await markOrderAsPaid(effectiveOrder.id);
      if (completed) {
        showToast(`Order ${completed.orderNumber} marked Paid!`, {
          detail: `${completed.customerName} • ${formatCurrency(
            completed.total,
            settings.currencySymbol,
            true
          )}`,
        });
        if (onMarkedPaid) {
          onMarkedPaid(completed);
        }
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-[#3B0202]/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Invoice for Order ${effectiveOrder.orderNumber}`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-pop flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#E5D1C1] bg-[#FFF9F2] shadow-xl sm:rounded-3xl"
      >
        {/* Modal Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#E5D1C1] bg-[#590505] px-5 py-4 text-[#FBE5C8]">
          <div className="flex items-center gap-2.5">
            <ReceiptText className="h-5 w-5 text-[#D4802A]" />
            <div>
              <h2 className="text-base font-extrabold">
                Digital Invoice • {effectiveOrder.orderNumber}
              </h2>
              <p className="font-mono text-[11px] text-[#FBE5C8]/80">
                {formatDisplayDateTime(
                  effectiveOrder.completedAt || effectiveOrder.createdAt
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invoice popup"
            className="rounded-xl border border-white/15 p-2 text-[#FBE5C8] hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          {/* Customer & Payment Details */}
          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#E5D1C1] bg-[#FBEADB] p-3.5 text-xs">
            <div>
              <p className="font-mono uppercase tracking-wider text-[#6E4B43]">
                Customer
              </p>
              <p className="mt-0.5 text-sm font-bold text-[#2D0A0A]">
                {effectiveOrder.customerName}
              </p>
            </div>
            <div>
              <p className="font-mono uppercase tracking-wider text-[#6E4B43]">
                WhatsApp
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-[#2D0A0A]">
                {effectiveOrder.whatsappNumber || "Not Provided"}
              </p>
            </div>
            <div>
              <p className="font-mono uppercase tracking-wider text-[#6E4B43]">
                Payment Mode
              </p>
              <span className="mt-1 inline-block rounded-full border border-[#D4802A]/40 bg-[#FDECD7] px-2.5 py-0.5 font-mono text-xs font-bold text-[#590505]">
                {effectiveOrder.paymentMethod}
              </span>
            </div>
            <div>
              <p className="font-mono uppercase tracking-wider text-[#6E4B43]">
                Status
              </p>
              <span
                className={`mt-1 inline-block rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                  effectiveOrder.status === "completed"
                    ? "bg-[#E8F6EF] text-[#0B5C45]"
                    : "bg-[#FEF3C7] text-[#92400E]"
                }`}
              >
                {effectiveOrder.status === "completed"
                  ? "Completed Payment"
                  : "Pending Payment"}
              </span>
            </div>
          </div>

          {effectiveOrder.notes?.trim() && (
            <div className="rounded-2xl border border-[#D4802A]/40 bg-[#FDECD7]/60 px-3.5 py-2.5 text-xs">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#590505]">
                Customization Notes
              </p>
              <p className="mt-0.5 whitespace-pre-wrap font-medium text-[#2D0A0A]">
                {effectiveOrder.notes.trim()}
              </p>
            </div>
          )}

          {/* Itemized Bill & GST */}
          <div className="overflow-hidden rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5D1C1] bg-[#FBEADB] font-mono uppercase tracking-wider text-[#6E4B43]">
                <tr>
                  <th className="px-3.5 py-2.5">Item</th>
                  <th className="px-2 py-2.5 text-center">Qty</th>
                  <th className="px-3.5 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5D1C1]/70">
                {effectiveOrder.items.map((item) => (
                  <tr key={item.menuItemId}>
                    <td className="px-3.5 py-2.5">
                      <p className="font-bold text-[#2D0A0A]">{item.name}</p>
                      <p className="font-mono text-[11px] text-[#6E4B43]">
                        {formatCurrency(
                          item.unitPrice,
                          settings.currencySymbol,
                          true
                        )}{" "}
                        each
                      </p>
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono font-bold text-[#2D0A0A]">
                      {item.quantity}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono font-bold text-[#2D0A0A]">
                      {formatCurrency(
                        item.unitPrice * item.quantity,
                        settings.currencySymbol,
                        true
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="space-y-1.5 border-t border-[#E5D1C1] bg-[#FBEADB]/70 px-3.5 py-3 text-sm">
              <div className="flex justify-between text-[#6E4B43]">
                <span>Subtotal</span>
                <span className="font-mono font-semibold text-[#2D0A0A]">
                  {formatCurrency(
                    effectiveOrder.subtotal,
                    settings.currencySymbol,
                    true
                  )}
                </span>
              </div>
              <div className="flex justify-between text-[#6E4B43]">
                <span>GST ({effectiveOrder.gstRate}%)</span>
                <span className="font-mono font-semibold text-[#2D0A0A]">
                  {formatCurrency(
                    effectiveOrder.gstAmount,
                    settings.currencySymbol,
                    true
                  )}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E5D1C1] pt-2 text-base font-extrabold text-[#590505]">
                <span>Grand Total</span>
                <span className="font-mono">
                  {formatCurrency(
                    effectiveOrder.total,
                    settings.currencySymbol,
                    true
                  )}
                </span>
              </div>
            </div>
          </div>

          {/* Pre-formatted WhatsApp Message Preview */}
          <div className="space-y-1.5">
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#6E4B43]">
              WhatsApp Billing Message Preview
            </p>
            <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#E5D1C1] bg-[#FBEADB] p-3 font-mono text-[11px] leading-relaxed text-[#2D0A0A]">
              {whatsappMessage}
            </pre>
          </div>

          {/* Phase 5 & Phase 6 Action Buttons */}
          <div className="flex flex-col gap-3 pt-1">
            <Link
              href={`/invoice/${encodeURIComponent(
                effectiveOrder.orderNumber || effectiveOrder.id
              )}`}
              onClick={onClose}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#590505]/30 bg-[#FBEADB] px-4 py-3 text-sm font-extrabold text-[#590505] transition-colors hover:bg-[#F2DFCF]"
            >
              <Printer className="h-4 w-4 text-[#D4802A]" />
              <span>Open Printable E-Bill / Save PDF</span>
            </Link>

            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => void handleSendWhatsAppClick(e)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#0B5C45] bg-[#E8F6EF] px-4 py-3 text-sm font-extrabold text-[#590505] transition-colors hover:bg-[#D5EFE2]"
              >
                {openingWa ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#0B5C45]" />
                ) : (
                  <MessageCircle className="h-4 w-4 text-[#0B5C45]" />
                )}
                <span>
                  {openingWa
                    ? "Shortening Bill Link..."
                    : "Send via WhatsApp"}
                </span>
                <ExternalLink className="h-3.5 w-3.5 opacity-70" />
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#E5D1C1] bg-[#F2DFCF] px-4 py-3 text-sm font-bold text-[#96736A]"
              >
                {effectiveOrder.whatsappNumber.trim()
                  ? "Invalid WhatsApp Number"
                  : "No WhatsApp Number Provided"}
              </button>
            )}

            {effectiveOrder.status === "pending" && (
              <HoldConfirmButton
                label={submitting ? "Completing..." : "Mark as Paid"}
                holdingLabel="Confirming Payment..."
                hintText="Hold"
                disabled={submitting || effectiveOrder.items.length === 0}
                onComplete={() => void handleMarkPaid()}
                onReleaseEarly={() =>
                  showToast("Hold Mark as Paid briefly to confirm", {
                    tone: "info",
                    durationMs: 1700,
                  })
                }
                icon={
                  submitting ? (
                    <Loader2 className="h-5 w-5 animate-spin text-[#D4802A]" />
                  ) : (
                    <CheckCircle2 className="h-5 w-5 text-[#D4802A]" />
                  )
                }
                className="w-full min-h-[4rem] rounded-2xl px-5 py-4 text-base font-extrabold sm:text-lg"
              />
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
