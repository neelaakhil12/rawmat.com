"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Gift } from "lucide-react";

export function FloatingReferButton() {
  const pathname = usePathname();
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (active) setAuthenticated(Boolean(d.authenticated));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  function handleClick() {
    if (authenticated) {
      router.push("/dashboard?tab=refer");
    } else {
      router.push("/promote");
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="Refer & Earn"
      title={authenticated ? "Go to My Referral & Wallet" : "Refer, Promote & Earn"}
      className="fixed right-3 sm:right-5 bottom-20 lg:bottom-6 z-40 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#f97316] to-[#ea580c] hover:from-[#ea580c] hover:to-[#c2410c] text-white px-4 py-2.5 sm:px-5 sm:py-3 text-xs sm:text-sm font-extrabold shadow-[0_8px_24px_rgba(249,115,22,0.45)] border-2 border-white/90 hover:scale-105 active:scale-95 transition-all cursor-pointer"
    >
      <Gift className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
      <span>Refer &amp; Earn</span>
    </button>
  );
}
