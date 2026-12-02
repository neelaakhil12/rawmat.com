import type { Metadata } from "next";
import { Lock, Sparkles, Tag } from "lucide-react";
import { getCmsMap, getCurrentSession, getSubscriptionPlans } from "@/lib/data";
import { getDb, syncDbFromS3 } from "@/lib/db";
import { BusinessSupportCards } from "@/components/BusinessSupportCards";
import { SubscriptionPlansGrid } from "@/components/SubscriptionPlansGrid";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Subscription Plans & Launching Offer | RAMART",
  description:
    "Subscribe to RAMART Industrial Portal. Free Plan ₹0, 3-Months ₹500, 6-Months ₹600, Subscription Form ₹1,500, and Annual & Launching Offer Plans.",
};

export default async function SubscriptionsPage({
  searchParams,
}: {
  searchParams?: Promise<{ required?: string }>;
}) {
  await syncDbFromS3(true);
  const resolvedParams = searchParams ? await searchParams : {};
  const isRequired = resolvedParams.required === "1";
  const plans = getSubscriptionPlans();
  const { launchingOffer, businessSupport, contactSettings } = getCmsMap();

  const session = await getCurrentSession();
  let hasUsedFreePlan = false;
  const activePlansMap: Record<number, { endsAt: string }> = {};
  if (session?.user) {
    const db = getDb();
    const usedFreeRow = db
      .prepare(
        `SELECT us.id FROM user_subscriptions us
         JOIN subscription_plans sp ON sp.id = us.plan_id
         WHERE us.user_id = ? AND sp.price_inr = 0 LIMIT 1`
      )
      .get(session.user.id);
    if (usedFreeRow) {
      hasUsedFreePlan = true;
    } else if (session.vendor) {
      const cntRow = db
        .prepare(`SELECT COUNT(*) as cnt FROM listings WHERE vendor_id = ?`)
        .get(session.vendor.id) as { cnt: number } | undefined;
      if ((cntRow?.cnt || 0) >= 2) {
        hasUsedFreePlan = true;
      }
    }

    const activeRows = db
      .prepare(
        `SELECT us.plan_id, us.ends_at
         FROM user_subscriptions us
         JOIN subscription_plans sp ON sp.id = us.plan_id
         WHERE us.user_id = ?
           AND us.status = 'active'
           AND datetime(us.ends_at) > datetime('now')
           AND sp.price_inr > 0
         ORDER BY us.id DESC`
      )
      .all(session.user.id) as Array<{ plan_id: number; ends_at: string }>;

    for (const row of activeRows) {
      if (!activePlansMap[row.plan_id]) {
        activePlansMap[row.plan_id] = { endsAt: row.ends_at };
      }
    }
  }

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-8 space-y-8">
      {/* Required Alert Banner */}
      {isRequired && (
        <div className="rounded-2xl bg-gradient-to-r from-orange-500/10 via-amber-500/10 to-orange-500/10 border-2 border-[#f97316] p-4 sm:p-5 flex items-center gap-4 text-[#0a2458] shadow-sm animate-fadeIn">
          <div className="h-12 w-12 rounded-2xl bg-[#f97316] text-white flex items-center justify-center shrink-0 shadow-md">
            <Lock className="h-6 w-6" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-[#0a2458] flex items-center gap-2">
              <span>Paid Subscription Required to View Details &amp; Contact Sellers</span>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-[#f97316] text-white">
                Required
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Subscribe to the <strong>Buyer Monthly Plan</strong> to view product details, seller contacts, WhatsApp &amp; post requirements. If you already have a <strong>Paid Seller Plan</strong>, buyer access is automatically included! (Free Seller Plan is for 2 listings only.)
            </p>
          </div>
        </div>
      )}

      {/* Launch Offer Banner */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0a2458] via-[#123983] to-[#06183d] p-7 sm:p-10 text-white shadow-xl flex flex-col lg:flex-row items-center justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f97316] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider">
            <Tag className="h-3.5 w-3.5" />
            {launchingOffer.badge}
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold">{launchingOffer.subtitle}</h1>
          <p className="text-sm sm:text-base text-orange-300 font-bold">
            <Sparkles className="inline h-4 w-4 mr-1" />
            {launchingOffer.fourthYearFreeNote}
          </p>
          <p className="text-sm text-blue-100">
            All paid subscription packages include 18% GST with computer-generated GST tax invoices issued instantly upon payment.
          </p>
        </div>
        <div className="h-36 w-36 rounded-2xl overflow-hidden shadow-2xl border border-white/20 shrink-0">
          <img src="/images/offer-gift.png" alt="Launching Offer" className="h-full w-full object-cover" />
        </div>
      </section>

      {/* Plans Grid */}
      <section>
        <SubscriptionPlansGrid plans={plans} hasUsedFreePlan={hasUsedFreePlan} activePlansMap={activePlansMap} />
      </section>

      {/* Paid Business Support Conditions */}
      <section className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8">
        <h2 className="text-xl font-extrabold text-[#0a2458]">
          Included Business Support Services (*Conditions Apply)
        </h2>
        <p className="text-sm text-slate-600 mt-1 mb-5">{contactSettings.conditionsApplyNote}</p>
        <BusinessSupportCards
          items={businessSupport}
          mobile={contactSettings.mobile}
          whatsapp={contactSettings.whatsapp}
        />
      </section>
    </div>
  );
}
