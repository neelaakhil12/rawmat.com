"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, CheckCircle2, MessageCircle, Send } from "lucide-react";
import { useToast } from "./ToastProvider";

export function ListingDetailClient({
  listingId,
  vendorId,
  listingTitle,
  whatsappHref,
  galleryUrls,
  isAuthenticated = false,
  isSubscribed = false,
}: {
  listingId: number;
  vendorId: number;
  listingTitle: string;
  whatsappHref: string;
  galleryUrls: string[];
  isAuthenticated?: boolean;
  isSubscribed?: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [activeImg, setActiveImg] = useState(galleryUrls[0] || "/images/cat-products.png");
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState(`Interested in ${listingTitle}. Please share technical specs and best quote.`);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleEnquiry(e: React.FormEvent) {
    e.preventDefault();
    if (!isAuthenticated) {
      showToast("Please log in to submit a trade enquiry.", "info");
      router.push(`/login?redirect=${encodeURIComponent(typeof window !== "undefined" ? window.location.pathname : "/")}`);
      return;
    }
    if (!isSubscribed) {
      showToast("Active subscription plan required to contact verified sellers.", "info");
      router.push("/subscriptions");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingId,
          vendorId,
          name,
          businessName,
          mobile,
          email,
          message,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Unable to submit enquiry.", "error");
        return;
      }
      setSent(true);
      showToast(data.message || "Enquiry sent successfully!", "success");
    } catch {
      showToast("Network error while sending enquiry.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch("/api/saved-listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Login to save listings.", "info");
        return;
      }
      showToast("Listing saved to your dashboard!", "success");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Compact Gallery Viewer */}
      <div className="rounded-2xl bg-white border border-slate-200 p-2.5 shadow-2xs">
        <div className="h-64 sm:h-72 w-full rounded-xl overflow-hidden bg-slate-50 flex items-center justify-center p-2">
          <img
            src={activeImg}
            alt={listingTitle}
            className="h-full w-full object-contain transition-transform duration-300 hover:scale-[1.02]"
          />
        </div>
        {galleryUrls.length > 1 && (
          <div className="mt-2 flex gap-2 overflow-x-auto pb-0.5">
            {galleryUrls.map((url, idx) => (
              <button
                key={`${url}-${idx}`}
                type="button"
                onClick={() => setActiveImg(url)}
                className={`h-12 w-16 shrink-0 rounded-lg overflow-hidden border-2 transition-all p-0.5 bg-slate-50 ${
                  activeImg === url ? "border-[#f97316]" : "border-slate-200 opacity-75 hover:opacity-100"
                }`}
              >
                <img src={url} alt="" className="h-full w-full object-contain" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Action Buttons Row */}
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => {
            if (!isAuthenticated) {
              showToast("Please log in to contact verified seller on WhatsApp.", "info");
              router.push(`/login?redirect=${encodeURIComponent(typeof window !== "undefined" ? window.location.pathname : "/")}`);
              return;
            }
            if (!isSubscribed) {
              showToast("Active subscription plan required to contact verified sellers.", "info");
              router.push("/subscriptions");
              return;
            }
            window.open(whatsappHref, "_blank");
          }}
          className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold shadow-xs transition-colors cursor-pointer"
        >
          <MessageCircle className="h-4 w-4" />
          <span>Contact on WhatsApp</span>
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#0a2458] px-4 py-2 text-xs font-bold shadow-2xs transition-colors cursor-pointer"
        >
          <Bookmark className="h-3.5 w-3.5 text-[#f97316]" />
          <span>{saving ? "Saving..." : "Save"}</span>
        </button>
      </div>

      {/* Compact Enquiry Form */}
      <div id="enquiry" className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
        <h3 className="text-sm font-extrabold text-[#0a2458]">Send Direct Business Enquiry</h3>
        <p className="text-[11px] text-slate-500 mt-0.5">
          Your enquiry goes directly to the verified vendor&apos;s dashboard.
        </p>

        {sent ? (
          <div className="mt-3 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-emerald-900 flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold">Enquiry Delivered!</p>
              <p className="mt-0.5 text-emerald-800">
                The vendor has received your enquiry. You can also connect faster via WhatsApp.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleEnquiry} className="mt-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full Name *"
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-[#1652b8] focus:outline-none"
              />
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Company Name"
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-[#1652b8] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="tel"
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="10-Digit Mobile *"
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-[#1652b8] focus:outline-none"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (Optional)"
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-[#1652b8] focus:outline-none"
              />
            </div>
            <textarea
              rows={2}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-[#1652b8] focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-60 text-white py-2 px-4 text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{submitting ? "Sending..." : "Submit Enquiry"}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

