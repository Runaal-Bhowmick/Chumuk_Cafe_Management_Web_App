"use client";

import React, { useId } from "react";
import { withBasePath } from "@/lib/basePath";

const CHUMUK_BRUSH_STROKES = [
  {
    id: "c",
    d: "M 146 38 C 110 20, 72 44, 74 82 C 76 112, 118 114, 150 92",
    idx: 0,
  },
  {
    id: "h",
    d: "M 156 24 L 142 108 M 148 72 C 162 50, 188 52, 188 76 L 184 106",
    idx: 1,
  },
  {
    id: "u1",
    d: "M 198 56 L 194 94 C 194 110, 224 110, 234 90 L 238 56 L 234 106",
    idx: 2,
  },
  {
    id: "m",
    d: "M 248 56 L 244 106 M 248 68 C 260 50, 282 52, 282 76 L 278 106 M 282 68 C 294 50, 316 52, 316 76 L 312 106",
    idx: 3,
  },
  {
    id: "u2",
    d: "M 326 56 L 320 94 C 320 110, 348 110, 358 90 L 362 56 L 358 106",
    idx: 4,
  },
  {
    id: "k",
    d: "M 378 24 L 368 108 M 404 56 L 372 84 L 404 106",
    idx: 5,
  },
] as const;

interface ChumukLoopBannerProps {
  cafeName: string;
  logoImageUrl: string;
}

/**
 * Big hero banner playing the signature "Chumuk" brush-reveal name logo
 * animation continuously (without percentage text or loading progress bar).
 * Falls back to a static razor-sharp header when printing or saving to PDF.
 */
export function ChumukLoopBanner({
  cafeName,
  logoImageUrl,
}: ChumukLoopBannerProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const amberMaskId = `chumuk-loop-amber-${uid}`;
  const creamMaskId = `chumuk-loop-cream-${uid}`;
  const activeLogoSrc = withBasePath(logoImageUrl.trim() || "/logo.jpg");

  return (
    <div className="relative overflow-hidden rounded-3xl border border-[#590505] bg-[#3B0202] px-5 py-7 text-center text-[#FBE5C8] shadow-glass print-reset sm:px-8 sm:py-9">
      <div className="mx-auto flex max-w-xl flex-col items-center">
        {/* Cafe Brand Pill */}
        <div className="inline-flex items-center gap-2.5 rounded-full border border-[#D4802A]/45 bg-[#590505] px-3.5 py-1.5 shadow-soft">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={activeLogoSrc}
            alt={cafeName || "Chumuk Cafe"}
            className="h-8 w-8 rounded-full border border-[#D4802A]/75 object-cover"
          />
          <span className="font-mono text-xs font-extrabold uppercase tracking-wider text-[#FBE5C8]">
            {cafeName || "Chumuk Cafe"} • Official E-Bill
          </span>
        </div>

        {/* Continuous Looping Brush-Reveal "Chumuk" Logo (Screen) */}
        <div className="mt-4 w-full max-w-[270px] sm:max-w-[330px] print:hidden">
          <svg
            viewBox="0 0 460 142"
            className="h-auto w-full overflow-visible animate-loop-svg"
            role="img"
            aria-label="Chumuk"
          >
            <defs>
              <mask id={amberMaskId}>
                <rect width="460" height="142" fill="black" />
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
                    className={`animate-loop-brush-${stroke.idx}`}
                  />
                ))}
              </mask>

              <mask id={creamMaskId}>
                <rect width="460" height="142" fill="black" />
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
                    className={`animate-loop-brush-${stroke.idx}`}
                    style={{ animationDelay: "120ms" }}
                  />
                ))}
              </mask>
            </defs>

            {/* Amber leading brush edge */}
            <text
              x="230"
              y="102"
              textAnchor="middle"
              fontSize="92"
              fill="#D4802A"
              mask={`url(#${amberMaskId})`}
              style={{ fontFamily: "var(--font-script), cursive" }}
            >
              Chumuk
            </text>

            {/* Cream main brush sweep */}
            <text
              x="230"
              y="102"
              textAnchor="middle"
              fontSize="92"
              fill="#FBE5C8"
              mask={`url(#${creamMaskId})`}
              style={{ fontFamily: "var(--font-script), cursive" }}
            >
              Chumuk
            </text>

            {/* Full sharp lock-in layer */}
            <text
              x="230"
              y="102"
              textAnchor="middle"
              fontSize="92"
              fill="#FBE5C8"
              className="animate-loop-finish"
              style={{ fontFamily: "var(--font-script), cursive" }}
            >
              Chumuk
            </text>
          </svg>
        </div>

        {/* Crisp Static Wordmark shown when printing / saving PDF */}
        <p
          style={{ fontFamily: "var(--font-script), cursive" }}
          className="mt-3 hidden text-6xl leading-none text-[#FBE5C8] print:block"
        >
          Chumuk
        </p>

        <p className="mt-2 text-xs font-semibold text-[#FBE5C8]/85 sm:text-sm">
          Fresh Brews • Warm Conversations • Thank You for Visiting
        </p>
      </div>
    </div>
  );
}
