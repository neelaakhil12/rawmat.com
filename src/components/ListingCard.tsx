"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, Lock, MapPin, MessageCircle, Package, Plus, Sparkles, X } from "lucide-react";
import type { ListingRecord } from "@/lib/types";

interface ListingCardProps {
  listing: ListingRecord;
}

interface CachedSession {
  authenticated: boolean;
  hasPaidSubscription: boolean;
  ts: number;
}

let sessionCache: CachedSession | null = null;

async function getClientSession(): Promise<CachedSession> {
  if (sessionCache && Date.now() - sessionCache.ts < 5000) {
    return sessionCache;
  }
  try {
    const res = await fetch("/api/auth/session", { cache: "no-store" });
    const data = await res.json();
    sessionCache = {
      authenticated: Boolean(data.authenticated),
      hasPaidSubscription: Boolean(data.hasPaidSubscription),
      ts: Date.now(),
    };
    return sessionCache;
  } catch {
    return { authenticated: false, hasPaidSubscription: false, ts: Date.now() };
  }
}

export function ListingCard({ listing }: ListingCardProps) {
  const router = useRouter();
  const [gateModal, setGateModal] = useState<"auth" | "sub" | null>(null);
  const [checking, setChecking] = useState(false);

  const cleanMobile = (listing.vendor_whatsapp || listing.vendor_mobile || "7382177653").replace(/\D/g, "");
  const waNumber = cleanMobile.length === 10 ? `91${cleanMobile}` : cleanMobile;
  const waText = encodeURIComponent(
    `Hello ${listing.vendor_name || "Seller"}, I am interested in your "${listing.title}" on RAMART. Please share price, MOQ, and availability.`
  );
  const waHref = `https://wa.me/${waNumber}?text=${waText}`;

  async function handleGatedAction(e: React.MouseEvent, targetUrl: string, external = false) {
    e.preventDefault();
    if (checking) return;
    setChecking(true);
    try {
      const s = await getClientSession();
      if (!s.authenticated) {
        setGateModal("auth");
        return;
      }
      if (!s.hasPaidSubscription) {
        setGateModal("sub");
        return;
      }
      if (external) {
        window.open(targetUrl, "_blank", "noopener,noreferrer");
      } else {
        router.push(targetUrl);
      }
    } finally {
      setChecking(false);
    }
  }

  return (
    <>
      <article className="group rounded-2xl border border-slate-200/90 bg-white shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 overflow-hidden flex flex-col">
        <Link
          href={`/listings/${listing.slug}`}
          onClick={(e) => handleGatedAction(e, `/listings/${listing.slug}`)}
          className="relative h-36 sm:h-48 bg-slate-100 overflow-hidden block w-full text-left cursor-pointer"
        >
          {listing.image_url ? (
            <img
              src={listing.image_url}
              alt={listing.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="h-full w-full flex flex-col items-center justify-center text-slate-400 bg-slate-100">
              <Package className="h-8 w-8 mb-1 text-slate-300" />
              <span className="text-[11px] font-semibold">No Image</span>
            </div>
          )}
          <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1">
            {listing.featured === 1 && (
              <span className="rounded-md bg-[#f97316] px-2 py-0.5 text-[10px] font-extrabold text-white shadow-xs">
                Featured
              </span>
            )}
          </div>
          <span className="hidden sm:inline-block absolute bottom-2.5 right-2.5 rounded-lg bg-white/95 backdrop-blur px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 shadow-xs">
            {listing.availability}
          </span>
        </Link>

        <div className="p-2.5 sm:p-4 flex-1 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-1.5 mb-1">
              <span className="rounded-md bg-blue-50 text-[#0a2458] px-1.5 py-0.5 text-[9.5px] sm:text-[10.5px] font-extrabold uppercase tracking-wide truncate max-w-[65%]">
                {listing.category_slug.replace(/-/g, " ")}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[9.5px] sm:text-[11px] font-medium text-slate-500 truncate">
                <MapPin className="h-2.5 w-2.5 sm:h-3 sm:w-3 text-[#f97316] shrink-0" />
                {listing.location.split(",")[0]}
              </span>
            </div>

            <Link
              href={`/listings/${listing.slug}`}
              onClick={(e) => handleGatedAction(e, `/listings/${listing.slug}`)}
              className="text-left w-full block focus:outline-none"
            >
              <h3 className="text-xs sm:text-sm font-extrabold text-[#0a2458] group-hover:text-[#1652b8] transition-colors line-clamp-2 leading-snug min-h-[2.1rem] sm:min-h-[2.5rem]">
                {listing.title}
              </h3>
            </Link>

            <p className="hidden sm:flex items-center gap-1 text-[11px] font-semibold text-[#1652b8] mt-1 truncate">
              <BadgeCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              {listing.vendor_name || "Verified RAMART Vendor"}
            </p>

            <Link
              href={`/listings/${listing.slug}`}
              onClick={(e) => handleGatedAction(e, `/listings/${listing.slug}`)}
              className="inline-flex items-center gap-1 mt-1.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[#1652b8] hover:text-[#f97316] transition-colors"
            >
              <Lock className="h-3 w-3 text-[#f97316]" />
              <span>VIEW DETAILS</span>
            </Link>
          </div>

          <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-sm font-extrabold text-[#0a2458] truncate">
              {listing.price_display}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <a
                href={waHref}
                onClick={(e) => handleGatedAction(e, waHref, true)}
                title="WhatsApp Vendor (Subscription Required)"
                aria-label="WhatsApp Vendor"
                className="inline-flex items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 p-1.5 transition-colors cursor-pointer"
              >
                <MessageCircle className="h-3.5 w-3.5" />
              </a>
              <Link
                href={`/listings/${listing.slug}#enquiry`}
                onClick={(e) => handleGatedAction(e, `/listings/${listing.slug}#enquiry`)}
                className="inline-flex items-center gap-0.5 rounded-lg bg-[#0a2458] hover:bg-[#f97316] text-white px-2 sm:px-3 py-1.5 text-[10.5px] sm:text-xs font-extrabold transition-colors cursor-pointer"
              >
                <span>Enquire</span>
                <Plus className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
      </article>

      {gateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setGateModal(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setGateModal(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mx-auto h-14 w-14 rounded-2xl bg-orange-100 flex items-center justify-center">
              <Lock className="h-7 w-7 text-[#f97316]" />
            </div>
            {gateModal === "auth" ? (
              <>
                <h3 className="text-xl font-black text-[#0a2458]">Login Required</h3>
                <p className="text-xs sm:text-sm text-slate-600">
                  Please sign in to view full product details, verified seller contacts, WhatsApp connect, and nearby sellers.
                </p>
                <Link
                  href={`/login?next=/listings/${listing.slug}`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0a2458] hover:bg-[#06183d] text-white py-3 text-sm font-extrabold shadow"
                >
                  <span>Login / Sign Up</span>
                </Link>
              </>
            ) : (
              <>
                <h3 className="text-xl font-black text-[#0a2458]">Buyer / Paid Subscription Required</h3>
                <p className="text-xs sm:text-sm text-slate-600">
                  Subscribe to our <strong>Buyer Monthly Plan</strong> (or any Paid Seller Plan) to view full product details, seller contact numbers, WhatsApp, and nearby sellers.
                </p>
                <Link
                  href={`/subscriptions?required=1&next=/listings/${listing.slug}`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white py-3 text-sm font-extrabold shadow"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>View Subscription Plans</span>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
