"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { jsPDF } from "jspdf";
import {
  ArrowRight,
  Copy,
  Download,
  FileDown,
  Gift,
  MessageCircle,
  QrCode,
  Share2,
  Store,
} from "lucide-react";
import { useToast } from "./ToastProvider";

export function PromoteClient({
  isAuthenticated,
  userReferralCode,
}: {
  isAuthenticated: boolean;
  userReferralCode?: string;
}) {
  const { showToast } = useToast();
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [sellerRegisterUrl, setSellerRegisterUrl] = useState("https://ramart.co.in/seller/register");
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://ramart.co.in";
    const targetUrl = userReferralCode
      ? `${origin}/seller/register?ref=${encodeURIComponent(userReferralCode)}`
      : `${origin}/seller/register`;
    setSellerRegisterUrl(targetUrl);

    QRCode.toDataURL(targetUrl, {
      width: 480,
      margin: 2,
      color: { dark: "#0a2458", light: "#ffffff" },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => {});
  }, [userReferralCode]);

  function handleDownloadPdf() {
    if (!qrDataUrl) return;
    setDownloadingPdf(true);
    try {
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

      // Navy Header Band
      doc.setFillColor(10, 36, 88);
      doc.rect(0, 0, 210, 42, "F");

      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(26);
      doc.text("RAMART", 105, 20, { align: "center" });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      doc.setTextColor(253, 186, 116);
      doc.text("Online Real-Time B2B, B2C, C2C & D2C Industrial Marketplace", 105, 30, { align: "center" });

      // Title
      doc.setTextColor(10, 36, 88);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(20);
      doc.text("Scan QR Code to Register as a Seller", 105, 62, { align: "center" });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      doc.setTextColor(71, 85, 105);
      doc.text(
        "List your industrial products, machinery, or services and connect directly with verified buyers.",
        105,
        72,
        { align: "center" }
      );

      // QR Frame
      doc.setDrawColor(249, 115, 22);
      doc.setLineWidth(1.2);
      doc.roundedRect(50, 84, 110, 110, 6, 6, "S");

      doc.addImage(qrDataUrl, "PNG", 57, 91, 96, 96);

      if (userReferralCode) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.setTextColor(249, 115, 22);
        doc.text(`Referral Code: ${userReferralCode}`, 105, 208, { align: "center" });
      }

      // Direct URL
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(22, 82, 184);
      doc.text(sellerRegisterUrl, 105, 222, { align: "center" });

      // Footer
      doc.setDrawColor(226, 232, 240);
      doc.line(20, 258, 190, 258);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text("Operated by Sirrinidhi Enterprises • https://ramart.co.in", 105, 268, { align: "center" });

      doc.save("RAMART-Seller-Registration-QR.pdf");
      showToast("PDF downloaded! Share it with sellers to scan & register.", "success");
    } finally {
      setDownloadingPdf(false);
    }
  }

  function handleDownloadPng() {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = "RAMART-Seller-Registration-QR.png";
    a.click();
    showToast("QR image downloaded!", "success");
  }

  function handleCopyLink() {
    navigator.clipboard?.writeText(sellerRegisterUrl);
    showToast("Seller registration link copied!", "success");
  }

  const shareWhatsAppHref = `https://wa.me/?text=${encodeURIComponent(
    `Register your business as a verified Seller on RAMART and connect with industrial buyers across India! Scan or open this link to register: ${sellerRegisterUrl}`
  )}`;

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      {/* Main QR Flyer Card */}
      <div className="rounded-3xl bg-white border border-slate-200 shadow-xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left: QR Code Preview */}
        <div className="md:col-span-5 bg-gradient-to-br from-[#0a2458] to-[#123983] p-8 text-white flex flex-col items-center justify-center text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f97316] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider mb-4">
            <Store className="h-3.5 w-3.5" />
            Seller Onboarding QR
          </span>

          <div className="rounded-2xl bg-white p-4 shadow-2xl border-4 border-orange-400/80">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="Seller Registration QR Code" className="w-52 h-52 object-contain" />
            ) : (
              <div className="w-52 h-52 flex items-center justify-center">
                <QrCode className="w-24 h-24 text-slate-300" />
              </div>
            )}
          </div>

          <p className="mt-4 text-xs font-semibold text-blue-100">
            Scan this QR code to open the Seller Registration Page directly
          </p>
          {userReferralCode && (
            <span className="mt-2 inline-block rounded-full bg-white/15 border border-white/20 px-3 py-1 text-xs font-mono font-bold text-orange-300">
              Your Referral Code: {userReferralCode}
            </span>
          )}
        </div>

        {/* Right: Download PDF & Share Actions */}
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <h2 className="text-2xl font-black text-[#0a2458]">
              Download &amp; Share Seller Registration QR
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Anyone visiting RAMART can download this Seller Registration QR Code as a ready-to-share{" "}
              <strong>PDF</strong> or <strong>Image</strong>. Share it with manufacturers, suppliers, or service providers — when they scan it, they are taken straight to the Seller Registration page!
            </p>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-2">
              <span className="text-xs font-mono text-slate-700 truncate">{sellerRegisterUrl}</span>
              <button
                type="button"
                onClick={handleCopyLink}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 hover:border-[#0a2458] px-3 py-1.5 text-xs font-bold text-[#0a2458] cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              disabled={!qrDataUrl || downloadingPdf}
              onClick={handleDownloadPdf}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-60 text-white py-3.5 px-6 text-sm font-extrabold shadow-lg transition-all cursor-pointer"
            >
              <FileDown className="h-5 w-5" />
              <span>{downloadingPdf ? "Generating PDF..." : "Download QR Code as PDF"}</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={!qrDataUrl}
                onClick={handleDownloadPng}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0a2458] py-2.5 px-4 text-xs font-extrabold transition-colors cursor-pointer"
              >
                <Download className="h-4 w-4 text-[#1652b8]" />
                <span>Download QR (PNG)</span>
              </button>
              <a
                href={shareWhatsAppHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 px-4 text-xs font-extrabold transition-colors"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Share on WhatsApp</span>
              </a>
            </div>
          </div>

          {/* Optional Wallet Earnings Callout */}
          <div className="rounded-2xl bg-orange-50/70 border border-orange-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Gift className="h-5 w-5 text-[#f97316] shrink-0 mt-0.5" />
              <div className="text-xs text-slate-700">
                <strong className="text-[#0a2458]">Want to earn wallet rewards?</strong>
                <p className="mt-0.5">
                  {isAuthenticated
                    ? "Track your referral earnings, wallet balance & withdrawals in your User Dashboard."
                    : "Login to your User Account to get your personal Referral Code & earn rewards when sellers subscribe!"}
                </p>
              </div>
            </div>
            <Link
              href={isAuthenticated ? "/dashboard?tab=refer" : "/login?next=/dashboard?tab=refer"}
              className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#0a2458] hover:bg-[#06183d] text-white px-4 py-2 text-xs font-bold"
            >
              <span>{isAuthenticated ? "My Wallet" : "Login & Earn"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
