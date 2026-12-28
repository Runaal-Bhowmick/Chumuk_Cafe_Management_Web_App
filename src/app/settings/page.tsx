"use client";

import React, { useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  Smartphone,
  Upload,
} from "lucide-react";
import { BusinessToggleButton } from "@/components/BusinessStatusControls";
import { DEFAULT_SPOO_API_KEY, shortenWithSpooMe } from "@/lib/shortener";
import { withBasePath } from "@/lib/basePath";
import { formatOrderNumber } from "@/lib/format";
import { GOOGLE_APPS_SCRIPT_CODE, testSheetConnection } from "@/lib/sheets";
import {
  DEFAULT_AUTH_PASSWORD,
  DEFAULT_AUTH_USERNAME,
  useCafeStore,
} from "@/lib/store";
import { useToast } from "@/components/ToastProvider";

interface SettingsDraft {
  cafeName?: string;
  logoText?: string;
  logoImageUrl?: string;
  showHeaderLogoText?: boolean;
  currencySymbol?: string;
  gstRate?: string;
  defaultCountryCode?: string;
  googleScriptUrl?: string;
  archiveSpreadsheetInput?: string;
  nextOrderSequence?: string;
  instagramUrl?: string;
  googleBusinessUrl?: string;
  whatsappPreviewUrl?: string;
  siteBaseUrl?: string;
  spooApiKey?: string;
  authUsername?: string;
  authPassword?: string;
}

export default function SettingsPage() {
  const {
    hydrated,
    businessOpen,
    settings,
    authUser,
    logout,
    liveSyncStatus,
    syncNow,
    updateSettings,
    syncAllPendingToSheet,
    archiveFinishedMonthsNow,
    canInstallPwa,
    isStandalone,
    promptInstallPwa,
    exportBackupData,
    importBackupData,
    resetDemoMenu,
  } = useCafeStore();
  const { showToast } = useToast();

  const [draft, setDraft] = useState<SettingsDraft>({});
  const cafeName = draft.cafeName ?? settings.cafeName;
  const logoText = draft.logoText ?? settings.logoText;
  const logoImageUrl = draft.logoImageUrl ?? settings.logoImageUrl;
  const showHeaderLogoText =
    draft.showHeaderLogoText ?? Boolean(settings.showHeaderLogoText);
  const currencySymbol = draft.currencySymbol ?? settings.currencySymbol;
  const gstRate = draft.gstRate ?? String(settings.gstRate);
  const defaultCountryCode =
    draft.defaultCountryCode ?? settings.defaultCountryCode;
  const googleScriptUrl = draft.googleScriptUrl ?? settings.googleScriptUrl;
  const archiveSpreadsheetInput =
    draft.archiveSpreadsheetInput ?? settings.archiveSpreadsheetInput;
  const nextOrderSequence =
    draft.nextOrderSequence ?? String(settings.nextOrderSequence);
  const instagramUrl =
    draft.instagramUrl ?? (settings.instagramUrl || "");
  const googleBusinessUrl =
    draft.googleBusinessUrl ?? (settings.googleBusinessUrl || "");
  const whatsappPreviewUrl =
    draft.whatsappPreviewUrl ?? (settings.whatsappPreviewUrl || "");
  const siteBaseUrl = draft.siteBaseUrl ?? (settings.siteBaseUrl || "");
  const spooApiKey =
    draft.spooApiKey ?? (settings.spooApiKey ?? DEFAULT_SPOO_API_KEY);
  const authUsername =
    draft.authUsername ?? (settings.authUsername || DEFAULT_AUTH_USERNAME);
  const authPassword =
    draft.authPassword ?? (settings.authPassword || DEFAULT_AUTH_PASSWORD);

  const [savedBanner, setSavedBanner] = useState(false);
  const [showSpooKey, setShowSpooKey] = useState(false);
  const [shorteningPreview, setShorteningPreview] = useState(false);
  const [testingSheet, setTestingSheet] = useState(false);
  const [sheetStatus, setSheetStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedSyncLink, setCopiedSyncLink] = useState(false);
  const [backupMessage, setBackupMessage] = useState("");

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedGst = Math.max(0, Number(gstRate) || 0);
    const parsedSeq = Math.max(1, Math.floor(Number(nextOrderSequence) || 1));
    const trimmedKey = spooApiKey.trim() || DEFAULT_SPOO_API_KEY;

    const [shortIg, shortGoogle, shortPreview] = await Promise.all([
      instagramUrl.trim()
        ? shortenWithSpooMe(instagramUrl.trim(), trimmedKey)
        : Promise.resolve(""),
      googleBusinessUrl.trim()
        ? shortenWithSpooMe(googleBusinessUrl.trim(), trimmedKey)
        : Promise.resolve(""),
      whatsappPreviewUrl.trim()
        ? shortenWithSpooMe(whatsappPreviewUrl.trim(), trimmedKey)
        : Promise.resolve(""),
    ]);

    updateSettings({
      cafeName: cafeName.trim() || "Chumuk Cafe",
      logoText: logoText.trim() || "CHUMUK",
      logoImageUrl: logoImageUrl.trim(),
      showHeaderLogoText,
      currencySymbol: currencySymbol.trim() || "₹",
      gstRate: parsedGst,
      defaultCountryCode: defaultCountryCode.replace(/\D/g, "") || "91",
      googleScriptUrl: googleScriptUrl.trim(),
      archiveSpreadsheetInput: archiveSpreadsheetInput.trim(),
      nextOrderSequence: parsedSeq,
      instagramUrl: shortIg,
      googleBusinessUrl: shortGoogle,
      whatsappPreviewUrl: shortPreview,
      siteBaseUrl: siteBaseUrl.trim(),
      spooApiKey: trimmedKey,
      authUsername: authUsername.trim() || DEFAULT_AUTH_USERNAME,
      authPassword: authPassword || DEFAULT_AUTH_PASSWORD,
    });
    setDraft({});
    setSavedBanner(true);
    showToast("Settings saved & links shortened cleanly");
    setTimeout(() => setSavedBanner(false), 3000);
  };

  const handleShortenPreviewNow = async () => {
    const trimmedKey = spooApiKey.trim() || DEFAULT_SPOO_API_KEY;
    const cleanBase = (
      siteBaseUrl.trim() ||
      "https://runaal-bhowmick.github.io/Chumuk_Cafe_Management_Web_App"
    ).replace(/\/+$/, "");
    const targetUrl = whatsappPreviewUrl.trim() || `${cleanBase}/preview.html`;
    setShorteningPreview(true);
    try {
      const short = await shortenWithSpooMe(targetUrl, trimmedKey);
      setDraft((d) => ({ ...d, whatsappPreviewUrl: short }));
      if (short !== targetUrl) {
        showToast(`Preview link shortened: ${short}`);
      } else {
        showToast("Could not shorten right now — check URL & API key", {
          tone: "error",
        });
      }
    } finally {
      setShorteningPreview(false);
    }
  };

  const handleTestSheet = async () => {
    setTestingSheet(true);
    setSheetStatus(null);
    try {
      const res = await testSheetConnection(
        googleScriptUrl,
        archiveSpreadsheetInput
      );
      setSheetStatus(res);
      showToast(res.ok ? "Google Sheets connected!" : res.message, {
        tone: res.ok ? "success" : "error",
      });
    } finally {
      setTestingSheet(false);
    }
  };

  const handleArchiveMonths = async () => {
    setTestingSheet(true);
    setSheetStatus(null);
    try {
      const res = await archiveFinishedMonthsNow();
      if (!res.ok) {
        const msg = res.error || "Failed to archive past months.";
        setSheetStatus({ ok: false, message: msg });
        showToast(msg, { tone: "error" });
      } else if (res.skippedNoWorkbook2) {
        const msg =
          "Save your Workbook 2 (Archive Sheet) URL or ID first before archiving.";
        setSheetStatus({ ok: false, message: msg });
        showToast(msg, { tone: "error" });
      } else {
        const msg =
          res.archivedCount > 0
            ? `Archived ${res.archivedCount} past-month order(s) to Workbook 2 and cleared them from Workbook 1.`
            : "No past-month orders pending in Workbook 1 SalesLedger.";
        setSheetStatus({ ok: true, message: msg });
        showToast(
          res.archivedCount > 0
            ? `Archived ${res.archivedCount} order(s) to Workbook 2`
            : "No past-month orders to archive",
          { tone: res.archivedCount > 0 ? "success" : "info" }
        );
      }
    } finally {
      setTestingSheet(false);
    }
  };

  const handleSyncPending = async () => {
    setTestingSheet(true);
    try {
      const res = await syncAllPendingToSheet();
      const msg = `Synced ${res.synced} pending order(s)${
        res.failed ? `, ${res.failed} failed` : ""
      }.`;
      setSheetStatus({
        ok: res.failed === 0,
        message: msg,
      });
      showToast(msg, { tone: res.failed === 0 ? "success" : "error" });
    } finally {
      setTestingSheet(false);
    }
  };

  const handleCopyScript = async () => {
    await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
    setCopiedScript(true);
    showToast("Copied Code.gs script");
    setTimeout(() => setCopiedScript(false), 2500);
  };

  const handleCopySyncLink = async () => {
    const cleanUrl = googleScriptUrl.trim();
    if (!cleanUrl || typeof window === "undefined") return;
    const target = `${window.location.origin}${withBasePath("/")}?sheet=${encodeURIComponent(
      cleanUrl
    )}`;
    await navigator.clipboard.writeText(target);
    setCopiedSyncLink(true);
    showToast("Device sync link copied");
    setTimeout(() => setCopiedSyncLink(false), 2500);
  };

  const handleExport = () => {
    const data = exportBackupData();
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chumuk-cafe-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("JSON backup downloaded");
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importBackupData(text);
    setDraft({});
    setBackupMessage(res.message);
    showToast(res.message, { tone: res.ok ? "success" : "error" });
    e.target.value = "";
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#D4802A]">
          Configuration &amp; Sync
        </p>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#590505]">
          Settings
        </h1>
      </div>

      {savedBanner && (
        <div className="flex items-center gap-2 rounded-2xl border border-[#10B981]/40 bg-[#E8F6EF] px-4 py-3 text-sm font-bold text-[#590505]">
          <CheckCircle2 className="h-4 w-4 text-[#0B5C45]" />
          <span>Settings saved cleanly.</span>
        </div>
      )}

      {/* PWA Install Card */}
      <section className="flex flex-col gap-3 rounded-3xl border border-[#590505] bg-[#3B0202] p-5 text-[#FBE5C8] shadow-soft sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D4802A]/40 bg-[#590505]">
            <Smartphone className="h-5 w-5 text-[#D4802A]" />
          </span>
          <div>
            <h2 className="text-base font-extrabold">PWA App Installation</h2>
            <p className="mt-0.5 text-xs text-[#FBE5C8]/80">
              {isStandalone
                ? "Running as an installed standalone PWA."
                : canInstallPwa
                ? "Ready to install directly to your home screen or desktop."
                : "Use your browser menu (Install App / Add to Home Screen) to install offline."}
            </p>
          </div>
        </div>
        {canInstallPwa && (
          <button
            type="button"
            onClick={async () => {
              const accepted = await promptInstallPwa();
              showToast(
                accepted ? "Chumuk Cafe PWA installed!" : "Install prompt closed",
                { tone: accepted ? "success" : "info" }
              );
            }}
            className="shrink-0 rounded-xl bg-[#D4802A] px-4 py-2.5 text-xs font-extrabold text-[#3B0202] hover:bg-[#E39543]"
          >
            Install PWA App
          </button>
        )}
      </section>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Brand & Header Logo Placeholder */}
        <section className="space-y-4 rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft">
          <h2 className="text-base font-extrabold text-[#590505]">
            Cafe Branding &amp; Header Logo
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#2D0A0A]">
                Cafe Name (WhatsApp &amp; Invoice Header)
              </label>
              <input
                type="text"
                value={cafeName}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, cafeName: e.target.value }))
                }
                className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 text-sm focus:border-[#590505] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#2D0A0A]">
                Header Logo Placeholder Text
              </label>
              <input
                type="text"
                value={logoText}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, logoText: e.target.value }))
                }
                className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 text-sm focus:border-[#590505] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#2D0A0A]">
              Logo Image Path or URL
            </label>
            <input
              type="text"
              value={logoImageUrl}
              onChange={(e) =>
                setDraft((d) => ({ ...d, logoImageUrl: e.target.value }))
              }
              placeholder="/logo.jpg (leave blank to use default /logo.jpg)"
              className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 text-sm placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
            />
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5D1C1] bg-[#FBEADB]/70 px-3.5 py-2.5 text-xs font-bold text-[#2D0A0A]">
            <input
              type="checkbox"
              checked={showHeaderLogoText}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  showHeaderLogoText: e.target.checked,
                }))
              }
              className="h-4 w-4 accent-[#590505]"
            />
            <span>
              Show text next to header logo (leave unchecked for Logo Only)
            </span>
          </label>
        </section>

        {/* E-Bill Links, Preview & spoo.me Shortener API */}
        <section className="space-y-4 rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#D4802A]" />
                <h2 className="text-base font-extrabold text-[#590505]">
                  spoo.me API Key, Instagram &amp; G Business URLs
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-[#6E4B43]">
                Update your link shortener API key, Instagram URL, and Google Business review link below. Saving automatically shortens all E-Bill &amp; Preview URLs via <code>spoo.me</code>.
              </p>
            </div>
          </div>

          <div className="grid gap-4">
            {/* 1. spoo.me API Key Placeholder */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="settings-spoo-api-key"
                  className="block text-xs font-bold text-[#2D0A0A]"
                >
                  spoo.me API Key
                </label>
                <div className="flex items-center gap-2">
                  {spooApiKey !== DEFAULT_SPOO_API_KEY && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          spooApiKey: DEFAULT_SPOO_API_KEY,
                        }))
                      }
                      className="text-[11px] font-bold text-[#D4802A] hover:text-[#590505]"
                    >
                      Use Default Key
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, spooApiKey: "" }))}
                    className="text-[11px] font-bold text-[#6E4B43] hover:text-[#590505]"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  id="settings-spoo-api-key"
                  type={showSpooKey ? "text" : "password"}
                  value={spooApiKey}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, spooApiKey: e.target.value }))
                  }
                  placeholder="Enter your spoo.me API key (e.g., spoo_...)"
                  className="min-w-0 flex-1 rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 font-mono text-xs text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowSpooKey((prev) => !prev)}
                  aria-label={showSpooKey ? "Hide API key" : "Show API key"}
                  className="inline-flex shrink-0 items-center justify-center rounded-xl border border-[#E5D1C1] bg-[#FAF2EA] px-3 text-xs font-bold text-[#590505] hover:bg-[#F2DFCF]"
                >
                  {showSpooKey ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-[#6E4B43]">
                Used with <code>spoo.me/api/v1/shorten</code> for E-Bill, Preview, Instagram, and G Business links. Leaving blank falls back to the built-in default key on save.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {/* 2. Instagram URL Placeholder */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label
                    htmlFor="settings-instagram-url"
                    className="block text-xs font-bold text-[#2D0A0A]"
                  >
                    Instagram URL (for E-Bill Follow link)
                  </label>
                  {instagramUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({ ...d, instagramUrl: "" }))
                      }
                      className="text-[11px] font-bold text-[#6E4B43] hover:text-[#590505]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  id="settings-instagram-url"
                  type="url"
                  value={instagramUrl}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, instagramUrl: e.target.value }))
                  }
                  placeholder="https://www.instagram.com/yourcafe/"
                  className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 text-xs text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
                />
              </div>

              {/* 3. Google Business URL Placeholder */}
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label
                    htmlFor="settings-google-business-url"
                    className="block text-xs font-bold text-[#2D0A0A]"
                  >
                    G Business URL (for E-Bill Ratings link)
                  </label>
                  {googleBusinessUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({ ...d, googleBusinessUrl: "" }))
                      }
                      className="text-[11px] font-bold text-[#6E4B43] hover:text-[#590505]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  id="settings-google-business-url"
                  type="url"
                  value={googleBusinessUrl}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, googleBusinessUrl: e.target.value }))
                  }
                  placeholder="https://g.page/r/your-review-link"
                  className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 text-xs text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#2D0A0A]">
                  WhatsApp Preview Link (placed first in WA bill &amp; credit statements)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="url"
                    value={whatsappPreviewUrl}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        whatsappPreviewUrl: e.target.value,
                      }))
                    }
                    placeholder="https://runaal-bhowmick.github.io/Chumuk_Cafe_Management_Web_App/preview.html"
                    className="min-w-0 flex-1 rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 font-mono text-xs text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleShortenPreviewNow}
                    disabled={shorteningPreview}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#D4802A]/60 bg-[#FAF2EA] px-3.5 py-2.5 text-xs font-bold text-[#590505] transition-colors hover:bg-[#F2DFCF] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Link2
                      className={`h-3.5 w-3.5 ${
                        shorteningPreview ? "animate-spin" : ""
                      }`}
                    />
                    <span>
                      {shorteningPreview ? "Shortening..." : "Shorten via spoo.me"}
                    </span>
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-[#6E4B43]">
                  Your <code>.../preview.html</code> Open Graph page link is automatically shortened with <code>spoo.me</code> so WhatsApp renders the Chumuk logo card first, followed by the shortened E-Bill URL.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#2D0A0A]">
                  Hosted Site Base URL (for E-Bill link)
                </label>
                <input
                  type="url"
                  value={siteBaseUrl}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, siteBaseUrl: e.target.value }))
                  }
                  placeholder="https://runaal-bhowmick.github.io/Chumuk_Cafe_Management_Web_App"
                  className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 font-mono text-xs text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-[#6E4B43]">
                Links shorten live via <code>spoo.me</code> when saved.
              </p>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#590505] px-4 py-2 text-xs font-extrabold text-[#FBE5C8] shadow-soft hover:bg-[#3B0202]"
              >
                <Save className="h-3.5 w-3.5 text-[#D4802A]" />
                <span>Save API &amp; Links</span>
              </button>
            </div>
          </div>
        </section>

        {/* Billing, GST & Continuous Order ID */}
        <section className="space-y-4 rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft">
          <h2 className="text-base font-extrabold text-[#590505]">
            Billing, GST &amp; Continuous Order ID
          </h2>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#2D0A0A]">
                Currency Symbol
              </label>
              <input
                type="text"
                value={currencySymbol}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, currencySymbol: e.target.value }))
                }
                className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 font-mono text-sm focus:border-[#590505] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#2D0A0A]">
                Default GST (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={gstRate}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, gstRate: e.target.value }))
                }
                className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 font-mono text-sm focus:border-[#590505] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#2D0A0A]">
                WhatsApp Country Code
              </label>
              <input
                type="text"
                value={defaultCountryCode}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    defaultCountryCode: e.target.value,
                  }))
                }
                placeholder="91"
                className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 font-mono text-sm focus:border-[#590505] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#2D0A0A]">
                Next Continuous Order #
              </label>
              <input
                type="number"
                min="1"
                value={nextOrderSequence}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    nextOrderSequence: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 font-mono text-sm focus:border-[#590505] focus:outline-none"
              />
              <p className="mt-1 font-mono text-[11px] text-[#6E4B43]">
                Preview: #{formatOrderNumber(Number(nextOrderSequence) || 1)}
              </p>
            </div>
          </div>
        </section>

        {/* Google Sheets Backend Ledger Integration */}
        <section className="space-y-4 rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-extrabold text-[#590505]">
                2-Workbook Google Sheets Sync &amp; Archive (Phase 7 &amp; 8)
              </h2>
              <p className="mt-1 text-xs text-[#6E4B43]">
                <strong>Workbook 1</strong> handles cross-device live sync, 12:00 AM
                daily Orders &amp; Billing reset, Order History, and Daily/Weekly
                Analytics. At month-end, finished months move automatically to{" "}
                <strong>Workbook 2</strong> (monthly tabs like <code>Dec 2026</code>
                ) for Monthly/Yearly Analytics and clear from Workbook 1.
              </p>
              {settings.googleScriptUrl && (
                <p
                  className={`mt-1.5 font-mono text-[11px] font-bold ${
                    !hydrated || businessOpen
                      ? "text-[#0B5C45]"
                      : "text-[#B91C1C]"
                  }`}
                >
                  Sync Status:{" "}
                  {hydrated && !businessOpen
                    ? "Paused — Business Closed (12 AM reset active)"
                    : liveSyncStatus.state === "syncing"
                    ? "Syncing..."
                    : liveSyncStatus.lastSyncedAt
                    ? `Live (${liveSyncStatus.lastSyncedAt})`
                    : "Ready"}
                </p>
              )}
            </div>
            {hydrated && <BusinessToggleButton variant="compact" />}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#2D0A0A]">
              Workbook 1 — Google Apps Script Web App URL
            </label>
            <input
              type="url"
              value={googleScriptUrl}
              onChange={(e) =>
                setDraft((d) => ({ ...d, googleScriptUrl: e.target.value }))
              }
              placeholder="https://script.google.com/macros/s/.../exec"
              className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 font-mono text-xs text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-[#2D0A0A]">
              Workbook 2 — Archive Google Sheet URL or ID (Monthly/Yearly Analytics)
            </label>
            <input
              type="text"
              value={archiveSpreadsheetInput}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  archiveSpreadsheetInput: e.target.value,
                }))
              }
              placeholder="https://docs.google.com/spreadsheets/d/.../edit or Sheet ID"
              className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 font-mono text-xs text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-[#6E4B43]">
              Keep both Workbooks under the same Google account and approve permissions when deploying <code>Code.gs</code>.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={testingSheet}
              onClick={handleTestSheet}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5D1C1] bg-[#FBEADB] px-3.5 py-2 text-xs font-bold text-[#590505] hover:bg-[#F8ECE2]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${testingSheet ? "animate-spin" : ""}`}
              />
              <span>Test Connection</span>
            </button>

            <button
              type="button"
              disabled={testingSheet || !googleScriptUrl.trim()}
              onClick={async () => {
                const ok = await syncNow();
                showToast(
                  ok
                    ? "Devices synced with Workbook 1"
                    : "Sync failed — check Workbook 1 URL",
                  { tone: ok ? "success" : "error" }
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5D1C1] bg-[#FBEADB] px-3.5 py-2 text-xs font-bold text-[#590505] hover:bg-[#F8ECE2] disabled:opacity-40"
            >
              <span>Sync Devices Now</span>
            </button>

            <button
              type="button"
              disabled={testingSheet || !googleScriptUrl.trim()}
              onClick={handleSyncPending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5D1C1] bg-[#FBEADB] px-3.5 py-2 text-xs font-bold text-[#590505] hover:bg-[#F8ECE2] disabled:opacity-40"
            >
              <span>Sync Unsynced Orders</span>
            </button>

            <button
              type="button"
              disabled={
                testingSheet ||
                !googleScriptUrl.trim() ||
                !archiveSpreadsheetInput.trim()
              }
              onClick={handleArchiveMonths}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5D1C1] bg-[#FBEADB] px-3.5 py-2 text-xs font-bold text-[#590505] hover:bg-[#F8ECE2] disabled:opacity-40"
            >
              <span>Archive Past Months Now</span>
            </button>

            <button
              type="button"
              disabled={!googleScriptUrl.trim()}
              onClick={handleCopySyncLink}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4802A]/50 bg-[#FDECD7] px-3.5 py-2 text-xs font-bold text-[#590505] disabled:opacity-40"
            >
              {copiedSyncLink ? (
                <Check className="h-3.5 w-3.5 text-[#0B5C45]" />
              ) : (
                <Link2 className="h-3.5 w-3.5 text-[#D4802A]" />
              )}
              <span>
                {copiedSyncLink
                  ? "Copied Device Sync Link"
                  : "Copy Sync Link for Other Devices"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4802A]/50 bg-[#FDECD7] px-3.5 py-2 text-xs font-bold text-[#590505]"
            >
              {copiedScript ? (
                <Check className="h-3.5 w-3.5 text-[#0B5C45]" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#D4802A]" />
              )}
              <span>
                {copiedScript ? "Copied Code.gs" : "Copy Code.gs Script"}
              </span>
            </button>
          </div>

          {settings.googleScriptUrl &&
            liveSyncStatus.state === "synced" &&
            (!liveSyncStatus.syncVersion || liveSyncStatus.syncVersion < 9) && (
              <p className="rounded-xl border border-[#D4802A]/50 bg-[#FFF5E8] px-3.5 py-2 text-xs font-bold text-[#590505]">
                Your connected Apps Script deployment is older than Sync v9. Click &ldquo;Copy Code.gs Script&rdquo;, paste into Apps Script, and choose Deploy → Manage deployments → Edit → New version → Deploy.
              </p>
            )}

          {sheetStatus && (
            <p
              className={`rounded-xl border px-3.5 py-2 text-xs font-bold ${
                sheetStatus.ok
                  ? "border-[#10B981]/40 bg-[#E8F6EF] text-[#0B5C45]"
                  : "border-[#EF4444]/30 bg-[#FEE2E2] text-[#B91C1C]"
              }`}
            >
              {sheetStatus.message}
            </p>
          )}
        </section>

        {/* Login & Security */}
        <section className="space-y-4 rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#590505]" />
              <h2 className="text-base font-extrabold text-[#590505]">
                Login &amp; Security
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                showToast("Signed out cleanly", { tone: "info" });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#590505]/25 bg-[#FBEADB] px-3 py-1.5 text-xs font-bold text-[#590505] hover:bg-[#FDECD7]"
            >
              <LogOut className="h-3.5 w-3.5 text-[#D4802A]" />
              <span>Log Out ({authUser || "admin"})</span>
            </button>
          </div>
          <p className="text-xs text-[#6E4B43]">
            Defaults: Username <code>{DEFAULT_AUTH_USERNAME}</code> • Password{" "}
            <code>{DEFAULT_AUTH_PASSWORD}</code>. Update below and click{" "}
            <strong>Save Settings</strong> if you want custom credentials.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-auth-username"
                className="mb-1 block text-xs font-bold text-[#2D0A0A]"
              >
                Login Username
              </label>
              <input
                id="settings-auth-username"
                type="text"
                value={authUsername}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, authUsername: e.target.value }))
                }
                className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 text-sm focus:border-[#590505] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="settings-auth-password"
                className="mb-1 block text-xs font-bold text-[#2D0A0A]"
              >
                Login Password
              </label>
              <input
                id="settings-auth-password"
                type="password"
                value={authPassword}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, authPassword: e.target.value }))
                }
                className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 text-sm focus:border-[#590505] focus:outline-none"
              />
            </div>
          </div>
        </section>

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-[#590505] px-6 py-3.5 text-sm font-extrabold text-[#FBE5C8] shadow-soft hover:bg-[#3B0202]"
        >
          <Save className="h-4 w-4 text-[#D4802A]" />
          <span>Save Settings</span>
        </button>
      </form>

      {/* Local Data Backup */}
      <section className="space-y-4 rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft">
        <h2 className="text-base font-extrabold text-[#590505]">
          Local Backup &amp; Starter Menu
        </h2>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5D1C1] bg-[#FBEADB] px-3.5 py-2 text-xs font-bold text-[#590505] hover:bg-[#F8ECE2]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON Backup</span>
          </button>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E5D1C1] bg-[#FBEADB] px-3.5 py-2 text-xs font-bold text-[#590505] hover:bg-[#F8ECE2]">
            <Upload className="h-3.5 w-3.5" />
            <span>Import JSON Backup</span>
            <input
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={() => {
              resetDemoMenu();
              setBackupMessage("Loaded Chumuk Menu Board categories & 23 items.");
              showToast("Loaded Chumuk Cafe Menu (6 categories, 23 items)");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5D1C1] bg-[#FBEADB] px-3.5 py-2 text-xs font-bold text-[#6E4B43] hover:text-[#590505]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Load Chumuk Board Menu (23 Items)</span>
          </button>
        </div>
        {backupMessage && (
          <p className="text-xs font-bold text-[#0B5C45]">{backupMessage}</p>
        )}
      </section>
    </div>
  );
}
