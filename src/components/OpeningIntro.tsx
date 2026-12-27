"use client";

import React, { useEffect, useState } from "react";

interface OpeningIntroProps {
  onComplete: () => void;
}

type IntroStage = "loading" | "crossfade" | "credit" | "exiting";

// Six sequential brush-mask strokes sweeping across "Chumuk" in Lobster script
const CHUMUK_BRUSH_STROKES = [
  {
    id: "c",
    d: "M 146 38 C 110 20, 72 44, 74 82 C 76 112, 118 114, 150 92",
    delay: 0,
    dur: 520,
  },
  {
    id: "h",
    d: "M 156 24 L 142 108 M 148 72 C 162 50, 188 52, 188 76 L 184 106",
    delay: 300,
    dur: 480,
  },
  {
    id: "u1",
    d: "M 198 56 L 194 94 C 194 110, 224 110, 234 90 L 238 56 L 234 106",
    delay: 600,
    dur: 440,
  },
  {
    id: "m",
    d: "M 248 56 L 244 106 M 248 68 C 260 50, 282 52, 282 76 L 278 106 M 282 68 C 294 50, 316 52, 316 76 L 312 106",
    delay: 900,
    dur: 540,
  },
  {
    id: "u2",
    d: "M 326 56 L 320 94 C 320 110, 348 110, 358 90 L 362 56 L 358 106",
    delay: 1280,
    dur: 440,
  },
  {
    id: "k",
    d: "M 378 24 L 368 108 M 404 56 L 372 84 L 404 106",
    delay: 1600,
    dur: 480,
  },
] as const;

const CREAM_STROKE_LAG_MS = 130;

/**
 * Full-screen opening splash animation matching the brush-draw preloader
 * ("Chumuk" + percentage loading bar) followed by the cream slide-in credit reveal.
 */
export function OpeningIntro({ onComplete }: OpeningIntroProps) {
  const [stage, setStage] = useState<IntroStage>("loading");
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reducedMotion) {
      const quickTimer = setTimeout(() => onComplete(), 180);
      return () => clearTimeout(quickTimer);
    }

    let rafId = 0;
    const loadDurationMs = 2550;
    const startMs = performance.now();

    const tick = (now: number) => {
      const raw = Math.min(1, (now - startMs) / loadDurationMs);
      // Smooth ease-out-in-out curve matching the video pacing (fast early, smooth finish)
      const eased =
        raw < 0.5
          ? 2 * raw * raw
          : 1 - Math.pow(-2 * raw + 2, 2) / 2;
      setPercent(Math.min(100, Math.round(eased * 100)));
      if (raw < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);

    const tCrossfade = setTimeout(() => setStage("crossfade"), 2700);
    const tCredit = setTimeout(() => setStage("credit"), 3050);
    const tExit = setTimeout(() => setStage("exiting"), 4750);
    const tDone = setTimeout(() => onComplete(), 5150);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(tCrossfade);
      clearTimeout(tCredit);
      clearTimeout(tExit);
      clearTimeout(tDone);
    };
  }, [onComplete]);

  const darkHidden = stage !== "loading";
  const showCredit = stage === "credit" || stage === "exiting";

  return (
    <div
      className={`fixed inset-0 z-[80] overflow-hidden select-none transition-opacity duration-400 ${
        stage === "exiting" ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      aria-label="Chumuk Cafe Opening"
    >
      {/* Cream Background Stage (revealed after dark loading screen fades) */}
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#FBEADB] px-6 text-center">
        {/* Top-left subtle script mark echoing the reference stage */}
        <span
          style={{ fontFamily: "var(--font-script), cursive" }}
          className={`absolute left-5 top-5 text-2xl text-[#3B0202] transition-opacity duration-500 sm:left-8 sm:top-6 sm:text-3xl ${
            darkHidden ? "opacity-100" : "opacity-0"
          }`}
        >
          Chumuk
        </span>

        {showCredit && (
          <div className="relative flex max-w-2xl flex-col items-center">
            <p className="animate-credit-heading text-2xl font-extrabold tracking-tight text-[#3B0202] sm:text-4xl">
              CHUMUK CAFE
            </p>

            {/* Tilted amber-and-cream framed ribbon wiping in smoothly from the left */}
            <div className="animate-credit-wipe mt-3 inline-flex items-center justify-center rounded-2xl border-[3px] border-[#FFF9F2] bg-[#D4802A] px-6 py-3.5 shadow-xl sm:px-9 sm:py-4">
              <span className="text-lg font-extrabold tracking-tight text-[#FFF9F2] sm:text-2xl">
                ☕ Made By Runaal For Chumuk
              </span>
            </div>

            <p className="animate-credit-sub mt-5 text-xs font-semibold text-[#6E4B43] sm:text-sm">
              Fresh Brews • Counter POS • Live Billing
            </p>
          </div>
        )}
      </div>

      {/* Dark Espresso Stage (Stage 1: Brush Draw "Chumuk" + Percentage + Loading Bar) */}
      <div
        className={`absolute inset-0 flex flex-col items-center justify-center bg-[#3B0202] px-6 transition-[opacity,transform] duration-500 ease-out ${
          darkHidden
            ? "opacity-0 scale-[1.04] pointer-events-none"
            : "opacity-100 scale-100"
        }`}
      >
        <div className="w-full max-w-[340px] sm:max-w-[420px]">
          <svg
            viewBox="0 0 460 150"
            className="h-auto w-full overflow-visible"
            role="img"
            aria-label="Chumuk"
          >
            <defs>
              {/* Leading Amber Mask */}
              <mask id="chumuk-mask-amber">
                <rect width="460" height="150" fill="black" />
                {CHUMUK_BRUSH_STROKES.map((stroke) => (
                  <path
                    key={`amber-${stroke.id}`}
                    d={stroke.d}
                    pathLength={1}
                    fill="none"
                    stroke="white"
                    strokeWidth="48"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="animate-intro-brush"
                    style={
                      {
                        "--brush-delay": `${stroke.delay}ms`,
                        "--brush-dur": `${stroke.dur}ms`,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </mask>

              {/* Trailing Cream Mask (lags slightly behind amber edge) */}
              <mask id="chumuk-mask-cream">
                <rect width="460" height="150" fill="black" />
                {CHUMUK_BRUSH_STROKES.map((stroke) => (
                  <path
                    key={`cream-${stroke.id}`}
                    d={stroke.d}
                    pathLength={1}
                    fill="none"
                    stroke="white"
                    strokeWidth="48"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="animate-intro-brush"
                    style={
                      {
                        "--brush-delay": `${stroke.delay + CREAM_STROKE_LAG_MS}ms`,
                        "--brush-dur": `${stroke.dur}ms`,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </mask>
            </defs>

            {/* Layer 1: Warm Amber Leading Brush Reveal */}
            <text
              x="230"
              y="106"
              textAnchor="middle"
              fontSize="94"
              fill="#D4802A"
              mask="url(#chumuk-mask-amber)"
              style={{ fontFamily: "var(--font-script), cursive" }}
            >
              Chumuk
            </text>

            {/* Layer 2: Crisp Cream Main Brush Sweep */}
            <text
              x="230"
              y="106"
              textAnchor="middle"
              fontSize="94"
              fill="#FBE5C8"
              mask="url(#chumuk-mask-cream)"
              style={{ fontFamily: "var(--font-script), cursive" }}
            >
              Chumuk
            </text>

            {/* Layer 3: Razor-sharp final cream lock-in after brush sweep */}
            <text
              x="230"
              y="106"
              textAnchor="middle"
              fontSize="94"
              fill="#FBE5C8"
              className="animate-intro-finish"
              style={{ fontFamily: "var(--font-script), cursive" }}
            >
              Chumuk
            </text>
          </svg>
        </div>

        {/* Percentage + Thin Progress Bar matching the video */}
        <div className="mt-6 flex flex-col items-center">
          <p className="font-mono text-lg font-bold tracking-wider text-[#FBE5C8] tabular-nums sm:text-xl">
            {percent} %
          </p>
          <div className="mt-2 h-[3px] w-44 overflow-hidden rounded-full bg-[#FBE5C8]/25 sm:w-52">
            <div
              style={{ width: `${percent}%` }}
              className="h-full rounded-full bg-[#FBE5C8]"
            />
          </div>
        </div>
      </div>

      {/* Subtle Skip button for busy counter rushes */}
      <button
        type="button"
        onClick={onComplete}
        className={`absolute right-4 top-4 z-10 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors sm:right-6 sm:top-6 ${
          darkHidden
            ? "border-[#E5D1C1] bg-[#FFF9F2]/85 text-[#590505] hover:bg-[#FFF9F2]"
            : "border-white/20 bg-white/10 text-[#FBE5C8]/85 hover:bg-white/20"
        }`}
      >
        Skip
      </button>
    </div>
  );
}
