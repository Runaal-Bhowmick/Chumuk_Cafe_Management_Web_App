"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoginScreen } from "@/components/LoginScreen";
import { useCafeStore } from "@/lib/store";

export default function LoginPage() {
  const router = useRouter();
  const { hydrated, isAuthenticated } = useCafeStore();

  useEffect(() => {
    if (hydrated && isAuthenticated) {
      router.replace("/");
    }
  }, [hydrated, isAuthenticated, router]);

  if (!hydrated || !isAuthenticated) {
    return <LoginScreen />;
  }

  return (
    <div className="rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-8 text-center shadow-soft space-y-3">
      <p className="text-base font-extrabold text-[#590505]">
        You are already signed in.
      </p>
      <Link
        href="/"
        className="inline-flex items-center justify-center rounded-xl bg-[#590505] px-5 py-2.5 text-xs font-extrabold text-[#FBE5C8]"
      >
        Open Dashboard
      </Link>
    </div>
  );
}
