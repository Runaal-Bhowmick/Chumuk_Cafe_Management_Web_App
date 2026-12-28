"use client";

import React, { useRef, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { Moon, Sun } from "lucide-react";

export type ThemeMode = "light" | "dark";

export const THEME_STORAGE_KEY = "chumuk_theme_mode_v1";
const THEME_CHANGE_EVENT = "chumuk-theme-change";

interface ViewTransitionHandle {
  ready: Promise<void>;
  finished: Promise<void>;
}

let activeTransitionToken = 0;

function readThemeMode(): ThemeMode {
  if (typeof window === "undefined") return "light";
  if (document.documentElement.dataset.theme === "dark") return "dark";
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function subscribeTheme(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === THEME_STORAGE_KEY) {
      const next = event.newValue === "dark" ? "dark" : "light";
      document.documentElement.dataset.theme = next;
      document.documentElement.classList.toggle("dark", next === "dark");
      updateThemeColorMeta(next);
      onStoreChange();
    }
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
  };
}

function updateThemeColorMeta(mode: ThemeMode) {
  const color = mode === "dark" ? "#1C0808" : "#590505";
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  metas.forEach((meta) => meta.setAttribute("content", color));
}

export function applyThemeMode(next: ThemeMode) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = next;
  document.documentElement.classList.toggle("dark", next === "dark");
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Ignore storage quota / private-browsing write errors
  }
  updateThemeColorMeta(next);
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

function runFallbackCircleWave(next: ThemeMode, x: number, y: number, endRadius: number) {
  const overlay = document.createElement("div");
  overlay.setAttribute("aria-hidden", "true");
  overlay.style.position = "fixed";
  overlay.style.inset = "0";
  overlay.style.zIndex = "99999";
  overlay.style.pointerEvents = "none";
  overlay.style.backgroundColor = next === "dark" ? "#150606" : "#FBEADB";
  overlay.style.clipPath = `circle(0px at ${x}px ${y}px)`;
  document.body.appendChild(overlay);

  const expand = overlay.animate(
    {
      clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`],
    },
    {
      duration: 420,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: "forwards",
    }
  );

  expand.finished
    .then(() => {
      applyThemeMode(next);
      return overlay.animate(
        { opacity: [1, 0] },
        { duration: 180, easing: "ease-out", fill: "forwards" }
      ).finished;
    })
    .catch(() => {
      applyThemeMode(next);
    })
    .finally(() => {
      overlay.remove();
    });
}

export function ThemeToggleButton() {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const mode = useSyncExternalStore<ThemeMode>(subscribeTheme, readThemeMode, () => "light");
  const isDark = mode === "dark";

  const handleToggle = () => {
    const next: ThemeMode = isDark ? "light" : "dark";
    const rect = buttonRef.current?.getBoundingClientRect();
    const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 36;
    const y = rect ? rect.top + rect.height / 2 : 28;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduceMotion) {
      applyThemeMode(next);
      return;
    }

    const doc = document as unknown as {
      startViewTransition?: (cb: () => void) => ViewTransitionHandle;
    };
    if (typeof doc.startViewTransition === "function") {
      const token = ++activeTransitionToken;
      document.documentElement.setAttribute("data-theme-transitioning", "true");

      try {
        const transition = doc.startViewTransition(() => {
          flushSync(() => {
            applyThemeMode(next);
          });
        });

        transition.ready
          .then(() => {
            if (token !== activeTransitionToken) return;
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${endRadius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 620,
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                pseudoElement: "::view-transition-new(root)",
              }
            );
          })
          .catch(() => {
            // View transition skipped or superseded
          });

        transition.finished.finally(() => {
          if (token === activeTransitionToken) {
            document.documentElement.removeAttribute("data-theme-transitioning");
          }
        });
      } catch {
        document.documentElement.removeAttribute("data-theme-transitioning");
        applyThemeMode(next);
      }
      return;
    }

    runFallbackCircleWave(next, x, y, endRadius);
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={handleToggle}
      aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      aria-pressed={isDark}
      data-testid="theme-toggle-btn"
      className={`inline-flex h-10 items-center gap-1.5 rounded-[10px] border px-3 text-sm font-bold transition-colors active:scale-[0.97] ${
        isDark
          ? "border-[#563333] bg-[#2D1414] text-[#F3A64B] hover:border-[#D4802A]/60 hover:bg-[#3A1919]"
          : "border-[#E5D1C1] bg-[#FFF9F2] text-[#590505] hover:border-[#590505]/40 hover:bg-[#FBEADB]"
      }`}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-[#F3A64B]" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-[#590505]" aria-hidden="true" />
      )}
      <span className="hidden sm:inline">{isDark ? "Light" : "Dark"}</span>
    </button>
  );
}
