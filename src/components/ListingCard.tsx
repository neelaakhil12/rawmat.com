"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, Lock, MapPin, MessageCircle, Plus, Sparkles, UserCheck, X } from "lucide-react";
import type { ListingRecord } from "@/lib/types";

export function ListingCard({ listing }: { listing: ListingRecord }) {
  const router = useRouter();
  const [showAuthGateModal, setShowAuthGateModal] = useState<boolean>(false);
  const [showSubGateModal, setShowSubGateModal] = useState<boolean>(false);
  const [loadingAction, setLoadingAction] = useState<boolean>(false);

  const cleanWa = (listing.vendor_whatsapp || listing.vendor_mobile || "917382177653").replace(/\D/g, "");
  const waHref = `https://wa.me/${cleanWa.length === 10 ? `91${cleanWa}` : cleanWa}?text=${encodeURIComponent(
    `Hello, I am interested in "${listing.title}" listed on RAMART.`
  )}`;

  const handleGateCheck = async (e: React.MouseEvent, type: "details" | "enquiry" | "whatsapp") => {
    e.preventDefault();
    setLoadingAction(true);
    try {
      const res = await fetch("/api/auth/session");
      const session = await res.json();

      // 1. Check if logged in
      if (!session?.authenticated || !session?.user) {
        setShowAuthGateModal(true);
        setLoadingAction(false);
        return;
      }

      // 2. Check if subscribed or admin or owner
      const isOwner = Boolean(session?.vendor && listing.vendor_id === session.vendor.id);
      const isSubscribed = Boolean(session?.activeSubscription || session?.user?.role === "admin" || isOwner);

      if (!isSubscribed) {
        setShowSubGateModal(true);
        setLoadingAction(false);
        return;
      }

      // 3. User is authorized!
      if (type === "whatsapp") {
        window.open(waHref, "_blank", "noopener,noreferrer");
      } else if (type === "enquiry") {
        router.push(`/listings/${listing.slug}#enquiry`);
      } else {
        router.push(`/listings/${listing.slug}`);
      }
    } catch {
      // Fallback
      router.push(`/listings/${listing.slug}`);
    } finally {
      setLoadingAction(false);
    }
  };

  return (
    <>
      <article className="group rounded-2xl border border-slate-200/90 bg-white shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 overflow-hidden flex flex-col">
        <button
          type="button"
          onClick={(e) => handleGateCheck(e, "details")}
          className="relative h-36 sm:h-48 bg-slate-100 overflow-hidden block w-full text-left cursor-pointer"
        >
          <img
            src={listing.image_url || "/images/cat-products.png"}
            alt={listing.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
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
        </button>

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

            <button
              type="button"
              onClick={(e) => handleGateCheck(e, "details")}
              className="text-left w-full cursor-pointer focus:outline-none"
            >
              <h3 className="text-xs sm:text-sm font-extrabold text-[#0a2458] group-hover:text-[#1652b8] transition-colors line-clamp-2 leading-snug min-h-[2.1rem] sm:min-h-[2.5rem]">
                {listing.title}
              </h3>
            </button>

            <p className="hidden sm:flex items-center gap-1 text-[11px] font-semibold text-[#1652b8] mt-1 truncate">
              <BadgeCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              {listing.vendor_name || "Verified RAMART Vendor"}
            </p>

            <button
              type="button"
              onClick={(e) => handleGateCheck(e, "details")}
              disabled={loadingAction}
              className="inline-flex items-center gap-1 mt-1.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[#1652b8] hover:text-[#f97316] transition-colors cursor-pointer"
            >
              <span>VIEW DETAILS</span>
              <Lock className="h-2.5 w-2.5 text-[#f97316]" />
            </button>
          </div>

          <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-sm font-extrabold text-[#0a2458] truncate">
              {listing.price_display}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={(e) => handleGateCheck(e, "whatsapp")}
                title="WhatsApp Vendor"
                aria-label="WhatsApp Vendor"
                className="inline-flex items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 p-1.5 transition-colors cursor-pointer"
              >
                <MessageCircle className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => handleGateCheck(e, "enquiry")}
                className="inline-flex items-center gap-0.5 rounded-lg bg-[#0a2458] hover:bg-[#f97316] text-white px-2 sm:px-3 py-1.5 text-[10.5px] sm:text-xs font-extrabold transition-colors cursor-pointer"
              >
                <span>Enquire</span>
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      </article>

      {/* 1. AUTH GATE MODAL (WHEN NOT LOGGED IN) */}
      {showAuthGateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-fadeIn">
          <div className="rounded-3xl bg-white max-w-md w-full p-6 sm:p-8 shadow-2xl relative text-center">
            <button
              type="button"
              onClick={() => setShowAuthGateModal(false)}
              className="absolute top-4 right-4 rounded-full p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="mx-auto h-14 w-14 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center mb-4 shadow-xs">
              <UserCheck className="h-7 w-7 text-[#1652b8]" />
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 text-blue-800 px-3 py-1 text-xs font-black uppercase tracking-wider mb-2">
              Sign In Required
            </span>
            <h3 className="text-xl font-black text-[#0a2458] mb-2">
              Sign In to View Product Details
            </h3>
            <p className="text-xs text-slate-600 mb-6 leading-relaxed">
              Please sign in or register on RAMART to view full product technical details, verified seller commercial rates, and contact suppliers directly.
            </p>
            <div className="flex flex-col gap-2.5">
              <Link
                href={`/login?next=/listings/${listing.slug}`}
                className="w-full rounded-full bg-[#0a2458] hover:bg-[#1652b8] text-white py-3 text-xs font-extrabold shadow-sm transition-all flex items-center justify-center gap-1.5"
              >
                <span>Sign In / Create Account</span>
              </Link>
              <button
                type="button"
                onClick={() => setShowAuthGateModal(false)}
                className="w-full rounded-full border border-slate-200 text-slate-700 hover:bg-slate-50 py-2.5 text-xs font-bold transition-all cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. SUBSCRIPTION REQUIRED GATE MODAL (WHEN LOGGED IN WITHOUT PLAN) */}
      {showSubGateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-fadeIn">
          <div className="rounded-3xl bg-white max-w-md w-full p-6 sm:p-8 shadow-2xl relative text-center">
            <button
              type="button"
              onClick={() => setShowSubGateModal(false)}
              className="absolute top-4 right-4 rounded-full p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="mx-auto h-14 w-14 rounded-2xl bg-orange-50 border border-orange-200 flex items-center justify-center mb-4 shadow-xs">
              <Lock className="h-7 w-7 text-[#f97316]" />
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 text-orange-800 px-3 py-1 text-xs font-black uppercase tracking-wider mb-2">
              Subscription Required
            </span>
            <h3 className="text-xl font-black text-[#0a2458] mb-2">
              Subscribe to View Product &amp; Seller Details
            </h3>
            <p className="text-xs text-slate-600 mb-6 leading-relaxed">
              To unlock full technical specifications, verified seller details, direct WhatsApp chat, and place business enquiries, an active subscription plan is required.
            </p>
            <div className="flex flex-col gap-2.5">
              <Link
                href="/subscriptions?required=1"
                className="w-full rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white py-3 text-xs font-extrabold shadow-sm transition-all flex items-center justify-center gap-1.5"
              >
                <Sparkles className="h-4 w-4" />
                <span>View Subscription Plans &amp; Activate</span>
              </Link>
              <button
                type="button"
                onClick={() => setShowSubGateModal(false)}
                className="w-full rounded-full border border-slate-200 text-slate-700 hover:bg-slate-50 py-2.5 text-xs font-bold transition-all cursor-pointer"
              >
                Maybe Later
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
