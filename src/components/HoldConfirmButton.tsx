"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

interface HoldConfirmButtonProps {
  label: string;
  holdingLabel?: string;
  hintText?: string;
  holdDurationMs?: number;
  disabled?: boolean;
  icon?: React.ReactNode;
  className?: string;
  ariaLabel?: string;
  onBeforeHold?: () => boolean;
  onComplete: () => void;
  onReleaseEarly?: () => void;
}

/**
 * Larger press-and-hold confirmation button with live fill progress to prevent accidental taps.
 */
export function HoldConfirmButton({
  label,
  holdingLabel,
  hintText = "Press & Hold",
  holdDurationMs = 650,
  disabled = false,
  icon,
  className = "",
  ariaLabel,
  onBeforeHold,
  onComplete,
  onReleaseEarly,
}: HoldConfirmButtonProps) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);

  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const isActiveRef = useRef(false);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const onReleaseEarlyRef = useRef(onReleaseEarly);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    onReleaseEarlyRef.current = onReleaseEarly;
  }, [onReleaseEarly]);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const resetHold = useCallback(
    (notifyEarly: boolean) => {
      if (!isActiveRef.current) return;
      const elapsed = performance.now() - startTimeRef.current;
      isActiveRef.current = false;
      stopLoop();
      setHolding(false);
      setProgress(0);
      if (notifyEarly && !completedRef.current && elapsed >= 30) {
        onReleaseEarlyRef.current?.();
      }
    },
    [stopLoop]
  );

  const beginHold = useCallback(() => {
    if (disabled || isActiveRef.current) return;
    if (onBeforeHold && !onBeforeHold()) return;

    completedRef.current = false;
    isActiveRef.current = true;
    startTimeRef.current = performance.now();
    setHolding(true);
    setProgress(0);

    const step = (now: number) => {
      if (!isActiveRef.current) return;
      const elapsed = now - startTimeRef.current;
      const pct = Math.min(1, elapsed / holdDurationMs);
      setProgress(pct);

      if (pct >= 1) {
        completedRef.current = true;
        isActiveRef.current = false;
        stopLoop();
        setHolding(false);
        setProgress(0);
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          try {
            navigator.vibrate(18);
          } catch {
            // ignore unsupported vibration errors
          }
        }
        onCompleteRef.current();
        return;
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, [disabled, holdDurationMs, onBeforeHold, stopLoop]);

  useEffect(() => stopLoop, [stopLoop]);

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel || `${label} (${hintText})`}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        beginHold();
      }}
      onPointerUp={() => resetHold(true)}
      onPointerLeave={() => resetHold(false)}
      onPointerCancel={() => resetHold(false)}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          beginHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          resetHold(true);
        }
      }}
      onBlur={() => resetHold(false)}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        WebkitTouchCallout: "none",
        WebkitUserSelect: "none",
      }}
      className={`group relative flex items-center justify-center gap-3 overflow-hidden select-none touch-manipulation bg-[#590505] text-[#FBE5C8] shadow-soft hover:bg-[#490404] disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
    >
      {/* Sweeping amber hold fill */}
      <span
        aria-hidden="true"
        style={{ width: `${Math.round(progress * 100)}%` }}
        className="pointer-events-none absolute inset-y-0 left-0 bg-[#D4802A]/45"
      />
      {/* Bottom crisp progress bar */}
      <span
        aria-hidden="true"
        style={{ width: `${Math.round(progress * 100)}%` }}
        className="pointer-events-none absolute bottom-0 left-0 h-1.5 bg-[#D4802A]"
      />

      <span className="relative z-10 flex items-center gap-2.5">
        {icon}
        <span>{holding && holdingLabel ? holdingLabel : label}</span>
      </span>

      <span
        className={`relative z-10 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold transition-colors ${
          holding
            ? "border-[#FBE5C8]/60 bg-[#D4802A] text-[#3B0202]"
            : "border-[#D4802A]/50 bg-[#3B0202]/70 text-[#FBE5C8]"
        }`}
      >
        {holding ? `${Math.round(progress * 100)}%` : hintText}
      </span>
    </button>
  );
}
