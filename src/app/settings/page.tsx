"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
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
  Trash2,
  Upload,
} from "lucide-react";
import { BusinessToggleButton } from "@/components/BusinessStatusControls";
import { shortenWithSpooMe } from "@/lib/shortener";
import { withBasePath } from "@/lib/basePath";
import {
  DEFAULT_INVOICE_MARQUEE_TEXT,
  formatOrderNumber,
  getDeviceSyncRawUrl,
} from "@/lib/format";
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
  upiVpa?: string;
  invoiceMarqueeText?: string;
  whatsappPreviewUrl?: string;
  siteBaseUrl?: string;
  spooApiKey?: string;
  spooApiKeyBackup1?: string;
  spooApiKeyBackup2?: string;
  authUsername?: string;
}

interface SpooKeyFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  onClear: () => void;
  placeholder: string;
  visible: boolean;
  onToggleVisible: () => void;
  onUseDefault?: () => void;
  helperText?: React.ReactNode;
}

function SpooKeyField({
  id,
  label,
  value,
  onChange,
  onClear,
  placeholder,
  visible,
  onToggleVisible,
  onUseDefault,
  helperText,
}: SpooKeyFieldProps) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-bold text-[#2D0A0A]">
          {label}
        </label>
        <div className="flex items-center gap-2">
          {onUseDefault && (
            <button
              type="button"
              onClick={onUseDefault}
              className="text-[11px] font-bold text-[#D4802A] hover:text-[#590505]"
            >
              Use Default Key
            </button>
          )}
          {value && (
            <button
              type="button"
              onClick={onClear}
              className="text-[11px] font-bold text-[#6E4B43] hover:text-[#590505]"
            >
              Clear
            </button>
          )}
        </div>
      </div>
      <div className="flex gap-2">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 font-mono text-xs text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
        />
        <button
          type="button"
          onClick={onToggleVisible}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          className="inline-flex shrink-0 items-center justify-center rounded-xl border border-[#E5D1C1] bg-[#FAF2EA] px-3 text-xs font-bold text-[#590505] hover:bg-[#F2DFCF]"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {helperText && (
        <p className="mt-1 text-[11px] text-[#6E4B43]">{helperText}</p>
      )}
    </div>
  );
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
    runWorkbookMigrationNow,
    setOrderSequenceNow,
    nextOrderNumber,
    verifySettingsPassword,
    changePassword,
    clearAllOrders,
    resetWorkbookData,
    pendingOrders,
    completedOrders,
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
  const upiVpa =
    draft.upiVpa ?? (settings.upiVpa || "");
  const invoiceMarqueeText =
    draft.invoiceMarqueeText ??
    (settings.invoiceMarqueeText ?? DEFAULT_INVOICE_MARQUEE_TEXT);
  const whatsappPreviewUrl =
    draft.whatsappPreviewUrl ?? (settings.whatsappPreviewUrl || "");
  const siteBaseUrl = draft.siteBaseUrl ?? (settings.siteBaseUrl || "");
  const spooApiKey =
    draft.spooApiKey ?? (settings.spooApiKey || "");
  const spooApiKeyBackup1 =
    draft.spooApiKeyBackup1 ?? (settings.spooApiKeyBackup1 || "");
  const spooApiKeyBackup2 =
    draft.spooApiKeyBackup2 ?? (settings.spooApiKeyBackup2 || "");
  const authUsername =
    draft.authUsername ?? (settings.authUsername || DEFAULT_AUTH_USERNAME);

  const [savedBanner, setSavedBanner] = useState(false);
  const [settingsUnlocked, setSettingsUnlocked] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState("");
  const [showUnlockPassword, setShowUnlockPassword] = useState(false);
  const [unlockingSettings, setUnlockingSettings] = useState(false);
  const [unlockError, setUnlockError] = useState("");
  const [previousPassword, setPreviousPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPrevPass, setShowPrevPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [showSpooKey, setShowSpooKey] = useState(false);
  const [showSpooBackup1, setShowSpooBackup1] = useState(false);
  const [showSpooBackup2, setShowSpooBackup2] = useState(false);
  const [shorteningPreview, setShorteningPreview] = useState(false);
  const [testingSheet, setTestingSheet] = useState(false);
  const [updatingOrderSeq, setUpdatingOrderSeq] = useState(false);
  const [sheetStatus, setSheetStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedSyncLink, setCopiedSyncLink] = useState(false);
  const [copyingSyncLink, setCopyingSyncLink] = useState(false);
  const [backupMessage, setBackupMessage] = useState("");
  const [dangerPassword, setDangerPassword] = useState("");
  const [showDangerPassword, setShowDangerPassword] = useState(false);
  const [dangerConfirmAction, setDangerConfirmAction] = useState<
    "clear_orders" | "reset_workbook" | null
  >(null);
  const [dangerBusy, setDangerBusy] = useState(false);
  const [dangerStatus, setDangerStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedGst = Math.max(0, Number(gstRate) || 0);
    const parsedSeq = Math.max(1, Math.floor(Number(nextOrderSequence) || 1));
    const hasSheetUrl = Boolean(googleScriptUrl.trim());
    const trimmedKey = spooApiKey.trim();
    const trimmedBackup1 = spooApiKeyBackup1.trim();
    const trimmedBackup2 = spooApiKeyBackup2.trim();
    const trimmedVpa = upiVpa.trim();
    const hasAnyKey = Boolean(trimmedKey || trimmedBackup1 || trimmedBackup2);

    if ((hasAnyKey || Boolean(trimmedVpa)) && !hasSheetUrl) {
      showToast(
        "Connect Workbook 1 Google Sheet URL first — API keys & UPI VPA are stored in GSheet only",
        { tone: "error" }
      );
      return;
    }

    const keyBundle = {
      primary: trimmedKey,
      backup1: trimmedBackup1,
      backup2: trimmedBackup2,
    };

    const [shortIg, shortGoogle, shortPreview] = await Promise.all([
      instagramUrl.trim() && hasAnyKey
        ? shortenWithSpooMe(instagramUrl.trim(), keyBundle)
        : Promise.resolve(instagramUrl.trim()),
      googleBusinessUrl.trim() && hasAnyKey
        ? shortenWithSpooMe(googleBusinessUrl.trim(), keyBundle)
        : Promise.resolve(googleBusinessUrl.trim()),
      whatsappPreviewUrl.trim() && hasAnyKey
        ? shortenWithSpooMe(whatsappPreviewUrl.trim(), keyBundle)
        : Promise.resolve(whatsappPreviewUrl.trim()),
    ]);

    const cleanScriptUrl = googleScriptUrl.trim();
    const cleanArchiveInput = archiveSpreadsheetInput.trim();

    updateSettings({
      cafeName: cafeName.trim() || "Chumuk Cafe",
      logoText: logoText.trim() || "CHUMUK",
      logoImageUrl: logoImageUrl.trim(),
      showHeaderLogoText,
      currencySymbol: currencySymbol.trim() || "₹",
      gstRate: parsedGst,
      defaultCountryCode: defaultCountryCode.replace(/\D/g, "") || "91",
      googleScriptUrl: cleanScriptUrl,
      archiveSpreadsheetInput: cleanArchiveInput,
      instagramUrl: shortIg,
      googleBusinessUrl: shortGoogle,
      invoiceMarqueeText: invoiceMarqueeText.trim(),
      whatsappPreviewUrl: shortPreview,
      siteBaseUrl: siteBaseUrl.trim(),
      ...(hasSheetUrl
        ? {
            upiVpa: trimmedVpa,
            spooApiKey: trimmedKey,
            spooApiKeyBackup1: trimmedBackup1,
            spooApiKeyBackup2: trimmedBackup2,
          }
        : {}),
    });

    const orderSeqChanged = parsedSeq !== settings.nextOrderSequence;
    if (orderSeqChanged) {
      const seqRes = await setOrderSequenceNow(parsedSeq);
      if (!seqRes.ok) {
        showToast(seqRes.error || "Failed to update Order Number across devices", {
          tone: "error",
        });
        return;
      }
    }
    setDraft({});
    setSavedBanner(true);
    showToast(
      hasSheetUrl
        ? "Settings, VPA & API keys saved to Google Sheet cleanly"
        : "Settings saved cleanly"
    );
    setTimeout(() => setSavedBanner(false), 3000);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (changingPassword) return;
    setPasswordStatus(null);
    setChangingPassword(true);
    try {
      const res = await changePassword({
        currentPassword: previousPassword,
        newPassword,
        confirmPassword,
        newUsername: authUsername.trim() || DEFAULT_AUTH_USERNAME,
      });
      if (!res.ok) {
        const msg = res.error || "Unable to change password.";
        setPasswordStatus({ ok: false, message: msg });
        showToast(msg, { tone: "error" });
        return;
      }
      setPreviousPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setDraft((d) => {
        const next = { ...d };
        delete next.authUsername;
        return next;
      });
      const okMsg =
        "Password updated and saved to Workbook 1 Google Sheet cleanly.";
      setPasswordStatus({ ok: true, message: okMsg });
      showToast("Password changed in Google Sheet cleanly");
    } finally {
      setChangingPassword(false);
    }
  };

  const handleShortenPreviewNow = async () => {
    const keyBundle = {
      primary: spooApiKey.trim(),
      backup1: spooApiKeyBackup1.trim(),
      backup2: spooApiKeyBackup2.trim(),
    };
    if (!keyBundle.primary && !keyBundle.backup1 && !keyBundle.backup2) {
      showToast("Add at least one spoo.me API key (stored in Google Sheet) first", {
        tone: "error",
      });
      return;
    }
    const cleanBase = (
      siteBaseUrl.trim() ||
      "https://runaal-bhowmick.github.io/Chumuk_Cafe_Management_Web_App"
    ).replace(/\/+$/, "");
    const targetUrl = whatsappPreviewUrl.trim() || `${cleanBase}/preview.html`;
    setShorteningPreview(true);
    try {
      const short = await shortenWithSpooMe(targetUrl, keyBundle);
      setDraft((d) => ({ ...d, whatsappPreviewUrl: short }));
      if (short !== targetUrl) {
        showToast(`Preview link shortened: ${short}`);
      } else {
        showToast("Could not shorten right now — check URL & API keys", {
          tone: "error",
        });
      }
    } finally {
      setShorteningPreview(false);
    }
  };

  const handleSetOrderSequence = async () => {
    if (updatingOrderSeq) return;
    const parsedSeq = Math.max(1, Math.floor(Number(nextOrderSequence) || 1));
    setUpdatingOrderSeq(true);
    try {
      const res = await setOrderSequenceNow(parsedSeq);
      if (!res.ok) {
        showToast(res.error || "Failed to update Order Number", {
          tone: "error",
        });
        return;
      }
      setDraft((d) => {
        const next = { ...d };
        delete next.nextOrderSequence;
        return next;
      });
      const previewId = formatOrderNumber(parsedSeq);
      showToast(`Next Order ID set to ${previewId}`, {
        detail: settings.googleScriptUrl.trim()
          ? "Updated in app & Google Sheet"
          : "Updated locally",
      });
    } finally {
      setUpdatingOrderSeq(false);
    }
  };

  const persistSheetUrls = (
    nextScript = googleScriptUrl.trim(),
    nextArchive = archiveSpreadsheetInput.trim(),
    options?: { quiet?: boolean }
  ): boolean => {
    const savedScript = (settings.googleScriptUrl || "").trim();
    const savedArchive = (settings.archiveSpreadsheetInput || "").trim();
    if (nextScript === savedScript && nextArchive === savedArchive) {
      return false;
    }
    updateSettings({
      googleScriptUrl: nextScript,
      archiveSpreadsheetInput: nextArchive,
    });
    setDraft((d) => {
      const next = { ...d };
      delete next.googleScriptUrl;
      delete next.archiveSpreadsheetInput;
      return next;
    });
    if (!options?.quiet) {
      showToast(
        nextScript
          ? "Google Sheet URL saved"
          : "Google Sheet URL cleared"
      );
    }
    return true;
  };

  const handleTestSheet = async () => {
    persistSheetUrls(googleScriptUrl.trim(), archiveSpreadsheetInput.trim(), {
      quiet: true,
    });
    setTestingSheet(true);
    setSheetStatus(null);
    try {
      const res = await testSheetConnection(
        googleScriptUrl,
        archiveSpreadsheetInput
      );
      setSheetStatus(res);
      showToast(
        res.ok ? "Google Sheets connected & URL saved!" : res.message,
        {
          tone: res.ok ? "success" : "error",
        }
      );
    } finally {
      setTestingSheet(false);
    }
  };

  const handleArchiveMonths = async () => {
    persistSheetUrls(googleScriptUrl.trim(), archiveSpreadsheetInput.trim(), {
      quiet: true,
    });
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

  const handleMigrateWorkbooks = async () => {
    persistSheetUrls(googleScriptUrl.trim(), archiveSpreadsheetInput.trim(), {
      quiet: true,
    });
    setTestingSheet(true);
    setSheetStatus(null);
    try {
      const res = await runWorkbookMigrationNow();
      const msg = res.ok
        ? "Existing Workbook 1 & Workbook 2 entries updated cleanly (CHMK IDs, DD/MM/YY - HH:MM timestamps, center alignment, no GST % column)."
        : res.error || "Workbook migration failed.";
      setSheetStatus({ ok: res.ok, message: msg });
      showToast(
        res.ok ? "Workbook entries updated to v12 format" : msg,
        { tone: res.ok ? "success" : "error" }
      );
    } finally {
      setTestingSheet(false);
    }
  };

  const handleSyncPending = async () => {
    persistSheetUrls(googleScriptUrl.trim(), archiveSpreadsheetInput.trim(), {
      quiet: true,
    });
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
    if (!cleanUrl || typeof window === "undefined" || copyingSyncLink) return;
    persistSheetUrls(cleanUrl, archiveSpreadsheetInput.trim(), { quiet: true });
    const rawTarget = getDeviceSyncRawUrl(
      { googleScriptUrl: cleanUrl, siteBaseUrl },
      window.location.origin,
      withBasePath("/")
    );
    if (!rawTarget) return;

    const keyBundle = {
      primary: spooApiKey.trim(),
      backup1: spooApiKeyBackup1.trim(),
      backup2: spooApiKeyBackup2.trim(),
    };
    const hasAnyKey = Boolean(
      keyBundle.primary || keyBundle.backup1 || keyBundle.backup2
    );

    setCopyingSyncLink(true);
    try {
      const finalUrl = hasAnyKey
        ? await shortenWithSpooMe(rawTarget, keyBundle)
        : rawTarget;
      const isShortened = finalUrl !== rawTarget;

      let copiedToClipboard = true;
      try {
        await navigator.clipboard.writeText(finalUrl);
      } catch {
        copiedToClipboard = false;
      }

      if (copiedToClipboard) {
        setCopiedSyncLink(true);
        setTimeout(() => setCopiedSyncLink(false), 2500);
      }

      if (isShortened) {
        setSheetStatus({
          ok: true,
          message: copiedToClipboard
            ? `Shortened device sync link copied: ${finalUrl}`
            : `Shortened device sync link ready: ${finalUrl}`,
        });
        showToast("Shortened device sync link copied!", {
          detail: finalUrl,
        });
      } else {
        const fallbackNote = hasAnyKey
          ? "Could not shorten via spoo.me right now — copied full sync link."
          : "Copied full sync link (add a spoo.me API key above to auto-shorten).";
        setSheetStatus({
          ok: !hasAnyKey,
          message: `${fallbackNote} ${finalUrl}`,
        });
        showToast(
          hasAnyKey
            ? "Shortener unavailable — copied full sync link"
            : "Device sync link copied (add spoo.me key to shorten)",
          { tone: "info" }
        );
      }
    } finally {
      setCopyingSyncLink(false);
    }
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

  const handleExecuteDangerAction = async () => {
    if (!dangerConfirmAction || dangerBusy) return;
    setDangerStatus(null);
    setDangerBusy(true);
    try {
      if (dangerConfirmAction === "clear_orders") {
        const res = await clearAllOrders(dangerPassword);
        if (!res.ok) {
          const msg = res.error || "Could not clear orders.";
          setDangerStatus({ ok: false, message: msg });
          showToast(msg, { tone: "error" });
          return;
        }
        setDangerPassword("");
        setDangerConfirmAction(null);
        const okMsg = settings.googleScriptUrl.trim()
          ? "Cleared all Pending & Completed orders from app and Workbook 1."
          : "Cleared all local Pending & Completed orders.";
        setDangerStatus({ ok: true, message: okMsg });
        showToast("All Pending & Completed orders cleared");
      } else {
        const res = await resetWorkbookData(dangerPassword);
        if (!res.ok) {
          const msg = res.error || "Could not delete Workbook 1 data.";
          setDangerStatus({ ok: false, message: msg });
          showToast(msg, { tone: "error" });
          return;
        }
        setDangerPassword("");
        setDangerConfirmAction(null);
        const okMsg = settings.googleScriptUrl.trim()
          ? "All data in Workbook 1 and local app reset cleanly (Order ID reset to 000001)."
          : "All local app data reset cleanly (Order ID reset to 000001).";
        setDangerStatus({ ok: true, message: okMsg });
        showToast("Workbook 1 & app data reset cleanly");
      }
    } finally {
      setDangerBusy(false);
    }
  };

  const handleUnlockSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (unlockingSettings) return;
    setUnlockError("");
    setUnlockingSettings(true);
    try {
      const res = await verifySettingsPassword(unlockPassword);
      if (!res.ok) {
        const msg = res.error || "Incorrect password.";
        setUnlockError(msg);
        showToast(msg, { tone: "error" });
        return;
      }
      setSettingsUnlocked(true);
      setUnlockPassword("");
      setUnlockError("");
      showToast("Settings unlocked");
    } finally {
      setUnlockingSettings(false);
    }
  };

  if (!settingsUnlocked) {
    return (
      <div className="mx-auto flex max-w-md flex-col justify-center py-6 sm:py-10">
        <div className="animate-modal-pop overflow-hidden rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] shadow-glass">
          <div className="flex flex-col items-center border-b border-[#E5D1C1] bg-[#3B0202] px-6 py-6 text-center text-[#FBE5C8]">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#D4802A]/50 bg-[#590505]">
              <Lock className="h-6 w-6 text-[#D4802A]" />
            </span>
            <h1 className="mt-3 text-xl font-extrabold tracking-tight text-[#FBE5C8]">
              Settings Locked
            </h1>
            <p className="mt-1 text-xs text-[#FBE5C8]/80">
              Enter the admin password to access Cafe Setup, Google Sheets Sync, API keys, and Danger Zone controls.
            </p>
          </div>

          <form onSubmit={handleUnlockSettings} className="space-y-4 p-6">
            <div>
              <label
                htmlFor="settings-unlock-password"
                className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold text-[#2D0A0A]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-[#590505]" />
                  <span>Admin Password</span>
                </span>
                <span className="font-mono text-[11px] text-[#6E4B43]">
                  User: {authUser || "admin"}
                </span>
              </label>
              <div className="flex gap-2">
                <input
                  id="settings-unlock-password"
                  type={showUnlockPassword ? "text" : "password"}
                  autoFocus
                  autoComplete="current-password"
                  value={unlockPassword}
                  onChange={(e) => {
                    setUnlockError("");
                    setUnlockPassword(e.target.value);
                  }}
                  placeholder="Enter admin password"
                  className="min-w-0 flex-1 rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 text-sm font-medium text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowUnlockPassword((v) => !v)}
                  aria-label={showUnlockPassword ? "Hide password" : "Show password"}
                  className="inline-flex shrink-0 items-center justify-center rounded-xl border border-[#E5D1C1] bg-[#FAF2EA] px-3 text-xs font-bold text-[#590505] hover:bg-[#F2DFCF]"
                >
                  {showUnlockPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {unlockError && (
              <p className="rounded-xl border border-[#EF4444]/30 bg-[#FEE2E2] px-3.5 py-2 text-xs font-bold text-[#B91C1C]">
                {unlockError}
              </p>
            )}

            <button
              type="submit"
              disabled={unlockingSettings}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#590505] px-5 py-3 text-sm font-extrabold text-[#FBE5C8] shadow-soft transition-colors hover:bg-[#3B0202] disabled:opacity-60"
            >
              {unlockingSettings ? (
                <RefreshCw className="h-4 w-4 animate-spin text-[#D4802A]" />
              ) : (
                <Lock className="h-4 w-4 text-[#D4802A]" />
              )}
              <span>{unlockingSettings ? "Verifying..." : "Unlock Settings"}</span>
            </button>

            <div className="pt-1 text-center">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6E4B43] hover:text-[#590505]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Home</span>
              </Link>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#D4802A]">
            Configuration &amp; Sync
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#590505]">
            Settings
          </h1>
        </div>
        <button
          type="button"
          onClick={() => {
            setSettingsUnlocked(false);
            setUnlockPassword("");
            setUnlockError("");
            setDraft({});
            showToast("Settings locked", { tone: "info" });
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2 text-xs font-bold text-[#590505] hover:bg-[#FBEADB]"
        >
          <Lock className="h-3.5 w-3.5 text-[#D4802A]" />
          <span>Lock Settings</span>
        </button>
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
            {/* 1. Primary spoo.me API Key + 2 Fallback API Keys */}
            <SpooKeyField
              id="settings-spoo-api-key"
              label="Primary spoo.me API Key"
              value={spooApiKey}
              onChange={(val) => setDraft((d) => ({ ...d, spooApiKey: val }))}
              onClear={() => setDraft((d) => ({ ...d, spooApiKey: "" }))}
              placeholder="Primary spoo.me API key (stored in GSheet only)"
              visible={showSpooKey}
              onToggleVisible={() => setShowSpooKey((prev) => !prev)}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <SpooKeyField
                id="settings-spoo-fallback-1"
                label="Fallback API Key 1 (Backup)"
                value={spooApiKeyBackup1}
                onChange={(val) =>
                  setDraft((d) => ({ ...d, spooApiKeyBackup1: val }))
                }
                onClear={() =>
                  setDraft((d) => ({ ...d, spooApiKeyBackup1: "" }))
                }
                placeholder="Fallback API key 1 (stored in GSheet only)"
                visible={showSpooBackup1}
                onToggleVisible={() => setShowSpooBackup1((prev) => !prev)}
              />

              <SpooKeyField
                id="settings-spoo-fallback-2"
                label="Fallback API Key 2 (Backup)"
                value={spooApiKeyBackup2}
                onChange={(val) =>
                  setDraft((d) => ({ ...d, spooApiKeyBackup2: val }))
                }
                onClear={() =>
                  setDraft((d) => ({ ...d, spooApiKeyBackup2: "" }))
                }
                placeholder="Fallback API key 2 (stored in GSheet only)"
                visible={showSpooBackup2}
                onToggleVisible={() => setShowSpooBackup2((prev) => !prev)}
              />
            </div>

            <p className="-mt-2 text-[11px] text-[#6E4B43]">
              <strong>Stored in Google Sheet (<code>AppConfig</code>) only</strong> — never saved in GitHub code or browser <code>localStorage</code>. Connect Workbook 1 below first; if Primary fails, the app retries Fallback 1 and then Fallback 2 automatically.
            </p>
            {!googleScriptUrl.trim() && (
              <p className="rounded-xl border border-[#D4802A]/45 bg-[#FFF5E8] px-3 py-2 text-[11px] font-bold text-[#590505]">
                Workbook 1 Google Sheet URL is not set yet — enter it below before saving API keys so keys stay stored solely in your Google Sheet.
              </p>
            )}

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

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="settings-upi-vpa"
                  className="block text-xs font-bold text-[#2D0A0A]"
                >
                  UPI VPA (Payee ID for E-Bill Pay Now &amp; QR)
                </label>
                {upiVpa && (
                  <button
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, upiVpa: "" }))}
                    className="text-[11px] font-bold text-[#6E4B43] hover:text-[#590505]"
                  >
                    Clear
                  </button>
                )}
              </div>
              <input
                id="settings-upi-vpa"
                type="text"
                value={upiVpa}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, upiVpa: e.target.value }))
                }
                placeholder="Primary UPI VPA (stored in GSheet only, e.g. yourname@okicici)"
                className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 font-mono text-sm text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#6E4B43]">
                <strong>Stored in Google Sheet (<code>AppConfig</code>) only</strong> — never saved in GitHub code or browser <code>localStorage</code>. Connect Workbook 1 below first; customer E-Bills load it from GSheet for <strong>Pay Now</strong> &amp; the inline QR code.
              </p>
              {!googleScriptUrl.trim() && (
                <p className="mt-1.5 rounded-xl border border-[#D4802A]/45 bg-[#FFF5E8] px-3 py-1.5 text-[11px] font-bold text-[#590505]">
                  Connect Workbook 1 Google Sheet URL below before saving UPI VPA so it stays stored solely in your Google Sheet.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="settings-next-order-seq"
                className="mb-1 block text-xs font-bold text-[#2D0A0A]"
              >
                Next Continuous Order ID
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  id="settings-next-order-seq"
                  type="number"
                  min="1"
                  value={nextOrderSequence}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      nextOrderSequence: e.target.value,
                    }))
                  }
                  className="min-w-[110px] flex-1 rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 font-mono text-sm focus:border-[#590505] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={updatingOrderSeq}
                  onClick={handleSetOrderSequence}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#590505] px-4 py-2.5 text-xs font-extrabold text-[#FBE5C8] shadow-soft transition-colors hover:bg-[#3B0202] disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5 text-[#D4802A]" />
                  <span>
                    {updatingOrderSeq ? "Updating..." : "Set Order #"}
                  </span>
                </button>
              </div>
              <p className="mt-1 font-mono text-[11px] text-[#6E4B43]">
                Preview: {formatOrderNumber(Number(nextOrderSequence) || 1)} • Active:{" "}
                <strong className="text-[#590505]">{nextOrderNumber}</strong>
              </p>
            </div>
          </div>

          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="settings-invoice-marquee"
                className="block text-xs font-bold text-[#2D0A0A]"
              >
                Customer E-Bill Marquee Text
              </label>
              <div className="flex items-center gap-2.5">
                {invoiceMarqueeText !== DEFAULT_INVOICE_MARQUEE_TEXT && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        invoiceMarqueeText: DEFAULT_INVOICE_MARQUEE_TEXT,
                      }))
                    }
                    className="text-[11px] font-bold text-[#D4802A] hover:text-[#590505]"
                  >
                    Reset Default
                  </button>
                )}
                {invoiceMarqueeText && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({ ...d, invoiceMarqueeText: "" }))
                    }
                    className="text-[11px] font-bold text-[#6E4B43] hover:text-[#590505]"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <input
              id="settings-invoice-marquee"
              type="text"
              value={invoiceMarqueeText}
              onChange={(e) =>
                setDraft((d) => ({ ...d, invoiceMarqueeText: e.target.value }))
              }
              placeholder={DEFAULT_INVOICE_MARQUEE_TEXT}
              className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 text-xs text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none sm:text-sm"
            />
            <p className="mt-1 text-[11px] text-[#6E4B43]">
              Scrolls in the footer strip of the customer E-Bill above the Instagram &amp; Google Review links (leave blank to hide).
            </p>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#590505] px-4 py-2 text-xs font-extrabold text-[#FBE5C8] shadow-soft hover:bg-[#3B0202]"
            >
              <Save className="h-3.5 w-3.5 text-[#D4802A]" />
              <span>Save Billing &amp; VPA</span>
            </button>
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
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-[#2D0A0A]">
                Workbook 1 — Google Apps Script Web App URL
              </label>
              {googleScriptUrl.trim() && (
                <span
                  className={`font-mono text-[11px] font-bold ${
                    googleScriptUrl.trim() ===
                    (settings.googleScriptUrl || "").trim()
                      ? "text-[#0B5C45]"
                      : "text-[#D4802A]"
                  }`}
                >
                  {googleScriptUrl.trim() ===
                  (settings.googleScriptUrl || "").trim()
                    ? "Saved on device"
                    : "Unsaved — click Save Sheet URL"}
                </span>
              )}
            </div>
            <input
              type="url"
              value={googleScriptUrl}
              onChange={(e) => {
                const rawVal = e.target.value;
                const cleanVal = rawVal.trim();
                if (
                  /^https:\/\/script\.google\.com\/macros\/s\/[^/\s]+\/exec(?:\?.*)?$/i.test(
                    cleanVal
                  ) &&
                  cleanVal !== (settings.googleScriptUrl || "").trim()
                ) {
                  persistSheetUrls(cleanVal, archiveSpreadsheetInput.trim());
                  return;
                }
                setDraft((d) => ({ ...d, googleScriptUrl: rawVal }));
              }}
              onBlur={(e) => {
                const cleanVal = e.target.value.trim();
                if (
                  cleanVal === "" ||
                  /^https?:\/\//i.test(cleanVal)
                ) {
                  persistSheetUrls(cleanVal, archiveSpreadsheetInput.trim(), {
                    quiet: cleanVal === "",
                  });
                }
              }}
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
              onBlur={(e) => {
                persistSheetUrls(
                  googleScriptUrl.trim(),
                  e.target.value.trim(),
                  { quiet: true }
                );
              }}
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
              disabled={
                testingSheet ||
                (googleScriptUrl.trim() ===
                  (settings.googleScriptUrl || "").trim() &&
                  archiveSpreadsheetInput.trim() ===
                    (settings.archiveSpreadsheetInput || "").trim())
              }
              onClick={() => persistSheetUrls()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#590505] px-3.5 py-2 text-xs font-extrabold text-[#FBE5C8] shadow-soft hover:bg-[#3B0202] disabled:opacity-45"
            >
              <Save className="h-3.5 w-3.5 text-[#D4802A]" />
              <span>Save Sheet URL</span>
            </button>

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
                persistSheetUrls(
                  googleScriptUrl.trim(),
                  archiveSpreadsheetInput.trim(),
                  { quiet: true }
                );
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
              disabled={testingSheet || !googleScriptUrl.trim()}
              onClick={handleMigrateWorkbooks}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#590505]/30 bg-[#590505] px-3.5 py-2 text-xs font-extrabold text-[#FBE5C8] hover:bg-[#3B0202] disabled:opacity-40"
            >
              <span>Update Existing Workbook Entries (v12)</span>
            </button>

            <button
              type="button"
              disabled={!googleScriptUrl.trim() || copyingSyncLink}
              onClick={handleCopySyncLink}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4802A]/50 bg-[#FDECD7] px-3.5 py-2 text-xs font-bold text-[#590505] disabled:opacity-40"
            >
              {copiedSyncLink ? (
                <Check className="h-3.5 w-3.5 text-[#0B5C45]" />
              ) : (
                <Link2
                  className={`h-3.5 w-3.5 text-[#D4802A] ${
                    copyingSyncLink ? "animate-spin" : ""
                  }`}
                />
              )}
              <span>
                {copyingSyncLink
                  ? "Shortening Sync Link..."
                  : copiedSyncLink
                  ? "Copied Shortened Sync Link"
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
            (!liveSyncStatus.syncVersion || liveSyncStatus.syncVersion < 15) && (
              <p className="rounded-xl border border-[#D4802A]/50 bg-[#FFF5E8] px-3.5 py-2 text-xs font-bold text-[#590505]">
                Your connected Apps Script deployment is older than Sync v15. Click &ldquo;Copy Code.gs Script&rdquo;, paste into Apps Script, and choose Deploy → Manage deployments → Edit → New version → Deploy (stores UPI VPA solely in Google Sheet AppConfig &amp; serves it to E-Bills).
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

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-[#590505] px-6 py-3.5 text-sm font-extrabold text-[#FBE5C8] shadow-soft hover:bg-[#3B0202]"
        >
          <Save className="h-4 w-4 text-[#D4802A]" />
          <span>Save Settings</span>
        </button>
      </form>

      {/* Login & Security — Change Password (Verified & Stored in GSheet) */}
      <form
        onSubmit={handleChangePassword}
        className="space-y-4 rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#590505]" />
            <h2 className="text-base font-extrabold text-[#590505]">
              Change Password &amp; Login Security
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
          Defaults before first change: Username <code>{DEFAULT_AUTH_USERNAME}</code> • Password{" "}
          <code>{DEFAULT_AUTH_PASSWORD}</code>. To set a new password, enter your{" "}
          <strong>previous password</strong> first — updated passwords are stored strictly in{" "}
          <strong>Workbook 1 Google Sheet</strong> (never browser storage).
        </p>

        {!settings.googleScriptUrl.trim() && (
          <p className="rounded-xl border border-[#D4802A]/45 bg-[#FFF5E8] px-3.5 py-2 text-xs font-bold text-[#590505]">
            Connect &amp; save your Workbook 1 Google Script URL above before changing your password so it can be stored in Google Sheets.
          </p>
        )}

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
              autoComplete="username"
              value={authUsername}
              onChange={(e) => {
                setPasswordStatus(null);
                setDraft((d) => ({ ...d, authUsername: e.target.value }));
              }}
              className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 text-sm focus:border-[#590505] focus:outline-none"
            />
          </div>

          <SpooKeyField
            id="settings-prev-password"
            label="Previous Password (Required)"
            value={previousPassword}
            onChange={(val) => {
              setPasswordStatus(null);
              setPreviousPassword(val);
            }}
            onClear={() => setPreviousPassword("")}
            placeholder="Enter previous/current password"
            visible={showPrevPass}
            onToggleVisible={() => setShowPrevPass((prev) => !prev)}
          />

          <SpooKeyField
            id="settings-new-password"
            label="New Password"
            value={newPassword}
            onChange={(val) => {
              setPasswordStatus(null);
              setNewPassword(val);
            }}
            onClear={() => setNewPassword("")}
            placeholder="Enter new password"
            visible={showNewPass}
            onToggleVisible={() => setShowNewPass((prev) => !prev)}
          />

          <SpooKeyField
            id="settings-confirm-password"
            label="Confirm New Password"
            value={confirmPassword}
            onChange={(val) => {
              setPasswordStatus(null);
              setConfirmPassword(val);
            }}
            onClear={() => setConfirmPassword("")}
            placeholder="Re-enter new password"
            visible={showConfirmPass}
            onToggleVisible={() => setShowConfirmPass((prev) => !prev)}
          />
        </div>

        {passwordStatus && (
          <p
            role={passwordStatus.ok ? "status" : "alert"}
            className={`rounded-xl border px-3.5 py-2 text-xs font-bold ${
              passwordStatus.ok
                ? "border-[#10B981]/40 bg-[#E8F6EF] text-[#0B5C45]"
                : "border-[#EF4444]/30 bg-[#FEE2E2] text-[#B91C1C]"
            }`}
          >
            {passwordStatus.message}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-[11px] text-[#6E4B43]">
            Verified against Google Sheet before saving.
          </p>
          <button
            type="submit"
            disabled={changingPassword || !settings.googleScriptUrl.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#590505] px-5 py-2.5 text-xs font-extrabold text-[#FBE5C8] shadow-soft hover:bg-[#3B0202] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#D4802A]" />
            <span>
              {changingPassword ? "Updating Password..." : "Change Password"}
            </span>
          </button>
        </div>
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

      {/* Danger Zone — Password-Protected Clear Orders & Workbook 1 Reset */}
      <section
        aria-label="Danger Zone"
        className="space-y-4 rounded-3xl border-2 border-[#EF4444]/40 bg-[#FFF5F5] p-5 shadow-soft"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-[#B91C1C]">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h2 className="text-base font-extrabold tracking-tight">
                Danger Zone
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#7F1D1D]">
              Irreversible actions require your <strong>current password</strong>.
              Currently active in queue:{" "}
              <strong>{pendingOrders.length}</strong> Pending •{" "}
              <strong>{completedOrders.length}</strong> Completed.
            </p>
          </div>
        </div>

        <SpooKeyField
          id="danger-current-password"
          label="Current Password (Required to Unlock)"
          value={dangerPassword}
          onChange={(val) => {
            setDangerStatus(null);
            setDangerPassword(val);
          }}
          onClear={() => {
            setDangerPassword("");
            setDangerConfirmAction(null);
          }}
          placeholder="Enter current password to unlock Danger actions"
          visible={showDangerPassword}
          onToggleVisible={() => setShowDangerPassword((prev) => !prev)}
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#EF4444]/30 bg-[#FFF9F2] p-4">
            <div className="space-y-1">
              <p className="text-xs font-extrabold text-[#B91C1C]">
                Clear All Order Entries
              </p>
              <p className="text-[11px] text-[#6E4B43]">
                Deletes all <strong>Pending Payment</strong> &amp;{" "}
                <strong>Completed Payment</strong> order entries from Orders &amp; Billing and Workbook 1 (<code>LiveOrders</code>, <code>SalesLedger</code>, <code>MidnightArchive</code>). Menu, Favourites &amp; Unpaid Credits stay untouched.
              </p>
            </div>
            <button
              type="button"
              disabled={!dangerPassword || dangerBusy}
              onClick={() => {
                setDangerStatus(null);
                setDangerConfirmAction("clear_orders");
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#EF4444]/50 bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-extrabold text-[#B91C1C] transition-colors hover:bg-[#FECACA] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear All Orders (Pending &amp; Completed)</span>
            </button>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#B91C1C]/40 bg-[#FFF9F2] p-4">
            <div className="space-y-1">
              <p className="text-xs font-extrabold text-[#991B1B]">
                Delete All Data in Workbook 1 (Reset)
              </p>
              <p className="text-[11px] text-[#6E4B43]">
                Wipes all orders, sales ledger, unpaid credits, menu items, and favourites from <strong>Workbook 1</strong> &amp; this app, and resets continuous Order ID to <code>000001</code>. Keeps your password, API keys &amp; Workbook 2 archives safe.
              </p>
            </div>
            <button
              type="button"
              disabled={!dangerPassword || dangerBusy}
              onClick={() => {
                setDangerStatus(null);
                setDangerConfirmAction("reset_workbook");
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#B91C1C] px-3.5 py-2.5 text-xs font-extrabold text-[#FFF9F2] shadow-soft transition-colors hover:bg-[#991B1B] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Delete All Workbook 1 Data / Reset</span>
            </button>
          </div>
        </div>

        {dangerConfirmAction && (
          <div className="space-y-2.5 rounded-2xl border border-[#EF4444] bg-[#FEE2E2]/85 p-4">
            <p className="text-xs font-extrabold text-[#7F1D1D]">
              {dangerConfirmAction === "clear_orders"
                ? "Confirm: Permanently clear all Pending & Completed orders from the app and Workbook 1?"
                : "Confirm: Permanently delete ALL data in Workbook 1 (orders, sales ledger, unpaid credits, menu, favourites) and reset Order ID counter to 000001?"}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={dangerBusy}
                onClick={handleExecuteDangerAction}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B91C1C] px-4 py-2 text-xs font-extrabold text-[#FFF9F2] hover:bg-[#7F1D1D] disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>
                  {dangerBusy
                    ? "Executing..."
                    : dangerConfirmAction === "clear_orders"
                    ? "Yes, Clear All Orders"
                    : "Yes, Reset Workbook 1"}
                </span>
              </button>
              <button
                type="button"
                disabled={dangerBusy}
                onClick={() => setDangerConfirmAction(null)}
                className="inline-flex items-center rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-4 py-2 text-xs font-bold text-[#2D0A0A] hover:bg-[#FBEADB] disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {dangerStatus && (
          <p
            role={dangerStatus.ok ? "status" : "alert"}
            className={`rounded-xl border px-3.5 py-2 text-xs font-bold ${
              dangerStatus.ok
                ? "border-[#10B981]/40 bg-[#E8F6EF] text-[#0B5C45]"
                : "border-[#EF4444]/50 bg-[#FEE2E2] text-[#B91C1C]"
            }`}
          >
            {dangerStatus.message}
          </p>
        )}
      </section>
    </div>
  );
}
