"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AlertCircle, CheckCircle2, Info, Undo2, X } from "lucide-react";

export type ToastTone = "success" | "info" | "error";

export interface ShowToastOptions {
  detail?: string;
  tone?: ToastTone;
  durationMs?: number;
}

export interface ShowUndoOptions {
  message: string;
  detail?: string;
  durationMs?: number;
  coalesceKey?: string;
  onUndo: () => void;
  onCommit: () => void;
}

interface ToastState {
  id: number;
  message: string;
  detail?: string;
  tone: ToastTone;
  closing: boolean;
}

interface UndoBannerState {
  id: number;
  message: string;
  detail?: string;
  durationMs: number;
  closing: boolean;
}

interface PendingUndoEntry {
  id: number;
  coalesceKey?: string;
  settled: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  onUndo: () => void;
  onCommit: () => void;
}

interface ToastContextValue {
  showToast: (message: string, options?: ShowToastOptions) => void;
  dismissToast: () => void;
  showUndo: (options: ShowUndoOptions) => void;
  flushUndo: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const EXIT_ANIMATION_MS = 280;
const UNDO_EXIT_ANIMATION_MS = 200;

/**
 * Provides the floating bottom balloon pop-up AND the 1-second slide-out Undo bar.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const [undoBanner, setUndoBanner] = useState<UndoBannerState | null>(null);

  const nextIdRef = useRef(1);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const nextUndoIdRef = useRef(1);
  const pendingUndoRef = useRef<PendingUndoEntry | null>(null);
  const undoUnmountTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const clearTimers = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (unmountTimerRef.current) {
      clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }
  }, []);

  const clearUndoTimers = useCallback(() => {
    if (pendingUndoRef.current?.timer) {
      clearTimeout(pendingUndoRef.current.timer);
      pendingUndoRef.current.timer = null;
    }
    if (undoUnmountTimerRef.current) {
      clearTimeout(undoUnmountTimerRef.current);
      undoUnmountTimerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback(() => {
    clearTimers();
    setToast((curr) => (curr ? { ...curr, closing: true } : null));
    unmountTimerRef.current = setTimeout(() => {
      setToast(null);
      unmountTimerRef.current = null;
    }, EXIT_ANIMATION_MS);
  }, [clearTimers]);

  const showToast = useCallback(
    (message: string, options?: ShowToastOptions) => {
      const clean = message.trim();
      if (!clean) return;
      clearTimers();

      const id = nextIdRef.current++;
      const tone: ToastTone = options?.tone || "success";
      const durationMs = options?.durationMs ?? 2500;

      setToast({
        id,
        message: clean,
        detail: options?.detail,
        tone,
        closing: false,
      });

      hideTimerRef.current = setTimeout(() => {
        setToast((curr) =>
          curr && curr.id === id ? { ...curr, closing: true } : curr
        );
        unmountTimerRef.current = setTimeout(() => {
          setToast((curr) => (curr && curr.id === id ? null : curr));
          unmountTimerRef.current = null;
        }, EXIT_ANIMATION_MS);
        hideTimerRef.current = null;
      }, durationMs);
    },
    [clearTimers]
  );

  const flushUndo = useCallback(() => {
    const prev = pendingUndoRef.current;
    if (!prev || prev.settled) return;
    prev.settled = true;
    if (prev.timer) {
      clearTimeout(prev.timer);
      prev.timer = null;
    }
    if (undoUnmountTimerRef.current) {
      clearTimeout(undoUnmountTimerRef.current);
      undoUnmountTimerRef.current = null;
    }
    pendingUndoRef.current = null;
    setUndoBanner(null);
    prev.onCommit();
  }, []);

  const showUndo = useCallback(
    (options: ShowUndoOptions) => {
      // Clear any regular toast balloon so nothing overlaps the Undo box
      clearTimers();
      setToast(null);

      // Commit any prior distinct pending execution immediately before opening the next Undo window
      const prev = pendingUndoRef.current;
      if (prev && !prev.settled) {
        if (prev.timer) {
          clearTimeout(prev.timer);
          prev.timer = null;
        }
        prev.settled = true;
        const isCoalescedSameTarget = Boolean(
          options.coalesceKey && prev.coalesceKey === options.coalesceKey
        );
        if (!isCoalescedSameTarget) {
          prev.onCommit();
        }
      }

      if (undoUnmountTimerRef.current) {
        clearTimeout(undoUnmountTimerRef.current);
        undoUnmountTimerRef.current = null;
      }

      const id = nextUndoIdRef.current++;
      const durationMs = Math.max(250, options.durationMs ?? 1000);

      const entry: PendingUndoEntry = {
        id,
        coalesceKey: options.coalesceKey,
        settled: false,
        timer: null,
        onUndo: options.onUndo,
        onCommit: options.onCommit,
      };

      entry.timer = setTimeout(() => {
        if (entry.settled || pendingUndoRef.current?.id !== id) return;
        entry.settled = true;
        entry.timer = null;
        entry.onCommit();
        setUndoBanner((curr) =>
          curr && curr.id === id ? { ...curr, closing: true } : curr
        );
        undoUnmountTimerRef.current = setTimeout(() => {
          setUndoBanner((curr) => (curr && curr.id === id ? null : curr));
          if (pendingUndoRef.current?.id === id) {
            pendingUndoRef.current = null;
          }
          undoUnmountTimerRef.current = null;
        }, UNDO_EXIT_ANIMATION_MS);
      }, durationMs);

      pendingUndoRef.current = entry;
      setUndoBanner({
        id,
        message: options.message.trim(),
        detail: options.detail,
        durationMs,
        closing: false,
      });
    },
    [clearTimers]
  );

  const handleTriggerUndo = useCallback(() => {
    const active = pendingUndoRef.current;
    if (!active || active.settled) return;

    active.settled = true;
    if (active.timer) {
      clearTimeout(active.timer);
      active.timer = null;
    }
    if (undoUnmountTimerRef.current) {
      clearTimeout(undoUnmountTimerRef.current);
      undoUnmountTimerRef.current = null;
    }

    const activeId = active.id;
    active.onUndo();

    setUndoBanner((curr) =>
      curr && curr.id === activeId ? { ...curr, closing: true } : curr
    );
    undoUnmountTimerRef.current = setTimeout(() => {
      setUndoBanner((curr) => (curr && curr.id === activeId ? null : curr));
      if (pendingUndoRef.current?.id === activeId) {
        pendingUndoRef.current = null;
      }
      undoUnmountTimerRef.current = null;
    }, UNDO_EXIT_ANIMATION_MS);
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
      const pending = pendingUndoRef.current;
      if (pending && !pending.settled) {
        pending.settled = true;
        if (pending.timer) clearTimeout(pending.timer);
        pending.onCommit();
      }
      clearUndoTimers();
    };
  }, [clearTimers, clearUndoTimers]);

  const toneIcon =
    toast?.tone === "error" ? (
      <AlertCircle className="h-4 w-4 shrink-0 text-[#F87171]" />
    ) : toast?.tone === "info" ? (
      <Info className="h-4 w-4 shrink-0 text-[#D4802A]" />
    ) : (
      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
    );

  const toneRing =
    toast?.tone === "error"
      ? "border-[#F87171]/60"
      : toast?.tone === "info"
      ? "border-[#D4802A]/60"
      : "border-[#10B981]/50";

  return (
    <ToastContext.Provider
      value={{ showToast, dismissToast, showUndo, flushUndo }}
    >
      {children}

      {/* Regular Balloon Toast */}
      {toast && (
        <div
          aria-live="polite"
          aria-atomic="true"
          className="no-print pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex justify-center px-4 md:bottom-7"
        >
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto relative flex max-w-md items-center gap-2.5 rounded-full border ${toneRing} bg-[#3B0202]/95 px-4 py-2.5 text-[#FBE5C8] shadow-glass backdrop-blur-md ${
              toast.closing ? "animate-balloon-out" : "animate-balloon-in"
            }`}
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10">
              {toneIcon}
            </span>
            <div className="min-w-0 flex-1 pr-1">
              <p className="truncate text-xs font-bold leading-snug sm:text-sm">
                {toast.message}
              </p>
              {toast.detail && (
                <p className="truncate text-[11px] text-[#FBE5C8]/80">
                  {toast.detail}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Dismiss notification"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#FBE5C8]/70 hover:bg-white/10 hover:text-[#FBE5C8]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-r border-b ${toneRing} bg-[#3B0202]/95`}
            />
          </div>
        </div>
      )}

      {/* 1-Second Deferred-Sync Undo Dock (slides up from behind mobile z-30 bottom hotbar, with backwards progress line between hotbar & box) */}
      {undoBanner && (
        <div
          aria-live="assertive"
          aria-atomic="true"
          data-testid="undo-sync-dock"
          className="no-print pointer-events-none fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 flex justify-center overflow-hidden px-3 pt-2 md:bottom-3 md:z-50 md:pt-3"
        >
          <div
            key={undoBanner.id}
            role="status"
            className={`pointer-events-auto flex w-full max-w-md flex-col items-stretch will-change-transform ${
              undoBanner.closing
                ? "animate-undo-slide-down"
                : "animate-undo-slide-up"
            }`}
          >
            {/* Rectangular Rounded Box */}
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#D4802A]/65 bg-[#3B0202]/95 px-4 py-2.5 text-[#FBE5C8] shadow-glass backdrop-blur-md">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#D4802A]/20 text-[#D4802A]">
                  <Undo2 className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-extrabold leading-snug sm:text-sm">
                    {undoBanner.message}
                  </p>
                  {undoBanner.detail && (
                    <p className="truncate text-[11px] font-medium text-[#FBE5C8]/80">
                      {undoBanner.detail}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={handleTriggerUndo}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#D4802A] px-3.5 py-1.5 text-xs font-extrabold text-[#3B0202] shadow-soft transition-colors hover:bg-[#E6963D] active:scale-95"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>Undo</span>
              </button>
            </div>

            {/* Progress Line Bar sitting between the rectangular rounded box above and the bottom hotbar below, counting backwards */}
            <div
              aria-hidden="true"
              className="mx-3 mt-1.5 mb-1.5 h-1.5 overflow-hidden rounded-full border border-[#D4802A]/30 bg-[#3B0202]/25 dark:bg-white/20"
            >
              <div
                className="h-full w-full origin-left rounded-full bg-[#D4802A]"
                style={{
                  animation: `undo-progress-back ${undoBanner.durationMs}ms linear forwards`,
                }}
              />
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

/**
 * Access the global bottom balloon notification and 1-second Undo sync dock.
 */
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      showToast: () => undefined,
      dismissToast: () => undefined,
      showUndo: () => undefined,
      flushUndo: () => undefined,
    };
  }
  return ctx;
}
