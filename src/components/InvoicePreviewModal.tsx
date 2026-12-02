"use client";

import React from "react";
import { Download } from "lucide-react";
import type { InvoiceCustomerInput, InvoicePaymentInput } from "@/lib/invoicePdf";

interface InvoicePreviewModalProps {
  payment: (InvoicePaymentInput & { id: number }) | null;
  customer: InvoiceCustomerInput;
  downloading: boolean;
  onDownload: () => void;
  onClose: () => void;
}

export function InvoicePreviewModal({
  payment,
  customer,
  downloading,
  onDownload,
  onClose,
}: InvoicePreviewModalProps) {
  if (!payment) return null;

  const totalMonths = (Number(payment.duration_months) || 0) + (Number(payment.bonus_months) || 0);
  const validityLabel = totalMonths > 0 ? `${totalMonths} Month(s)` : "Active Term";
  const taxableValue = Math.max(0, Number(payment.amount_inr || 0) - Number(payment.gst_amount_inr || 0));
  const walletUsed = Number(payment.wallet_used_inr || 0);

  return (
    <div className="fixed inset-0 z-[80] bg-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-3xl max-w-xl w-full p-2 shadow-2xl border-2 border-[#0a2458]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rounded-2xl border border-[#f97316] overflow-hidden">
          {/* Navy Header with RAMART Logo */}
          <div className="bg-[#0a2458] px-5 py-4 flex items-center justify-between gap-3 border-b-2 border-[#f97316]">
            <div className="flex items-center gap-3">
              <div className="bg-white rounded-xl px-2.5 py-1.5 shadow-xs">
                <img src="/images/ramart-logo.png" alt="RAMART" className="h-7 w-auto object-contain" />
              </div>
              <div>
                <span className="inline-block rounded-full bg-[#f97316] text-white text-[10px] font-black px-2.5 py-0.5 uppercase tracking-wider">
                  GST Tax Invoice
                </span>
                <p className="text-xs font-mono font-bold text-blue-100 mt-1">{payment.invoice_number}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onDownload}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white px-4 py-2 text-xs font-extrabold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              {downloading ? "Generating..." : "Download PDF"}
            </button>
          </div>

          {/* Invoice Body */}
          <div className="p-5 space-y-4 bg-white">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                <p className="text-[10px] font-black uppercase tracking-wider text-[#f97316]">Billed To</p>
                <p className="font-extrabold text-sm text-[#0a2458]">{customer.name}</p>
                {customer.businessName && (
                  <p className="text-slate-600 font-semibold">{customer.businessName}</p>
                )}
                {customer.mobile && <p className="text-slate-600">Mobile: {customer.mobile}</p>}
                {customer.email && <p className="text-slate-600 truncate">Email: {customer.email}</p>}
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                <p className="text-[10px] font-black uppercase tracking-wider text-[#f97316]">Invoice Details</p>
                <p className="text-slate-600">
                  <span className="font-semibold text-slate-800">Date:</span>{" "}
                  {new Date(payment.created_at).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
                <p className="text-slate-600 font-mono text-[11px] truncate">
                  <span className="font-sans font-semibold text-slate-800">Order:</span> {payment.order_id}
                </p>
                <p className="text-slate-600">
                  <span className="font-semibold text-slate-800">Status:</span>{" "}
                  <span className="inline-block rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-black uppercase">
                    {payment.status}
                  </span>
                </p>
              </div>
            </div>

            {/* Subscription & Amount Breakdown */}
            <div className="rounded-2xl border border-slate-200 overflow-hidden">
              <div className="bg-[#0a2458] text-white px-4 py-2 text-[11px] font-bold flex justify-between">
                <span>Subscription Plan</span>
                <span>Amount</span>
              </div>
              <div className="p-4 space-y-2 text-xs">
                <div className="flex justify-between items-start gap-2 pb-2 border-b border-slate-100">
                  <div>
                    <p className="font-extrabold text-[#0a2458] text-sm">{payment.plan_name}</p>
                    <p className="text-slate-500 text-[11px]">
                      Validity: {validityLabel} • RAMART Portal Access
                    </p>
                  </div>
                  <span className="font-bold text-slate-900">₹{taxableValue.toLocaleString("en-IN")}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>GST (18% Included)</span>
                  <span className="font-semibold text-slate-800">
                    ₹{Number(payment.gst_amount_inr || 0).toLocaleString("en-IN")}
                  </span>
                </div>
                {walletUsed > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Wallet Credit Applied</span>
                    <span>- ₹{walletUsed.toLocaleString("en-IN")}</span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-2 border-t border-slate-200 text-sm font-black text-[#0a2458]">
                  <span>Total Paid (Incl. 18% GST)</span>
                  <span className="text-[#f97316]">₹{Number(payment.amount_inr || 0).toLocaleString("en-IN")}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-slate-400">Sirrinidhi Enterprises • https://ramart.co.in</p>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-slate-200 px-5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
