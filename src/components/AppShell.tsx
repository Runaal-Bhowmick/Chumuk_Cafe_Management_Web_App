"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  HelpCircle,
  History,
  Home,
  LogOut,
  Plus,
  ReceiptText,
  Settings,
  Star,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { ThemeToggleButton } from "./ThemeToggleButton";
import { withBasePath } from "@/lib/basePath";
import { useCafeStore } from "@/lib/store";
import { BusinessToggleButton } from "./BusinessStatusControls";
import { LoginScreen } from "./LoginScreen";
import { OpeningIntro } from "./OpeningIntro";
import { useToast } from "./ToastProvider";

const NAV_LINKS = [
  {
    href: "/",
    label: "Home",
    subtitle: "Dashboard, daily sales & quick actions",
    icon: Home,
  },
  {
    href: "/new-order",
    label: "New Order",
    subtitle: "Quick items, search & continuous ID",
    icon: Plus,
  },
  {
    href: "/orders",
    label: "Orders & Billing",
    subtitle: "Pending & completed queue",
    icon: ReceiptText,
  },
  {
    href: "/credits",
    label: "Unpaid Credits",
    subtitle: "Customer pay-later & due ledger",
    icon: Wallet,
  },
  {
    href: "/analytics",
    label: "Analytics",
    subtitle: "Daily, weekly, monthly & yearly",
    icon: BarChart3,
  },
  {
    href: "/menu",
    label: "Menu Manager",
    subtitle: "Dishes, availability & frequent items",
    icon: UtensilsCrossed,
  },
  {
    href: "/favourites",
    label: "Favourites",
    subtitle: "Regular customers & WhatsApp",
    icon: Star,
  },
  {
    href: "/history",
    label: "Order History",
    subtitle: "Current month bills (Workbook 1)",
    icon: History,
  },
  {
    href: "/settings",
    label: "Settings",
    subtitle: "GST %, Google Sheets & brand setup",
    icon: Settings,
  },
  {
    href: "/help",
    label: "Help",
    subtitle: "Workflow & Google Sheets guide",
    icon: HelpCircle,
  },
] as const;

const TABS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/orders", label: "Orders", icon: ReceiptText },
  { href: "/new-order", label: "New order", icon: Plus },
  { href: "/menu", label: "Menu", icon: UtensilsCrossed },
] as const;

const DESKTOP_TABS = [
  ...TABS,
  { href: "/favourites", label: "Favourites", icon: Star },
] as const;

function normalizeRoutePath(path?: string | null): string {
  if (!path || path === "/") return "/";
  return path.replace(/\/+$/, "") || "/";
}

function isRouteActive(currentPath: string, href: string): boolean {
  return normalizeRoutePath(currentPath) === normalizeRoutePath(href);
}

/** Smooth 3-bar Hamburger icon that morphs cleanly into a Cross (X) when open. */
function MorphingMenuIcon({ open }: { open: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="relative flex h-5 w-5 items-center justify-center"
    >
      <span
        className={`absolute h-[2px] w-[18px] rounded-full bg-current transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? "translate-y-0 rotate-45" : "-translate-y-[5.5px] rotate-0"
        }`}
      />
      <span
        className={`absolute h-[2px] w-[18px] rounded-full bg-current transition-[transform,opacity] duration-200 ease-out ${
          open ? "scale-x-0 opacity-0" : "scale-x-100 opacity-100"
        }`}
      />
      <span
        className={`absolute h-[2px] w-[18px] rounded-full bg-current transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? "translate-y-0 -rotate-45" : "translate-y-[5.5px] rotate-0"
        }`}
      />
    </span>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const normalizedPathname = normalizeRoutePath(pathname);
  const [introDone, setIntroDone] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pendingDrawerHref, setPendingDrawerHref] = useState<string | null>(null);
  const closeDrawerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drawerPillRef = useRef<HTMLDivElement | null>(null);
  const drawerLinkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const desktopPillRef = useRef<HTMLDivElement | null>(null);
  const desktopLinkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});

  const effectiveDrawerHref = pendingDrawerHref ?? normalizedPathname;

  const openDrawer = useCallback(() => {
    if (closeDrawerTimerRef.current) {
      clearTimeout(closeDrawerTimerRef.current);
      closeDrawerTimerRef.current = null;
    }
    setPendingDrawerHref(null);
    setDrawerOpen(true);
  }, []);

  const closeDrawerNow = useCallback(() => {
    if (closeDrawerTimerRef.current) {
      clearTimeout(closeDrawerTimerRef.current);
      closeDrawerTimerRef.current = null;
    }
    setPendingDrawerHref(null);
    setDrawerOpen(false);
  }, []);

  const handleDrawerLinkClick = useCallback(
    (href: string) => {
      const targetPath = normalizeRoutePath(href);
      if (targetPath === normalizedPathname) {
        closeDrawerNow();
        return;
      }
      if (closeDrawerTimerRef.current) {
        clearTimeout(closeDrawerTimerRef.current);
      }
      setPendingDrawerHref(targetPath);
      closeDrawerTimerRef.current = setTimeout(() => {
        closeDrawerTimerRef.current = null;
        setPendingDrawerHref(null);
        setDrawerOpen(false);
      }, 260);
    },
    [closeDrawerNow, normalizedPathname]
  );

  useEffect(() => {
    return () => {
      if (closeDrawerTimerRef.current) {
        clearTimeout(closeDrawerTimerRef.current);
      }
    };
  }, []);
  const {
    hydrated,
    isAuthenticated,
    authUser,
    logout,
    settings,
    pendingOrders,
    unpaidCustomerCount,
  } = useCafeStore();
  const { showToast } = useToast();
  const activeLogoSrc = withBasePath(settings.logoImageUrl.trim() || "/logo.jpg");

  const handleIntroComplete = useCallback(() => {
    setIntroDone(true);
  }, []);

  // Register PWA Service Worker and auto-refresh tab when a new SW version takes control
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const swContainer = navigator.serviceWorker;
    const hadController = Boolean(swContainer.controller);
    let reloading = false;
    const onControllerChange = () => {
      if (hadController && !reloading) {
        reloading = true;
        window.location.reload();
      }
    };
    swContainer.addEventListener("controllerchange", onControllerChange);

    swContainer
      .register(withBasePath("/sw.js"), {
        scope: withBasePath("/"),
        updateViaCache: "none",
      })
      .then((reg) => reg.update().catch(() => undefined))
      .catch(() => undefined);

    return () => {
      swContainer.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawerNow();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeDrawerNow, drawerOpen]);

  useEffect(() => {
    if (!hydrated || !isAuthenticated) return;

    const syncPills = () => {
      const dPill = drawerPillRef.current;
      const dTarget = drawerLinkRefs.current[effectiveDrawerHref];
      if (dPill) {
        if (dTarget) {
          dPill.style.opacity = "1";
          dPill.style.height = `${dTarget.offsetHeight}px`;
          dPill.style.transform = `translate3d(0, ${dTarget.offsetTop}px, 0)`;
        } else {
          dPill.style.opacity = "0";
        }
      }

      const topPill = desktopPillRef.current;
      const activeTopHref = pendingDrawerHref ?? normalizedPathname;
      const topTarget = desktopLinkRefs.current[activeTopHref];
      if (topPill) {
        if (topTarget && topTarget.offsetWidth > 0) {
          topPill.style.opacity = "1";
          topPill.style.width = `${topTarget.offsetWidth}px`;
          topPill.style.height = `${topTarget.offsetHeight}px`;
          topPill.style.transform = `translate3d(${topTarget.offsetLeft}px, ${topTarget.offsetTop}px, 0)`;
        } else {
          topPill.style.opacity = "0";
        }
      }
    };

    syncPills();
    const raf = requestAnimationFrame(syncPills);
    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncPills) : null;
    if (ro) {
      const dTarget = drawerLinkRefs.current[effectiveDrawerHref];
      if (dTarget) ro.observe(dTarget);
      const topTarget = desktopLinkRefs.current[pendingDrawerHref ?? normalizedPathname];
      if (topTarget) ro.observe(topTarget);
    }
    window.addEventListener("resize", syncPills);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("resize", syncPills);
    };
  }, [
    drawerOpen,
    effectiveDrawerHref,
    hydrated,
    isAuthenticated,
    normalizedPathname,
    pendingDrawerHref,
    pendingOrders.length,
    unpaidCustomerCount,
  ]);

  useEffect(() => {
    if (!drawerOpen) return;
    const activeEl = drawerLinkRefs.current[effectiveDrawerHref];
    if (activeEl) {
      activeEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [drawerOpen, effectiveDrawerHref]);

  const isPublicInvoiceRoute = pathname.startsWith("/invoice");
  const activeBottomHref = pendingDrawerHref ?? normalizedPathname;
  const matchedBottomIdx = TABS.findIndex((t) =>
    isRouteActive(activeBottomHref, t.href)
  );
  const activeBottomIdx =
    drawerOpen && pendingDrawerHref === null
      ? 4
      : matchedBottomIdx >= 0
        ? matchedBottomIdx
        : 4;

  return (
    <>
      {!introDone && !isPublicInvoiceRoute && (
        <OpeningIntro onComplete={handleIntroComplete} />
      )}

      {!hydrated ? (
        <div className="min-h-screen bg-[#FBEADB]" aria-busy="true" />
      ) : isPublicInvoiceRoute ? (
        <div className="min-h-screen flex flex-col bg-[#FBEADB] text-[#2D0A0A]">
          <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 pt-5 pb-10 sm:px-6 sm:pt-7">
            {children}
          </main>
        </div>
      ) : !isAuthenticated ? (
        introDone ? (
          <LoginScreen />
        ) : (
          <div className="min-h-screen bg-[#FBEADB]" aria-busy="true" />
        )
      ) : (
    <div className="min-h-screen flex flex-col bg-[#FBEADB] text-[#2D0A0A]">
      {/* Dedicated Permanent Header */}
      <header className="no-print sticky top-0 z-[60] w-full border-b border-[#E5D1C1] bg-[#FFF9F2]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          {/* Left: Morphing Hamburger <-> Cross Menu Button */}
          <button
            type="button"
            onClick={() => (drawerOpen ? closeDrawerNow() : openDrawer())}
            aria-label={drawerOpen ? "Close menu" : "Open menu"}
            aria-expanded={drawerOpen}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-[10px] border text-[#590505] transition-colors active:scale-[0.98] ${
              drawerOpen
                ? "border-[#590505]/45 bg-[#FBEADB]"
                : "border-[#E5D1C1] bg-[#FFF9F2] hover:border-[#590505]/40 hover:bg-[#FBEADB]"
            }`}
          >
            <MorphingMenuIcon open={drawerOpen} />
          </button>

          {/* Center: Chumuk Cafe Logo (Logo-only by default, optional text via Settings) */}
          <Link
            href="/"
            className="flex items-center justify-center px-2"
            aria-label={settings.cafeName}
          >
            {settings.showHeaderLogoText ? (
              <div className="flex items-center gap-2.5 rounded-full border border-[#E5D1C1] bg-[#FFF9F2] px-2.5 py-1 shadow-soft">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeLogoSrc}
                  alt={settings.cafeName}
                  className="h-9 w-9 rounded-full border border-[#D4802A]/60 object-cover"
                />
                <span className="pr-1 text-sm font-extrabold tracking-tight text-[#590505] sm:text-base">
                  {settings.logoText || settings.cafeName}
                </span>
              </div>
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={activeLogoSrc}
                alt={settings.cafeName}
                className="h-11 w-11 rounded-full border-2 border-[#D4802A]/75 object-cover shadow-soft"
              />
            )}
          </Link>

          <nav aria-label="Primary" className="relative ml-auto mr-2 hidden items-center gap-1 md:flex">
            <div
              ref={desktopPillRef}
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-0 z-0 rounded-full bg-[#590505] shadow-soft opacity-0 transition-[transform,width,height,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
            />
            {DESKTOP_TABS.map((t) => {
              const activeDesktopHref = pendingDrawerHref ?? normalizedPathname;
              const isDesktopActive = isRouteActive(activeDesktopHref, t.href);
              return (
                <Link
                  key={t.href}
                  ref={(el) => {
                    desktopLinkRefs.current[normalizeRoutePath(t.href)] = el;
                  }}
                  href={t.href}
                  aria-current={isDesktopActive ? "page" : undefined}
                  className={`relative z-10 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors duration-200 ${
                    isDesktopActive
                      ? "text-[#FBE5C8]"
                      : "text-[#590505] hover:bg-[#F2DFCF]"
                  }`}
                >
                  {t.label}
                  {t.href === "/orders" && pendingOrders.length > 0 && (
                    <span className="ml-1.5 rounded-full bg-[#D4802A] px-1.5 text-xs text-[#3B0202]">
                      {pendingOrders.length}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right: Dark / Light Mode Circular Toggle */}
          <ThemeToggleButton />
        </div>
      </header>

      {/* Slide-out Hamburger Global Navigation Menu */}
      <div
        className={`fixed inset-x-0 top-16 bottom-0 z-50 flex transition-[visibility] duration-0 ${
          drawerOpen ? "visible" : "invisible pointer-events-none"
        }`}
        style={{ transitionDelay: drawerOpen ? "0ms" : "320ms" }}
        role="dialog"
        aria-modal="true"
        aria-hidden={!drawerOpen}
        inert={!drawerOpen ? true : undefined}
        aria-label="Global Navigation Menu"
      >
        {/* Backdrop */}
        <div
          aria-hidden="true"
          onClick={closeDrawerNow}
          className={`fixed inset-x-0 top-16 bottom-0 bg-[#3B0202]/50 backdrop-blur-[2px] transition-opacity duration-300 ease-out ${
            drawerOpen ? "opacity-100" : "opacity-0"
          }`}
        />

        {/* Drawer Panel */}
        <aside
          className={`relative z-10 m-2.5 flex h-[calc(100dvh-4rem-1.25rem)] w-80 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] shadow-2xl transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform sm:m-3 sm:h-[calc(100dvh-4rem-1.5rem)] ${
            drawerOpen
              ? "translate-x-0 scale-100 opacity-100"
              : "-translate-x-[108%] scale-[0.97] opacity-0"
          }`}
        >
          <div className="flex items-center justify-between border-b border-[#E5D1C1] bg-[#590505] px-5 py-4 text-[#FBE5C8]">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeLogoSrc}
                alt={settings.cafeName}
                className="h-10 w-10 rounded-full border border-[#D4802A]/70 bg-[#FBEADB] object-cover"
              />
              <div>
                <p className="text-sm font-extrabold tracking-tight">
                  {settings.cafeName}
                </p>
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#D4802A]">
                  Menu &amp; Navigation
                </p>
              </div>
            </div>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Hamburger Menu Navigation">
            <ul className="relative space-y-1.5">
              <div
                ref={drawerPillRef}
                aria-hidden="true"
                data-testid="drawer-tab-pill-glide"
                className="pointer-events-none absolute inset-x-0 top-0 z-0 rounded-2xl bg-[#590505] shadow-soft opacity-0 transition-[transform,height,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
              />
              {NAV_LINKS.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(effectiveDrawerHref, item.href);
                const showPendingBadge =
                  item.href === "/orders" && pendingOrders.length > 0;
                const showCreditsBadge =
                  item.href === "/credits" && unpaidCustomerCount > 0;
                return (
                  <li key={item.href}>
                    <Link
                      ref={(el) => {
                        drawerLinkRefs.current[normalizeRoutePath(item.href)] = el;
                      }}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => handleDrawerLinkClick(item.href)}
                      className={`relative z-10 flex items-center justify-between rounded-2xl px-3.5 py-2.5 transition-colors duration-200 ${
                        active
                          ? "text-[#FBE5C8]"
                          : "text-[#2D0A0A] hover:bg-[#FBEADB]"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon
                          className={`h-5 w-5 shrink-0 transition-colors duration-200 ${
                            active ? "text-[#D4802A]" : "text-[#590505]"
                          }`}
                        />
                        <div>
                          <p className="text-sm font-bold leading-tight">
                            {item.label}
                          </p>
                          <p
                            className={`text-xs transition-colors duration-200 ${
                              active ? "text-[#FBE5C8]/80" : "text-[#6E4B43]"
                            }`}
                          >
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                      {(showPendingBadge || showCreditsBadge) && (
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-xs font-bold ${
                            active
                              ? "bg-[#D4802A] text-[#3B0202]"
                              : "bg-[#FDECD7] text-[#590505] border border-[#D4802A]/40"
                          }`}
                        >
                          {showCreditsBadge
                            ? unpaidCustomerCount
                            : pendingOrders.length}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="border-t border-[#E5D1C1] bg-[#FBEADB] px-5 py-3.5 text-center space-y-2.5">
            <BusinessToggleButton
              variant="drawer"
              onAfterToggle={closeDrawerNow}
            />
            <button
              type="button"
              onClick={() => {
                closeDrawerNow();
                logout();
                showToast("Signed out cleanly", { tone: "info" });
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#590505]/25 bg-[#FFF9F2] px-3.5 py-2 text-xs font-extrabold text-[#590505] hover:bg-[#FDECD7]"
            >
              <LogOut className="h-3.5 w-3.5 text-[#D4802A]" />
              <span>Log Out ({authUser || "admin"})</span>
            </button>
            <div>
              <p className="text-xs font-bold text-[#590505]">
                ☕ Made By Runaal For Chumuk
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[#6E4B43]">
                {settings.cafeName} • PWA v8.4
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* Main Content with smooth page transition */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pt-5 pb-28 sm:px-6 sm:pt-7 md:pb-10">
        <div key={pathname} className="animate-page-enter flex-1">
          {children}
        </div>
        <footer className="no-print mt-8 border-t border-[#E5D1C1] pt-4 text-center">
          <p className="text-xs font-bold text-[#590505]">
            ☕ Made By Runaal For Chumuk
          </p>
        </footer>
      </main>

      {/* Mobile bottom tab bar with horizontal Tab Pill Glide */}
      <nav
        aria-label="Tabs"
        className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[#E5D1C1] bg-[#FFF9F2] pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div
          aria-hidden="true"
          data-testid="bottom-tab-pill-glide"
          className="pointer-events-none absolute inset-y-0 left-0 z-0 flex w-1/5 items-start justify-center pt-2 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
          style={{ transform: `translate3d(${activeBottomIdx * 100}%, 0, 0)` }}
        >
          <span className="h-8 w-14 rounded-full bg-[#590505] shadow-soft" />
        </div>
        {TABS.map((t, idx) => {
          const Icon = t.icon;
          const active = activeBottomIdx === idx;
          const primary = t.href === "/new-order";
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={`relative z-10 flex h-16 flex-col items-center justify-start gap-1 pt-2 text-xs font-semibold transition-colors duration-200 ${
                active ? "font-bold text-[#590505]" : "text-[#6E4B43]"
              }`}
            >
              <span
                className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200 ${
                  active
                    ? "text-[#FBE5C8]"
                    : primary
                      ? "border border-[#D4802A]/45 bg-[#FDECD7] text-[#590505]"
                      : ""
                }`}
              >
                <Icon className="h-5 w-5" />
              </span>
              {t.label}
              {t.href === "/orders" && pendingOrders.length > 0 && (
                <span className="absolute right-3 top-1 rounded-full bg-[#D4802A] px-1.5 text-xs text-[#3B0202]">
                  {pendingOrders.length}
                </span>
              )}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => (drawerOpen ? closeDrawerNow() : openDrawer())}
          aria-expanded={drawerOpen}
          className={`relative z-10 flex h-16 flex-col items-center justify-start gap-1 pt-2 text-xs font-semibold transition-colors duration-200 ${
            activeBottomIdx === 4 ? "font-bold text-[#590505]" : "text-[#6E4B43]"
          }`}
        >
          <span
            className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200 ${
              activeBottomIdx === 4 ? "text-[#FBE5C8]" : ""
            }`}
          >
            <MorphingMenuIcon open={drawerOpen} />
          </span>
          More
        </button>
      </nav>
    </div>
      )}
    </>
  );
}
