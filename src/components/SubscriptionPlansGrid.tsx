"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import type { SubscriptionPlanRecord } from "@/lib/types";

interface SubscriptionPlansGridProps {
  plans: SubscriptionPlanRecord[];
  hasUsedFreePlan?: boolean;
  activePlansMap?: Record<number, { endsAt: string }>;
}

export function SubscriptionPlansGrid({
  plans,
  hasUsedFreePlan = false,
  activePlansMap = {},
}: SubscriptionPlansGridProps) {
  const [activatingPlanId, setActivatingPlanId] = useState<number | null>(null);
  const [filterType, setFilterType] = useState<"all" | "buyer" | "seller">("all");

  const visiblePlans = plans.filter((p) => {
    if (filterType === "buyer") return p.user_type === "buyer" || p.slug.startsWith("buyer-");
    if (filterType === "seller") return p.user_type !== "buyer" && !p.slug.startsWith("buyer-");
    return true;
  });

  async function handleActivateFree(planId: number) {
    setActivatingPlanId(planId);
    try {
      const res = await fetch("/api/subscriptions/activate-free", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        window.location.href = "/seller/dashboard";
      } else if (res.status === 401) {
        window.location.href = "/seller/register";
      } else {
        alert(data.error || "Failed to activate free plan.");
      }
    } catch {
      window.location.href = "/seller/register";
    } finally {
      setActivatingPlanId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {[
          { id: "all", label: "All Plans" },
          { id: "buyer", label: "Buyer Plans (1M / 3M / 6M / 12M)" },
          { id: "seller", label: "Seller Plans (Listings + Buyer Access)" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterType(tab.id as "all" | "buyer" | "seller")}
            className={`rounded-full px-5 py-2 text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
              filterType === tab.id
                ? "bg-[#0a2458] text-white shadow-md"
                : "bg-white border border-slate-200 text-slate-700 hover:border-[#0a2458]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      {visiblePlans.map((plan) => {
        const isLaunch = plan.bonus_months > 0;
        const isFree = plan.price_inr === 0;
        const isBuyerOnly = plan.user_type === "buyer" || plan.slug.startsWith("buyer-");
        const activeInfo = activePlansMap[plan.id];

        let features: string[] = [];
        try {
          features = JSON.parse(plan.features || "[]");
        } catch {
          features = [];
        }
        const gstAmount = Math.round(plan.price_inr - plan.price_inr / 1.18);

        return (
          <div
            key={plan.id}
            className={`rounded-3xl p-6 flex flex-col justify-between transition-all ${
              isLaunch
                ? "bg-gradient-to-b from-[#0a2458] to-[#06183d] text-white border-2 border-[#f97316] shadow-2xl"
                : isBuyerOnly
                ? "bg-blue-50/50 border-2 border-blue-300 shadow-md hover:shadow-xl"
                : isFree
                ? "bg-emerald-50/40 border-2 border-emerald-300 shadow-md hover:shadow-xl"
                : "bg-white border border-slate-200 shadow-sm hover:shadow-xl"
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <span
                  className={`inline-block rounded-full px-3 py-1 text-[11px] font-extrabold uppercase ${
                    isLaunch
                      ? "bg-[#f97316] text-white"
                      : isBuyerOnly
                      ? "bg-[#1652b8] text-white"
                      : isFree
                      ? "bg-emerald-600 text-white"
                      : "bg-blue-50 text-[#1652b8]"
                  }`}
                >
                  {plan.badge_text || (isFree ? "Free Tier" : "Plan")}
                </span>
                {isBuyerOnly ? (
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-blue-100 text-[#0a2458]">
                    Buyer Access
                  </span>
                ) : plan.listing_allowance ? (
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    {plan.listing_allowance > 1000 ? "Unlimited Listings" : `${plan.listing_allowance} Listings Max`}
                  </span>
                ) : null}
              </div>

              <h2 className={`mt-4 text-xl font-extrabold ${isLaunch ? "text-white" : "text-[#0a2458]"}`}>
                {plan.name}
              </h2>
              <p className={`text-xs mt-1 ${isLaunch ? "text-blue-200" : "text-slate-500"}`}>
                {plan.highlight_text}
              </p>

              <div className="mt-4 pb-4 border-b border-current/10">
                <div className={`text-3xl font-extrabold ${isLaunch ? "text-white" : "text-[#0a2458]"}`}>
                  {isFree ? "₹0 Free" : `₹${plan.price_inr.toLocaleString("en-IN")}`}
                </div>
                <p className={`text-xs mt-1 ${isLaunch ? "text-orange-300" : "text-slate-500"}`}>
                  {isFree
                    ? "100% Free Forever for registered vendors (2 Listings)"
                    : `Including 18% GST (₹${gstAmount.toLocaleString("en-IN")} GST included)`}
                </p>
              </div>

              <ul className="mt-4 space-y-2.5 text-sm">
                {features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 mt-0.5 ${
                        isLaunch ? "text-orange-400" : isFree ? "text-emerald-600" : "text-blue-600"
                      }`}
                    />
                    <span className={isLaunch ? "text-blue-50" : "text-slate-600"}>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            {isFree ? (
              hasUsedFreePlan ? (
                <button
                  type="button"
                  disabled
                  className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-full py-3 px-5 text-sm font-bold bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed"
                >
                  <span>Already Free Plan Used</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={activatingPlanId === plan.id}
                  onClick={() => handleActivateFree(plan.id)}
                  className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-full py-3 px-5 text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow transition-all cursor-pointer disabled:opacity-60"
                >
                  {activatingPlanId === plan.id ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Activating Free Plan...</span>
                    </>
                  ) : (
                    <>
                      <span>Get Started Free</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              )
            ) : activeInfo ? (
              <div className="mt-6 space-y-1.5">
                <button
                  type="button"
                  disabled
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full py-3 px-5 text-sm font-extrabold bg-emerald-600 text-white shadow cursor-default"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Active Now</span>
                </button>
                <p className={`text-[11px] text-center font-semibold ${isLaunch ? "text-emerald-300" : "text-emerald-700"}`}>
                  Valid till{" "}
                  {new Date(activeInfo.endsAt).toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
              </div>
            ) : (
              <Link
                href={`/checkout?planId=${plan.id}`}
                className={`mt-6 w-full inline-flex items-center justify-center gap-2 rounded-full py-3 px-5 text-sm font-bold shadow transition-all ${
                  isLaunch
                    ? "bg-[#f97316] hover:bg-[#ea580c] text-white"
                    : "bg-[#0a2458] hover:bg-[#06183d] text-white"
                }`}
              >
                <span>Subscribe Plan</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        );
      })}
      </div>
    </div>
  );
}
