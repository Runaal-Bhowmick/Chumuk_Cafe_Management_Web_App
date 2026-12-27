"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, Copy, FileSpreadsheet, HelpCircle, Smartphone } from "lucide-react";
import { GOOGLE_APPS_SCRIPT_CODE } from "@/lib/sheets";
import { useToast } from "@/components/ToastProvider";

const WORKFLOW_STEPS = [
  {
    phase: "Phase 1 — Home Screen",
    detail:
      "Track today's running sales total at the top, launch New Order, Orders & Billing, or Add Items, or type straight into the top global search bar.",
  },
  {
    phase: "Phase 2 — Menu Setup & Frequent Items",
    detail:
      "Add dishes with prices and descriptions, flip Available / Sold Out toggles anytime without deleting, and mark daily staples (Tea, Cigarettes, Fries) as Frequent Orders.",
  },
  {
    phase: "Phase 3 — Ordering & Search",
    detail:
      "Frequent staples load automatically before typing. Typing clears recommendations and shows search matches (unavailable items appear greyed out and locked). Enter customer name, WhatsApp number, and pick UPI, Cash, or Both.",
  },
  {
    phase: "Phase 4 — Active Orders & Live Editing",
    detail:
      "Filter the Pending Payment tab by customer name or WhatsApp number. Tap any pending card to add items, change quantities, delete items, or adjust payment mode live.",
  },
  {
    phase: "Phase 5 & 6 — GST Invoice, WhatsApp & Completion",
    detail:
      "Tap Complete Payment to view subtotal, GST, and total. Send the pre-filled itemized message in WhatsApp manually, then tap Mark as Paid to move the card to Completed Payment.",
  },
  {
    phase: "Phase 7 & 8 — 2-Workbook Sync, Resets & Analytics",
    detail:
      "Workbook 1 syncs devices, clears Orders & Billing at 12:00 AM daily, and keeps the current month for Order History plus Daily/Weekly Analytics. At month-end, finished months archive automatically into monthly tabs (e.g. Dec 2026) in Workbook 2 for Monthly/Yearly Analytics and wipe from Workbook 1.",
  },
];

export default function HelpPage() {
  const [copied, setCopied] = useState(false);
  const { showToast } = useToast();

  const copyScript = async () => {
    await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
    setCopied(true);
    showToast("Copied Code.gs script");
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#D4802A]">
          Guide &amp; Setup
        </p>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#590505]">
          Help
        </h1>
      </div>

      {/* 8-Phase Workflow */}
      <section className="rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft space-y-4">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-5 w-5 text-[#590505]" />
          <h2 className="text-base font-extrabold text-[#590505]">
            Workflow Overview
          </h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {WORKFLOW_STEPS.map((step) => (
            <div
              key={step.phase}
              className="rounded-2xl border border-[#E5D1C1] bg-[#FBEADB] p-4"
            >
              <p className="font-mono text-xs font-extrabold text-[#590505]">
                {step.phase}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6E4B43]">
                {step.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Google Sheets Apps Script Guide */}
      <section className="rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-[#0B5C45]" />
            <h2 className="text-base font-extrabold text-[#590505]">
              Google Sheets Setup (4 Steps)
            </h2>
          </div>
          <button
            type="button"
            onClick={copyScript}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#590505] px-3.5 py-2 text-xs font-extrabold text-[#FBE5C8]"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#D4802A]" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#D4802A]" />
            )}
            <span>{copied ? "Copied Code.gs" : "Copy Code.gs"}</span>
          </button>
        </div>

        <ol className="list-decimal space-y-2 pl-5 text-xs leading-relaxed text-[#2D0A0A]">
          <li>
            Create two Google Sheets in the same Google account: <strong>Workbook 1</strong> (Live Sync &amp; Current Month) and <strong>Workbook 2</strong> (Monthly Archive).
          </li>
          <li>
            In <strong>Workbook 1</strong>, open <strong>Extensions &rarr; Apps Script</strong>, replace <code>Code.gs</code> with the script copied above, and click <strong>Save</strong>.
          </li>
          <li>
            Click <strong>Deploy &rarr; New deployment</strong> (or <strong>Manage deployments &rarr; Edit &rarr; New version</strong>), choose{" "}
            <strong>Web app</strong>, set <em>Execute as</em> to{" "}
            <strong>Me</strong>, and set <em>Who has access</em> to{" "}
            <strong>Anyone</strong>. Approve permissions when prompted.
          </li>
          <li>
            Copy Workbook 1&apos;s generated <code>/exec</code> URL and Workbook 2&apos;s Google Sheet URL/ID into{" "}
            <Link
              href="/settings"
              className="font-bold text-[#590505] underline decoration-[#D4802A] underline-offset-4"
            >
              Settings
            </Link>
            , then click <strong>Save Settings</strong>.
          </li>
        </ol>

        <pre className="max-h-56 overflow-auto rounded-2xl border border-[#E5D1C1] bg-[#3B0202] p-4 font-mono text-[11px] leading-relaxed text-[#FBE5C8]">
          {GOOGLE_APPS_SCRIPT_CODE}
        </pre>
      </section>

      {/* PWA Installation Guide */}
      <section className="rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft space-y-2.5">
        <div className="flex items-center gap-2">
          <Smartphone className="h-5 w-5 text-[#D4802A]" />
          <h2 className="text-base font-extrabold text-[#590505]">
            Installing as a PWA App
          </h2>
        </div>
        <ul className="list-disc space-y-1.5 pl-5 text-xs text-[#6E4B43]">
          <li>
            <strong>Android (Chrome / Edge):</strong> Tap the browser menu
            (&#8942;) and choose <strong>Install app</strong> or{" "}
            <strong>Add to Home screen</strong>.
          </li>
          <li>
            <strong>iPhone / iPad (Safari):</strong> Tap the Share button and
            choose <strong>Add to Home Screen</strong>.
          </li>
          <li>
            <strong>Desktop (Chrome / Edge):</strong> Click the install icon in
            the address bar or open{" "}
            <Link
              href="/settings"
              className="font-bold text-[#590505] underline"
            >
              Settings
            </Link>{" "}
            and tap <strong>Install PWA App</strong>.
          </li>
        </ul>
      </section>
    </div>
  );
}
