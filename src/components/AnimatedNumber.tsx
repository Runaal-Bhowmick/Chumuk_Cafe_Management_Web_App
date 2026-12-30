"use client";

import React, { useEffect, useRef, useState } from "react";
import { formatCurrency } from "@/lib/format";

interface AnimatedNumberProps {
  value: number;
  mode?: "integer" | "currency";
  currencySymbol?: string;
  alwaysShowDecimals?: boolean;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
  className?: string;
}

/**
 * Counts smoothly from 0 on mount and between numeric updates whenever values change.
 */
export function AnimatedNumber({
  value,
  mode = "integer",
  currencySymbol = "₹",
  alwaysShowDecimals = false,
  prefix = "",
  suffix = "",
  durationMs = 680,
  className = "",
}: AnimatedNumberProps) {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [displayValue, setDisplayValue] = useState<number>(0);
  const currentRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const from = currentRef.current;
    const to = safeTarget;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion || Math.abs(to - from) < 0.0001) {
      rafRef.current = requestAnimationFrame(() => {
        currentRef.current = to;
        setDisplayValue(to);
      });
      return () => {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      };
    }

    let startMs: number | null = null;

    const tick = (now: number) => {
      if (startMs === null) startMs = now;
      const elapsed = now - startMs;
      const progress = Math.min(1, elapsed / durationMs);
      // Cubic ease-out for crisp fast-in, smooth settle
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = from + (to - from) * eased;

      currentRef.current = progress >= 1 ? to : nextVal;
      setDisplayValue(currentRef.current);

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [safeTarget, durationMs]);

  let formatted: string;
  if (mode === "currency") {
    formatted = formatCurrency(displayValue, currencySymbol, alwaysShowDecimals);
  } else {
    formatted = Math.round(displayValue).toLocaleString("en-IN");
  }

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
