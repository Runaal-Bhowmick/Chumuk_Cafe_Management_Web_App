"use client";

import React, { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, Lock, LogIn, User } from "lucide-react";
import { withBasePath } from "@/lib/basePath";
import { useCafeStore } from "@/lib/store";
import { useToast } from "./ToastProvider";

/**
 * Branded sign-in interface gating access to the Chumuk Cafe POS & Billing PWA.
 */
export function LoginScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const { settings, login } = useCafeStore();
  const { showToast } = useToast();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const activeLogoSrc = withBasePath(settings.logoImageUrl.trim() || "/logo.jpg");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError("");
    setIsSubmitting(true);

    try {
      const result = await login(username, password, rememberDevice);
      if (!result.ok) {
        const msg = result.error || "Invalid username or password.";
        setError(msg);
        showToast(msg, { tone: "error" });
        return;
      }

      showToast(`Welcome to ${settings.cafeName}!`, {
        detail: `Signed in as ${username.trim() || settings.authUsername || "admin"}`,
        tone: "success",
      });

      if (pathname === "/login" || pathname === "/login/") {
        router.replace("/");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#FBEADB] px-4 py-8 text-[#2D0A0A]">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
        <div className="animate-modal-pop overflow-hidden rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] shadow-glass">
          {/* Top Brand Banner */}
          <div className="flex flex-col items-center border-b border-[#E5D1C1] bg-[#3B0202] px-6 py-7 text-center text-[#FBE5C8]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeLogoSrc}
              alt={settings.cafeName}
              className="h-16 w-16 rounded-full border-2 border-[#D4802A] bg-[#FBEADB] object-cover shadow-soft"
            />
            <h1
              style={{ fontFamily: "var(--font-script), cursive" }}
              className="mt-3 text-4xl font-normal tracking-normal text-[#FBE5C8]"
            >
              Chumuk
            </h1>
            <p className="mt-1 font-mono text-xs font-bold uppercase tracking-wider text-[#D4802A]">
              Staff &amp; Admin Login
            </p>
          </div>

          {/* Sign-In Form */}
          <form onSubmit={handleSubmit} className="space-y-4 p-6 sm:p-7">
            <div>
              <label
                htmlFor="login-username"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#2D0A0A]"
              >
                <User className="h-3.5 w-3.5 text-[#590505]" />
                <span>Username</span>
              </label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => {
                  setError("");
                  setUsername(e.target.value);
                }}
                placeholder="Enter username"
                className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-4 py-3 text-sm font-medium text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#2D0A0A]"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#590505]" />
                <span>Password</span>
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setError("");
                    setPassword(e.target.value);
                  }}
                  placeholder="Enter password"
                  className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] py-3 pl-4 pr-11 text-sm font-medium text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="no-press-scale absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-[#6E4B43] hover:bg-[#FBEADB] hover:text-[#590505]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#E5D1C1] bg-[#FAF2EA] px-3.5 py-2.5 text-xs font-semibold text-[#6E4B43]">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
                className="h-4 w-4 accent-[#590505]"
              />
              <span>Keep me signed in on this device</span>
            </label>

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-[#EF4444]/30 bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C]"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[3.35rem] w-full items-center justify-center gap-2 rounded-2xl bg-[#590505] px-5 py-3.5 text-sm font-extrabold text-[#FBE5C8] shadow-soft transition-colors hover:bg-[#3B0202] disabled:cursor-not-allowed disabled:opacity-65 sm:text-base"
            >
              <LogIn className="h-4 w-4 text-[#D4802A]" />
              <span>
                {isSubmitting ? "Verifying..." : `Sign In to ${settings.cafeName}`}
              </span>
            </button>

            <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] font-medium text-[#6E4B43]">
              <Lock className="h-3 w-3 text-[#D4802A]" />
              <span>Protected Counter Access</span>
            </div>
          </form>
        </div>
      </div>

      <footer className="mt-8 border-t border-[#E5D1C1] pt-4 text-center">
        <p className="text-xs font-bold text-[#590505]">
          ☕ Made By Runaal For Chumuk
        </p>
      </footer>
    </div>
  );
}
