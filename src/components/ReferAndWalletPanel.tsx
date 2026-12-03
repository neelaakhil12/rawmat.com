"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Gift,
  MessageCircle,
  QrCode,
  Receipt,
  Sparkles,
  Upload,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useToast } from "./ToastProvider";

interface WalletTransaction {
  id: number;
  type: "credit" | "debit";
  amount: number;
  source: string;
  description: string;
  receipt_url: string;
  status: string;
  created_at: string;
}

interface WithdrawalRequest {
  id: number;
  amount: number;
  bank_account_name: string;
  bank_account_number: string;
  ifsc_code: string;
  bank_name: string;
  upi_id: string;
  qr_code_url: string;
  status: "pending" | "paid" | "rejected";
  admin_receipt_url: string;
  admin_note: string;
  processed_at: string;
  created_at: string;
}

interface ReferredSeller {
  id: number;
  name: string;
  business_name: string | null;
  city: string | null;
  active_paid_plan: string | null;
  created_at: string;
}

interface WalletData {
  referralCode: string;
  walletBalance: number;
  pendingWithdrawalAmount: number;
  minWithdrawAmount: number;
  referralRewardAmount?: number;
  referralRewardPercent?: number;
  transactions: WalletTransaction[];
  withdrawals: WithdrawalRequest[];
  referredSellers: ReferredSeller[];
}

export function ReferAndWalletPanel({ mode }: { mode: "user" | "seller" }) {
  const { showToast } = useToast();
  const [data, setData] = useState<WalletData | null>(null);
  const [loading, setLoading] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [txFilter, setTxFilter] = useState<"all" | "credit" | "debit">("all");

  // Withdraw modal state (for users)
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [wdAmount, setWdAmount] = useState("");
  const [wdAccountName, setWdAccountName] = useState("");
  const [wdAccountNumber, setWdAccountNumber] = useState("");
  const [wdIfsc, setWdIfsc] = useState("");
  const [wdBankName, setWdBankName] = useState("");
  const [wdUpi, setWdUpi] = useState("");
  const [wdQrUrl, setWdQrUrl] = useState("");
  const [uploadingQr, setUploadingQr] = useState(false);
  const [submittingWd, setSubmittingWd] = useState(false);

  async function loadWallet() {
    setLoading(true);
    try {
      const res = await fetch("/api/wallet", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as WalletData;
        setData(json);
        const origin = typeof window !== "undefined" ? window.location.origin : "https://ramart.co.in";
        const refUrl = `${origin}/seller/register?ref=${encodeURIComponent(json.referralCode)}`;
        const qr = await QRCode.toDataURL(refUrl, {
          width: 260,
          margin: 2,
          color: { dark: "#0a2458", light: "#ffffff" },
        });
        setQrDataUrl(qr);
      }
    } catch {
      // Ignored
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWallet();
  }, []);

  if (loading) {
    return (
      <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
        Loading your Referral &amp; Wallet details...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-3xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-600">
        Unable to load referral wallet. Please refresh the page.
      </div>
    );
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "https://ramart.co.in";
  const referralUrl = `${origin}/seller/register?ref=${encodeURIComponent(data.referralCode)}`;
  const availableToWithdraw = Math.max(0, data.walletBalance - data.pendingWithdrawalAmount);

  function copyText(text: string, label: string) {
    navigator.clipboard?.writeText(text);
    showToast(`${label} copied to clipboard!`, "success");
  }

  function downloadQr() {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `RAMART-Referral-${data?.referralCode || "QR"}.png`;
    a.click();
  }

  async function handleQrUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const out = await res.json();
      if (!res.ok) {
        showToast(out.error || "Failed to upload QR code.", "error");
        return;
      }
      setWdQrUrl(out.url);
      showToast("Payment QR code uploaded!", "success");
    } catch {
      showToast("Upload failed.", "error");
    } finally {
      setUploadingQr(false);
    }
  }

  async function handleSubmitWithdrawal(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingWd(true);
    try {
      const res = await fetch("/api/wallet/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(wdAmount),
          bankAccountName: wdAccountName,
          bankAccountNumber: wdAccountNumber,
          ifscCode: wdIfsc,
          bankName: wdBankName,
          upiId: wdUpi,
          qrCodeUrl: wdQrUrl,
        }),
      });
      const out = await res.json();
      if (!res.ok) {
        showToast(out.error || "Withdrawal request failed.", "error");
        return;
      }
      showToast(out.message || "Withdrawal request submitted!", "success");
      setWithdrawOpen(false);
      setWdAmount("");
      await loadWallet();
    } finally {
      setSubmittingWd(false);
    }
  }

  const filteredTransactions = data.transactions.filter((t) =>
    txFilter === "all" ? true : t.type === txFilter
  );

  const shareWhatsAppHref = `https://wa.me/?text=${encodeURIComponent(
    `Join RAMART as a verified Seller and grow your B2B industrial business! Register using my Referral Code: ${data.referralCode} or click here: ${referralUrl}`
  )}`;

  return (
    <div className="space-y-6">
      {/* Top Hero Banner + Wallet Balance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Referral Code & QR Card */}
        <div className="lg:col-span-7 rounded-3xl bg-gradient-to-br from-[#0a2458] to-[#123983] text-white p-6 sm:p-7 shadow-xl flex flex-col justify-between gap-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f97316] px-3 py-1 text-xs font-extrabold uppercase tracking-wide">
              <Gift className="h-3.5 w-3.5" />
              Refer, Promote &amp; Earn (₹{data.referralRewardAmount ?? 50} Reward)
            </span>
            <h2 className="mt-3 text-xl sm:text-2xl font-black">
              Refer a Seller &amp; Earn Wallet Rewards
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-blue-100 leading-relaxed">
              Share your unique Referral Code or QR Code with manufacturers and suppliers. When they register via your link/QR and activate a paid subscription,{" "}
              <strong className="text-orange-300">₹{data.referralRewardAmount ?? 50}</strong> is credited directly to your Wallet!
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center bg-white/10 border border-white/15 rounded-2xl p-4">
            <div className="sm:col-span-7 space-y-3">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-blue-200 font-bold">
                  Your Unique Referral Code
                </span>
                <div className="mt-1 flex items-center gap-2">
                  <div className="rounded-xl bg-white text-[#0a2458] px-4 py-2 font-mono text-lg font-black tracking-wider">
                    {data.referralCode}
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(data.referralCode, "Referral Code")}
                    className="rounded-xl bg-white/15 hover:bg-white/25 p-2.5 text-white transition-colors cursor-pointer"
                    title="Copy Code"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => copyText(referralUrl, "Referral Link")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white text-[#0a2458] hover:bg-blue-50 px-4 py-2 text-xs font-extrabold transition-colors cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Referral Link</span>
                </button>
                <a
                  href={shareWhatsAppHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white px-4 py-2 text-xs font-extrabold transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Share on WhatsApp</span>
                </a>
              </div>
            </div>

            <div className="sm:col-span-5 flex flex-col items-center justify-center bg-white rounded-2xl p-3 text-[#0a2458]">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="Referral QR Code" className="w-32 h-32 object-contain" />
              ) : (
                <QrCode className="w-24 h-24 text-slate-300" />
              )}
              <button
                type="button"
                onClick={downloadQr}
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-extrabold text-[#1652b8] hover:underline cursor-pointer"
              >
                <Download className="h-3 w-3" />
                <span>Download Seller QR</span>
              </button>
            </div>
          </div>
        </div>

        {/* Wallet Balance Card */}
        <div className="lg:col-span-5 rounded-3xl bg-white border border-slate-200 p-6 sm:p-7 shadow-sm flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-700 px-3 py-1 text-xs font-extrabold">
                <Wallet className="h-3.5 w-3.5" />
                {mode === "seller" ? "Seller Referral Wallet" : "My Referral Wallet"}
              </span>
              <span className="text-xs font-bold text-slate-400">
                {data.referredSellers.length} Referred
              </span>
            </div>

            <div className="mt-4">
              <p className="text-xs font-bold text-slate-400 uppercase">Available Wallet Balance</p>
              <div className="text-4xl font-black text-[#0a2458] mt-1">
                ₹{data.walletBalance.toLocaleString("en-IN")}
              </div>
              {data.pendingWithdrawalAmount > 0 && (
                <p className="text-xs font-semibold text-amber-700 mt-1">
                  ₹{data.pendingWithdrawalAmount.toLocaleString("en-IN")} pending withdrawal verification
                </p>
              )}
            </div>
          </div>

          {mode === "user" ? (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  if (availableToWithdraw < data.minWithdrawAmount) {
                    showToast(
                      `Minimum withdrawal amount is ₹${data.minWithdrawAmount.toLocaleString("en-IN")}.`,
                      "info"
                    );
                    return;
                  }
                  setWdAmount(String(availableToWithdraw));
                  setWithdrawOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white py-3 px-5 text-sm font-extrabold shadow transition-all cursor-pointer"
              >
                <Banknote className="h-4 w-4" />
                <span>Withdraw to Bank / UPI QR</span>
              </button>
              <p className="text-[11px] text-slate-500 text-center">
                Minimum withdrawal: <strong>₹{data.minWithdrawAmount.toLocaleString("en-IN")}</strong> • Admin verifies &amp; uploads payment receipt
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <Link
                href="/subscriptions"
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white py-3 px-5 text-sm font-extrabold shadow transition-all"
              >
                <Sparkles className="h-4 w-4" />
                <span>Use Wallet on Subscription</span>
              </Link>
              <p className="text-[11px] text-slate-500 text-center">
                Your wallet balance can be applied directly at checkout when purchasing or upgrading your seller subscription!
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Credited & Debited Transactions */}
      <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="text-lg font-extrabold text-[#0a2458]">Wallet Transactions (Credited &amp; Debited)</h3>
            <p className="text-xs text-slate-500">Complete history of referral earnings, subscription usage, and payouts</p>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-full">
            {(["all", "credit", "debit"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setTxFilter(f)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold capitalize transition-colors cursor-pointer ${
                  txFilter === f ? "bg-[#0a2458] text-white" : "text-slate-600 hover:text-[#0a2458]"
                }`}
              >
                {f === "all" ? "All" : f === "credit" ? "Credited" : "Debited"}
              </button>
            ))}
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="py-10 text-center rounded-2xl border border-dashed border-slate-200 text-sm text-slate-500">
            No {txFilter === "all" ? "" : txFilter === "credit" ? "credited" : "debited"} transactions yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredTransactions.map((tx) => (
              <div key={tx.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                      tx.type === "credit"
                        ? "bg-emerald-50 text-emerald-600"
                        : "bg-rose-50 text-rose-600"
                    }`}
                  >
                    {tx.type === "credit" ? (
                      <ArrowDownLeft className="h-4 w-4" />
                    ) : (
                      <ArrowUpRight className="h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#0a2458]">{tx.description}</p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(tx.created_at).toLocaleString("en-IN")} •{" "}
                      <span className="uppercase font-semibold">{tx.type === "credit" ? "Credited" : "Debited"}</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 self-end sm:self-auto">
                  {tx.receipt_url && (
                    <a
                      href={tx.receipt_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-blue-50 text-[#1652b8] hover:bg-blue-100 px-3 py-1 text-xs font-bold"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      <span>Payment Receipt</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <span
                    className={`text-base font-black ${
                      tx.type === "credit" ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {tx.type === "credit" ? "+" : "-"}₹{tx.amount.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Withdrawal Requests History (User Mode) */}
      {mode === "user" && data.withdrawals.length > 0 && (
        <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm">
          <h3 className="text-lg font-extrabold text-[#0a2458] mb-4">Withdrawal Requests &amp; Payment Receipts</h3>
          <div className="space-y-3">
            {data.withdrawals.map((w) => (
              <div
                key={w.id}
                className="rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-black text-[#0a2458]">₹{w.amount.toLocaleString("en-IN")}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                        w.status === "paid"
                          ? "bg-emerald-100 text-emerald-800"
                          : w.status === "rejected"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {w.status === "paid" ? "Paid & Debited" : w.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {w.bank_account_number
                      ? `Bank: ${w.bank_name || "Account"} (••••${w.bank_account_number.slice(-4)}) • IFSC: ${w.ifsc_code}`
                      : w.upi_id
                      ? `UPI: ${w.upi_id}`
                      : "QR Code Payout"}
                  </p>
                  {w.admin_note && <p className="text-xs text-slate-600">Admin Note: {w.admin_note}</p>}
                </div>

                <div className="flex items-center gap-2">
                  {w.admin_receipt_url && (
                    <a
                      href={w.admin_receipt_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold shadow-xs"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      <span>View Payment Receipt</span>
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Referred Sellers List */}
      <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm">
        <h3 className="text-lg font-extrabold text-[#0a2458] flex items-center gap-2 mb-4">
          <Users className="h-5 w-5 text-[#f97316]" />
          <span>Sellers Referred by You ({data.referredSellers.length})</span>
        </h3>
        {data.referredSellers.length === 0 ? (
          <p className="text-sm text-slate-500">
            No sellers have registered with your code yet. Share your Referral Code or QR Code above to start earning!
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.referredSellers.map((s) => (
              <div key={s.id} className="rounded-2xl border border-slate-200 p-4 bg-slate-50/50 space-y-1">
                <div className="font-bold text-sm text-[#0a2458]">
                  {s.business_name || s.name}
                </div>
                <p className="text-xs text-slate-500">{s.city || "India"}</p>
                <div className="pt-1">
                  {s.active_paid_plan ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[10px] font-bold">
                      <CheckCircle2 className="h-3 w-3" />
                      Subscribed: {s.active_paid_plan}
                    </span>
                  ) : (
                    <span className="inline-block rounded-full bg-slate-200 text-slate-700 px-2.5 py-0.5 text-[10px] font-bold">
                      Registered (Free / Pending Paid Plan)
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Withdraw Modal */}
      {withdrawOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="text-lg font-black text-[#0a2458]">Withdraw Wallet Balance</h3>
              <button
                type="button"
                onClick={() => setWithdrawOpen(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitWithdrawal} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Withdrawal Amount (₹) * (Min ₹{data.minWithdrawAmount}, Max ₹{availableToWithdraw})
                </label>
                <input
                  type="number"
                  required
                  min={data.minWithdrawAmount}
                  max={availableToWithdraw}
                  value={wdAmount}
                  onChange={(e) => setWdAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold text-[#0a2458] focus:border-[#f97316] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Account Holder Name</label>
                  <input
                    type="text"
                    value={wdAccountName}
                    onChange={(e) => setWdAccountName(e.target.value)}
                    placeholder="Account holder name"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 focus:outline-none focus:border-[#0a2458]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={wdBankName}
                    onChange={(e) => setWdBankName(e.target.value)}
                    placeholder="e.g. SBI, HDFC"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 focus:outline-none focus:border-[#0a2458]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank Account Number</label>
                  <input
                    type="text"
                    value={wdAccountNumber}
                    onChange={(e) => setWdAccountNumber(e.target.value)}
                    placeholder="Account number"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 focus:outline-none focus:border-[#0a2458]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">IFSC Code</label>
                  <input
                    type="text"
                    value={wdIfsc}
                    onChange={(e) => setWdIfsc(e.target.value.toUpperCase())}
                    placeholder="e.g. SBIN0001234"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 uppercase focus:outline-none focus:border-[#0a2458]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">UPI ID (Optional)</label>
                <input
                  type="text"
                  value={wdUpi}
                  onChange={(e) => setWdUpi(e.target.value)}
                  placeholder="yourname@upi"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 focus:outline-none focus:border-[#0a2458]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Upload Your Payment QR Code (PhonePe / GPay / Paytm)
                </label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 px-4 py-2.5 font-bold text-slate-700 cursor-pointer">
                    <Upload className="h-4 w-4 text-[#f97316]" />
                    <span>{uploadingQr ? "Uploading..." : "Upload QR Image"}</span>
                    <input type="file" accept="image/*" onChange={handleQrUpload} className="hidden" />
                  </label>
                  {wdQrUrl && (
                    <span className="text-emerald-700 font-bold flex items-center gap-1">
                      <CheckCircle2 className="h-4 w-4" /> QR Uploaded
                    </span>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingWd || uploadingQr}
                className="w-full rounded-full bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-60 text-white py-3 text-sm font-extrabold shadow-md cursor-pointer"
              >
                {submittingWd ? "Submitting Request..." : "Submit Withdrawal Request"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
