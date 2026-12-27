"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type ToastTone = "success" | "info" | "error";

export interface ShowToastOptions {
  detail?: string;
  tone?: ToastTone;
  durationMs?: number;
}

interface ToastState {
  id: number;
  message: string;
  detail?: string;
  tone: ToastTone;
  closing: boolean;
}

interface ToastContextValue {
  showToast: (message: string, options?: ShowToastOptions) => void;
  dismissToast: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const EXIT_ANIMATION_MS = 280;

/**
 * Provides a floating bottom balloon confirmation pop-up across the entire app.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const nextIdRef = useRef(1);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  useEffect(() => clearTimers, [clearTimers]);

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
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}

      {toast && (
        <div
          aria-live="polite"
          aria-atomic="true"
          className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex justify-center px-4 md:bottom-7"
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
            {/* Subtle bottom balloon tail */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-r border-b ${toneRing} bg-[#3B0202]/95`}
            />
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

/**
 * Access the global bottom balloon confirmation pop-up controller.
 */
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      showToast: () => undefined,
      dismissToast: () => undefined,
    };
  }
  return ctx;
}
