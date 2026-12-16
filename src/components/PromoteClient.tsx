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
  Store,
} from "lucide-react";
import { useToast } from "./ToastProvider";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function PromoteClient({
  isAuthenticated,
  userReferralCode,
}: {
  isAuthenticated: boolean;
  userReferralCode?: string;
}) {
  const { showToast } = useToast();
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [sellerRegisterUrl, setSellerRegisterUrl] = useState("https://ramart.co.in/login?tab=register");
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  useEffect(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://ramart.co.in";
    const targetUrl = userReferralCode
      ? `${origin}/login?tab=register&ref=${encodeURIComponent(userReferralCode)}`
      : `${origin}/login?tab=register`;
    setSellerRegisterUrl(targetUrl);

    QRCode.toDataURL(targetUrl, {
      width: 520,
      margin: 2,
      color: { dark: "#0a2458", light: "#ffffff" },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => {});
  }, [userReferralCode]);

  async function handleDownloadPdf() {
    if (!qrDataUrl) return;
    setDownloadingPdf(true);
    try {
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

      // Outer Website Theme Double Border (Navy + Orange)
      doc.setFillColor(248, 250, 252);
      doc.rect(0, 0, 210, 297, "F");

      doc.setDrawColor(10, 36, 88); // #0a2458 Deep Navy
      doc.setLineWidth(2.4);
      doc.roundedRect(8, 8, 194, 281, 6, 6, "S");

      doc.setDrawColor(249, 115, 22); // #f97316 Vibrant Orange
      doc.setLineWidth(0.9);
      doc.roundedRect(11.5, 11.5, 187, 274, 4, 4, "S");

      // Top Navy Header Band
      doc.setFillColor(10, 36, 88);
      doc.roundedRect(14, 14, 182, 48, 3, 3, "F");

      // White Logo Card inside Header
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(60, 19, 90, 26, 4, 4, "F");

      try {
        const logoImg = await loadImage("/images/ramart-logo.png");
        const canvas = document.createElement("canvas");
        canvas.width = logoImg.naturalWidth || 400;
        canvas.height = logoImg.naturalHeight || 120;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(logoImg, 0, 0);
          const logoDataUrl = canvas.toDataURL("image/png");
          const aspect = (logoImg.naturalWidth || 400) / (logoImg.naturalHeight || 120);
          const drawH = 20;
          const drawW = Math.min(80, drawH * aspect);
          doc.addImage(logoDataUrl, "PNG", 105 - drawW / 2, 22, drawW, drawH);
        }
      } catch {
        doc.setTextColor(10, 36, 88);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(22);
        doc.text("RAMART", 105, 35, { align: "center" });
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(253, 186, 116);
      doc.text("ONLINE REAL-TIME B2B, B2C, C2C & D2C INDUSTRIAL PORTAL", 105, 55, { align: "center" });

      // Orange Pill Badge
      doc.setFillColor(249, 115, 22);
      doc.roundedRect(62, 70, 86, 9, 4.5, 4.5, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.text("OFFICIAL SELLER REGISTRATION", 105, 76, { align: "center" });

      // Headline & Subtitle
      doc.setTextColor(10, 36, 88);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(21);
      doc.text("Scan QR Code to Register as a Seller", 105, 92, { align: "center" });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(11);
      doc.setTextColor(71, 85, 105);
      doc.text(
        "List your products, machinery, or services and connect directly with verified buyers across India.",
        105,
        101,
        { align: "center" }
      );

      // Branded Double-Bordered QR Card
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(10, 36, 88);
      doc.setLineWidth(1.6);
      doc.roundedRect(46, 112, 118, 118, 8, 8, "FD");

      doc.setDrawColor(249, 115, 22);
      doc.setLineWidth(1.0);
      doc.roundedRect(50, 116, 110, 110, 6, 6, "S");

      doc.addImage(qrDataUrl, "PNG", 55, 121, 100, 100);

      if (userReferralCode) {
        doc.setFillColor(255, 247, 237);
        doc.setDrawColor(249, 115, 22);
        doc.setLineWidth(0.6);
        doc.roundedRect(63, 237, 84, 11, 5.5, 5.5, "FD");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.setTextColor(234, 88, 12);
        doc.text(`Referral Code: ${userReferralCode}`, 105, 244.2, { align: "center" });
      }

      // Direct Link
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(22, 82, 184);
      doc.text(sellerRegisterUrl, 105, 257, { align: "center" });

      // Bottom Navy Footer Strip
      doc.setFillColor(10, 36, 88);
      doc.roundedRect(14, 267, 182, 16, 3, 3, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(255, 255, 255);
      doc.text("Operated by Sirrinidhi Enterprises  •  https://ramart.co.in", 105, 277, { align: "center" });

      doc.save("RAMART-Seller-Registration-QR.pdf");
      showToast("Branded PDF downloaded! Share it with sellers to scan & register.", "success");
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function handleDownloadPng() {
    if (!qrDataUrl) return;
    setDownloadingPng(true);
    try {
      const canvas = document.createElement("canvas");
      const W = 800;
      const H = 1040;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Background
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, 0, W, H);

      // Outer Navy Border
      ctx.strokeStyle = "#0a2458";
      ctx.lineWidth = 14;
      ctx.strokeRect(18, 18, W - 36, H - 36);

      // Inner Orange Border
      ctx.strokeStyle = "#f97316";
      ctx.lineWidth = 5;
      ctx.strokeRect(32, 32, W - 64, H - 64);

      // Top Navy Header
      ctx.fillStyle = "#0a2458";
      ctx.fillRect(42, 42, W - 84, 175);

      // White Logo Box
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(W / 2 - 170, 60, 340, 96, 16);
      ctx.fill();

      try {
        const logoImg = await loadImage("/images/ramart-logo.png");
        const aspect = (logoImg.naturalWidth || 400) / (logoImg.naturalHeight || 120);
        const drawH = 74;
        const drawW = Math.min(300, drawH * aspect);
        ctx.drawImage(logoImg, W / 2 - drawW / 2, 71, drawW, drawH);
      } catch {
        ctx.fillStyle = "#0a2458";
        ctx.font = "bold 44px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("RAMART", W / 2, 122);
      }

      ctx.fillStyle = "#fdba74";
      ctx.font = "bold 16px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("ONLINE REAL-TIME B2B, B2C, C2C & D2C PORTAL", W / 2, 194);

      // Title
      ctx.fillStyle = "#0a2458";
      ctx.font = "bold 34px sans-serif";
      ctx.fillText("Scan QR to Register as a Seller", W / 2, 275);

      // QR Outer Navy + Orange Box
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#0a2458";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.roundRect(W / 2 - 230, 315, 460, 460, 24);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = "#f97316";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(W / 2 - 216, 329, 432, 432, 18);
      ctx.stroke();

      const qrImg = await loadImage(qrDataUrl);
      ctx.drawImage(qrImg, W / 2 - 195, 350, 390, 390);

      if (userReferralCode) {
        ctx.fillStyle = "#ea580c";
        ctx.font = "bold 24px monospace";
        ctx.fillText(`Referral Code: ${userReferralCode}`, W / 2, 825);
      }

      ctx.fillStyle = "#1652b8";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText(sellerRegisterUrl, W / 2, 875);

      // Bottom Navy Bar
      ctx.fillStyle = "#0a2458";
      ctx.fillRect(42, 920, W - 84, 78);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText("Operated by Sirrinidhi Enterprises • https://ramart.co.in", W / 2, 966);

      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = "RAMART-Seller-Registration-QR.png";
      a.click();
      showToast("Branded QR image downloaded!", "success");
    } finally {
      setDownloadingPng(false);
    }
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
      <div className="rounded-3xl bg-white border-2 border-[#0a2458]/20 shadow-xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left: Branded QR Code Preview */}
        <div className="md:col-span-5 bg-gradient-to-br from-[#0a2458] to-[#123983] p-7 text-white flex flex-col items-center justify-center text-center border-b-4 md:border-b-0 md:border-r-4 border-[#f97316]">
          {/* Official RAMART Logo Card */}
          <div className="rounded-2xl bg-white px-5 py-2.5 shadow-lg border-2 border-[#f97316] mb-4">
            <img
              src="/images/ramart-logo.png"
              alt="RAMART Logo"
              className="h-10 w-auto object-contain mx-auto"
            />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f97316] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider mb-3">
            <Store className="h-3.5 w-3.5" />
            Seller Onboarding QR
          </span>

          <div className="rounded-2xl bg-white p-3.5 shadow-2xl border-4 border-[#f97316] ring-2 ring-white/40">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="Seller Registration QR Code" className="w-48 h-48 object-contain" />
            ) : (
              <div className="w-48 h-48 flex items-center justify-center">
                <QrCode className="w-24 h-24 text-slate-300" />
              </div>
            )}
          </div>

          <p className="mt-4 text-xs font-semibold text-blue-100">
            Scan this QR code to open the User Sign Up Page directly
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
              Download &amp; Share Referral Sign Up QR
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Anyone visiting RAMART can download this branded Referral QR Code (with the{" "}
              <strong>RAMART Logo</strong> and official website border) as a{" "}
              <strong>PDF</strong> or <strong>PNG Image</strong>. Share it with buyers, manufacturers, or suppliers — when they scan it, they go straight to User Sign Up with your referral code auto-filled!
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
              <span>{downloadingPdf ? "Generating Branded PDF..." : "Download Branded QR as PDF"}</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={!qrDataUrl || downloadingPng}
                onClick={handleDownloadPng}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0a2458] py-2.5 px-4 text-xs font-extrabold transition-colors cursor-pointer"
              >
                <Download className="h-4 w-4 text-[#1652b8]" />
                <span>{downloadingPng ? "Generating..." : "Download QR (PNG)"}</span>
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
                    : "Login to your User Account to get your personal Referral Code & earn rewards when referred users subscribe!"}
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
