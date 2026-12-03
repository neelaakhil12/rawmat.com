"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Clock, CreditCard, Download, Lock, Printer, ShieldCheck } from "lucide-react";
import type { SubscriptionPlanRecord, UserRecord } from "@/lib/types";
import { useToast } from "./ToastProvider";
import { downloadSubscriptionInvoicePdf } from "@/lib/invoicePdf";

interface OrderState {
  orderId: string;
  orderToken: string;
  amountInr: number;
  gstAmountInr: number;
  baseAmountInr: number;
  razorpayOrderId?: string | null;
  razorpayKeyId?: string | null;
  gateway?: string;
}

declare global {
  interface Window {
    Razorpay?: any;
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    if (window.Razorpay) return resolve(true);

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutClient({
  plan,
  user,
  maxWalletUsePerOrder = 500,
}: {
  plan: SubscriptionPlanRecord;
  user: UserRecord | null;
  maxWalletUsePerOrder?: number;
}) {
  const { showToast } = useToast();
  const [paymentMethod, setPaymentMethod] = useState("UPI / QR / Razorpay");
  const [order, setOrder] = useState<OrderState | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [useWallet, setUseWallet] = useState(false);
  const walletBalance = Number(user?.wallet_balance || 0);
  const walletCap = maxWalletUsePerOrder > 0 ? maxWalletUsePerOrder : plan.price_inr;
  const maxUsableFromWallet = Math.min(plan.price_inr, Math.floor(walletBalance), walletCap);
  const walletDeduction = useWallet && walletBalance > 0 ? maxUsableFromWallet : 0;
  const netPayable = Math.max(0, plan.price_inr - walletDeduction);
  const [paymentResult, setPaymentResult] = useState<{
    status: "paid" | "failed" | "pending" | "cancelled";
    message: string;
    invoiceNumber?: string;
    paymentId?: string;
    startsAt?: string;
    endsAt?: string;
  } | null>(null);

  const gstAmount = Math.round(plan.price_inr - plan.price_inr / 1.18);
  const baseAmount = plan.price_inr - gstAmount;
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);

  async function handleDownloadCheckoutInvoice() {
    if (!paymentResult || !user) return;
    setDownloadingInvoice(true);
    try {
      await downloadSubscriptionInvoicePdf(
        {
          order_id: order?.orderId || paymentResult.paymentId || "",
          razorpay_payment_id: paymentResult.paymentId || "",
          plan_name: plan.name,
          duration_months: plan.duration_months,
          bonus_months: plan.bonus_months,
          amount_inr: plan.price_inr,
          gst_amount_inr: gstAmount,
          wallet_used_inr: walletDeduction,
          status: paymentResult.status,
          invoice_number: paymentResult.invoiceNumber || "INV-RAMART",
          created_at: paymentResult.startsAt || new Date().toISOString(),
        },
        {
          name: user.name,
          email: user.email,
          mobile: user.mobile,
        }
      );
      showToast("Invoice PDF downloaded!", "success");
    } catch {
      showToast("Could not generate invoice PDF.", "error");
    } finally {
      setDownloadingInvoice(false);
    }
  }

  async function launchRazorpayModal(orderData: OrderState) {
    if (!orderData.razorpayOrderId || !orderData.razorpayKeyId) {
      showToast("Razorpay order ID not available; proceeding with direct verification.", "info");
      return;
    }

    const loaded = await loadRazorpayScript();
    if (!loaded) {
      showToast("Failed to load Razorpay SDK. You can complete authorization below.", "error");
      return;
    }

    const options = {
      key: orderData.razorpayKeyId,
      amount: Math.round(orderData.amountInr * 100),
      currency: "INR",
      name: "RAMART",
      description: `${plan.name} Subscription`,
      image: "/images/rawmet-logo.png",
      order_id: orderData.razorpayOrderId,
      prefill: {
        name: user?.name || "RAMART Subscriber",
        contact: user?.mobile || "",
        email: user?.email || "",
      },
      theme: {
        color: "#0a2458",
      },
      modal: {
        ondismiss: function () {
          showToast("Payment window closed. You can retry or verify below.", "info");
        },
      },
      handler: async function (response: {
        razorpay_payment_id: string;
        razorpay_order_id: string;
        razorpay_signature: string;
      }) {
        setVerifying(true);
        try {
          const verifyRes = await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              orderId: orderData.orderId,
              orderToken: orderData.orderToken,
              outcome: "paid",
              paymentMethod: "Razorpay Gateway",
              razorpayPaymentId: response.razorpay_payment_id,
              razorpayOrderId: response.razorpay_order_id,
              razorpaySignature: response.razorpay_signature,
            }),
          });
          const verifyData = await verifyRes.json();
          setPaymentResult({
            status: verifyData.status || "paid",
            message: verifyData.message || "Payment verified successfully!",
            invoiceNumber: verifyData.invoiceNumber,
            paymentId: verifyData.paymentId || response.razorpay_payment_id,
            startsAt: verifyData.startsAt,
            endsAt: verifyData.endsAt,
          });
          if (verifyData.status === "paid") {
            showToast("Payment verified via Razorpay! Subscription activated.", "success");
          } else {
            showToast(verifyData.error || "Payment verification failed.", "error");
          }
        } catch {
          showToast("Network error verifying Razorpay payment.", "error");
        } finally {
          setVerifying(false);
        }
      },
    };

    try {
      const rzpInstance = new window.Razorpay(options);
      rzpInstance.open();
    } catch (e) {
      console.error("Error opening Razorpay modal:", e);
      showToast("Unable to open Razorpay checkout popup. Use authorization below.", "error");
    }
  }

  async function handleCreateOrder() {
    setCreatingOrder(true);
    try {
      const res = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: plan.id, paymentMethod, useWallet }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Unable to initiate payment.", "error");
        return;
      }

      if (data.walletPaidFull) {
        setPaymentResult({
          status: "paid",
          message: data.message || "Subscription activated using your Wallet Balance!",
          invoiceNumber: data.invoiceNumber,
          paymentId: data.orderId,
          startsAt: data.startsAt,
          endsAt: data.endsAt,
        });
        showToast("Subscription activated using your Wallet Balance!", "success");
        return;
      }

      setOrder(data);
      setPaymentResult(null);

      if (data.razorpayOrderId && data.razorpayKeyId) {
        showToast("Opening Razorpay secure checkout...", "info");
        await launchRazorpayModal(data);
      } else {
        showToast("Secure order created. Complete payment verification below.", "info");
      }
    } finally {
      setCreatingOrder(false);
    }
  }

  async function handleVerify(outcome: "paid" | "failed" | "pending" | "cancelled") {
    if (!order) return;
    setVerifying(true);
    try {
      const res = await fetch("/api/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.orderId,
          orderToken: order.orderToken,
          outcome,
          paymentMethod,
        }),
      });
      const data = await res.json();
      setPaymentResult({
        status: data.status || outcome,
        message: data.message || data.error || "Processed",
        invoiceNumber: data.invoiceNumber,
        paymentId: data.paymentId,
        startsAt: data.startsAt,
        endsAt: data.endsAt,
      });
      if (data.status === "paid") {
        showToast(data.message, "success");
      } else {
        showToast(data.message || "Payment not completed", "error");
      }
    } finally {
      setVerifying(false);
    }
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto rounded-3xl bg-white border border-slate-200 p-8 text-center shadow-lg">
        <Lock className="h-10 w-10 text-[#f97316] mx-auto mb-3" />
        <h2 className="text-2xl font-extrabold text-[#0a2458]">Login Required to Subscribe</h2>
        <p className="mt-2 text-sm text-slate-600">
          Please login or register your customer/vendor account to link the{" "}
          <strong>{plan.name}</strong> subscription and GST tax invoice to your dashboard.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href={`/login?next=${encodeURIComponent(`/checkout?planId=${plan.id}`)}`}
            className="rounded-full bg-[#0a2458] text-white px-6 py-2.5 text-sm font-bold"
          >
            Customer Login / OTP
          </Link>
          <Link
            href="/vendor/register"
            className="rounded-full bg-[#f97316] text-white px-6 py-2.5 text-sm font-bold"
          >
            Vendor Register
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Order Summary */}
      <div className="lg:col-span-5 rounded-3xl bg-white border border-slate-200 p-6 sm:p-7 shadow-sm space-y-4">
        <span className="inline-block rounded-full bg-orange-50 text-[#ea580c] border border-orange-200 px-3 py-1 text-xs font-bold">
          {plan.badge_text}
        </span>
        <h2 className="text-2xl font-extrabold text-[#0a2458]">{plan.name}</h2>
        <p className="text-xs text-slate-600">{plan.highlight_text}</p>

        <div className="pt-4 border-t border-slate-100 space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-600">Account Holder</span>
            <span className="font-bold text-[#0a2458]">{user.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Mobile</span>
            <span className="font-semibold">{user.mobile}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Total Validity</span>
            <span className="font-bold text-emerald-700">
              {plan.duration_months + plan.bonus_months} Months
              {plan.bonus_months > 0 ? ` (incl. ${plan.bonus_months}M FREE)` : ""}
            </span>
          </div>
          <div className="flex justify-between pt-2 border-t border-slate-100">
            <span className="text-slate-600">Base Subscription Amount</span>
            <span>₹{baseAmount.toLocaleString("en-IN")}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">GST (18% Included)</span>
            <span>₹{gstAmount.toLocaleString("en-IN")}</span>
          </div>
          <div className="flex justify-between pt-3 border-t border-slate-200 text-lg font-extrabold text-[#0a2458]">
            <span>Total Payable</span>
            <span className="text-[#f97316]">₹{plan.price_inr.toLocaleString("en-IN")}</span>
          </div>
        </div>
      </div>

      {/* Payment Gateway & Verification */}
      <div className="lg:col-span-7 rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-emerald-600" />
            <div>
              <h2 className="text-lg font-extrabold text-[#0a2458]">Server-Verified Payment Gateway</h2>
              <p className="text-xs text-slate-500">HMAC-SHA256 backend signature verification &amp; duplicate protection</p>
            </div>
          </div>
        </div>

        {paymentResult?.status === "paid" ? (
          <div className="mt-6 space-y-5">
            <style jsx global>{`
              @media print {
                @page {
                  size: A4 portrait;
                  margin: 12mm;
                }
                body {
                  -webkit-print-color-adjust: exact !important;
                  print-color-adjust: exact !important;
                  background: #ffffff !important;
                }
                body * {
                  visibility: hidden !important;
                }
                #checkout-printable-invoice,
                #checkout-printable-invoice * {
                  visibility: visible !important;
                }
                #checkout-printable-invoice {
                  position: fixed !important;
                  left: 0 !important;
                  top: 0 !important;
                  width: 100% !important;
                  max-width: 100% !important;
                  margin: 0 !important;
                  box-shadow: none !important;
                }
              }
            `}</style>

            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 flex items-start gap-3">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
              <div>
                <h3 className="font-extrabold text-emerald-950">Payment Verified &amp; Subscription Active!</h3>
                <p className="text-sm text-emerald-800 mt-0.5">{paymentResult.message}</p>
              </div>
            </div>

            {/* Branded Printable GST Tax Invoice */}
            <div
              id="checkout-printable-invoice"
              className="bg-white rounded-3xl p-2 border-2 border-[#0a2458] shadow-sm"
            >
              <div className="rounded-2xl border border-[#f97316] overflow-hidden bg-white">
                {/* Top Navy Header Band with RAMART Logo */}
                <div className="bg-[#0a2458] px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#f97316]">
                  <div className="flex items-center gap-3">
                    <div className="bg-white rounded-xl px-2.5 py-1.5 shadow-xs">
                      <img src="/images/ramart-logo.png" alt="RAMART" className="h-8 w-auto object-contain" />
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-white">RAMART — Sirrinidhi Enterprises</p>
                      <p className="text-[11px] text-blue-200">Online Real-time B2B Industrial Portal</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="inline-block rounded-full bg-[#f97316] text-white text-[10px] font-black px-2.5 py-0.5 uppercase tracking-wider">
                      GST Tax Invoice
                    </span>
                    <p className="text-xs font-mono font-bold text-orange-200 mt-1">
                      {paymentResult.invoiceNumber}
                    </p>
                  </div>
                </div>

                {/* Invoice Details */}
                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                      <p className="text-[10px] font-black uppercase tracking-wider text-[#f97316]">Billed To</p>
                      <p className="font-extrabold text-sm text-[#0a2458]">{user.name}</p>
                      <p className="text-slate-600">Mobile: {user.mobile}</p>
                      <p className="text-slate-600 truncate">Email: {user.email}</p>
                    </div>
                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                      <p className="text-[10px] font-black uppercase tracking-wider text-[#f97316]">Transaction Details</p>
                      <p className="text-slate-600 font-mono text-[11px] truncate">
                        <span className="font-sans font-semibold text-slate-800">Order ID:</span> {order?.orderId || "—"}
                      </p>
                      <p className="text-slate-600 font-mono text-[11px] truncate">
                        <span className="font-sans font-semibold text-slate-800">Payment ID:</span> {paymentResult.paymentId || "—"}
                      </p>
                      <p className="text-slate-600">
                        <span className="font-semibold text-slate-800">Status:</span>{" "}
                        <span className="inline-block rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-black uppercase">
                          PAID &amp; VERIFIED
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Subscription Plan & Breakdown */}
                  <div className="rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="bg-[#0a2458] text-white px-4 py-2 text-[11px] font-bold flex justify-between">
                      <span>Subscription Plan Details</span>
                      <span>Amount</span>
                    </div>
                    <div className="p-4 space-y-2 text-xs">
                      <div className="flex justify-between items-start gap-2 pb-2 border-b border-slate-100">
                        <div>
                          <p className="font-extrabold text-[#0a2458] text-sm">{plan.name}</p>
                          <p className="text-slate-500 text-[11px]">
                            Validity: {plan.duration_months + plan.bonus_months} Month(s)
                            {plan.bonus_months > 0 ? ` (incl. ${plan.bonus_months}M FREE)` : ""} •{" "}
                            {plan.listing_allowance && plan.listing_allowance > 1000
                              ? "Unlimited Listings"
                              : plan.listing_allowance
                              ? `${plan.listing_allowance} Listings Max`
                              : "Full Portal Access"}
                          </p>
                        </div>
                        <span className="font-bold text-slate-900">₹{baseAmount.toLocaleString("en-IN")}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>GST (18% Included)</span>
                        <span className="font-semibold text-slate-800">₹{gstAmount.toLocaleString("en-IN")}</span>
                      </div>
                      {walletDeduction > 0 && (
                        <div className="flex justify-between text-emerald-700 font-semibold">
                          <span>Wallet Credit Applied</span>
                          <span>- ₹{walletDeduction.toLocaleString("en-IN")}</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center pt-2 border-t border-slate-200 text-sm font-black text-[#0a2458]">
                        <span>Total Paid (Incl. 18% GST)</span>
                        <span className="text-[#f97316]">₹{plan.price_inr.toLocaleString("en-IN")}</span>
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-center text-slate-400">
                    Sirrinidhi Enterprises • https://ramart.co.in • Computer-generated GST Tax Invoice
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 no-print">
              <button
                type="button"
                onClick={handleDownloadCheckoutInvoice}
                disabled={downloadingInvoice}
                className="inline-flex items-center gap-2 rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white px-5 py-2.5 text-sm font-extrabold shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>{downloadingInvoice ? "Generating PDF..." : "Download PDF Invoice"}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-full border border-slate-300 px-5 py-2.5 text-sm font-bold text-[#0a2458] hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                <span>Print GST Invoice</span>
              </button>
              <Link
                href={user.role === "vendor" ? "/seller/dashboard" : "/dashboard"}
                className="inline-flex items-center gap-2 rounded-full bg-[#0a2458] text-white px-6 py-2.5 text-sm font-bold"
              >
                Go to My Dashboard
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {paymentResult && (
              <div
                className={`rounded-2xl border p-4 flex items-start gap-3 text-sm ${
                  paymentResult.status === "pending"
                    ? "bg-amber-50 border-amber-200 text-amber-900"
                    : "bg-red-50 border-red-200 text-red-900"
                }`}
              >
                {paymentResult.status === "pending" ? (
                  <Clock className="h-5 w-5 text-amber-600 shrink-0" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-red-600 shrink-0" />
                )}
                <div>
                  <p className="font-bold uppercase text-xs">{paymentResult.status} Payment State</p>
                  <p className="mt-0.5">{paymentResult.message}</p>
                </div>
              </div>
            )}

            {walletBalance > 0 && !order && (
              <label className="flex items-center justify-between gap-3 rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 p-4 cursor-pointer">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={useWallet}
                    onChange={(e) => setUseWallet(e.target.checked)}
                    className="h-4 w-4 accent-emerald-600 rounded"
                  />
                  <div>
                    <p className="text-sm font-extrabold text-[#0a2458]">
                      Use Referral Wallet Balance (₹{walletBalance.toLocaleString("en-IN")} available)
                    </p>
                    <p className="text-xs text-emerald-800">
                      {useWallet
                        ? `Applying ₹${walletDeduction.toLocaleString("en-IN")} from your wallet. Remaining payable: ₹${netPayable.toLocaleString("en-IN")}`
                        : maxWalletUsePerOrder > 0
                        ? `Up to ₹${maxUsableFromWallet.toLocaleString("en-IN")} usable on this checkout (Max ₹${maxWalletUsePerOrder.toLocaleString("en-IN")} per order)`
                        : "Save money by applying your referral earnings to this subscription"}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-600 text-white px-2.5 py-1 text-xs font-extrabold">
                  -₹{maxUsableFromWallet.toLocaleString("en-IN")}
                </span>
              </label>
            )}

            {!order ? (
              <button
                type="button"
                disabled={creatingOrder}
                onClick={handleCreateOrder}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white py-3.5 px-6 text-sm font-bold shadow transition-all"
              >
                <CreditCard className="h-4 w-4" />
                <span>
                  {creatingOrder
                    ? "Creating Secure Order..."
                    : netPayable === 0 && useWallet
                    ? `Activate Now Using Wallet (₹0 Cash)`
                    : `Proceed to Pay ₹${netPayable.toLocaleString("en-IN")}`}
                </span>
              </button>
            ) : (
              <div className="rounded-2xl border-2 border-blue-200 bg-blue-50/60 p-5 space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#0a2458]">Razorpay Secure Checkout</span>
                  <span className="font-mono text-slate-600">{order.orderId}</span>
                </div>
                {order.razorpayOrderId ? (
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => launchRazorpayModal(order)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white py-3.5 px-6 text-sm font-extrabold shadow transition-all cursor-pointer"
                  >
                    <CreditCard className="h-4 w-4" />
                    <span>{verifying ? "Verifying Payment..." : `Open Razorpay & Pay ₹${netPayable.toLocaleString("en-IN")}`}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => handleVerify("paid")}
                    className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 px-6 text-sm font-extrabold shadow cursor-pointer"
                  >
                    {verifying ? "Verifying..." : "Authorize & Pay ₹" + netPayable.toLocaleString("en-IN")}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

