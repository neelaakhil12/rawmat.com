import type { Metadata } from "next";
import { getCurrentSession } from "@/lib/data";
import { syncDbFromS3 } from "@/lib/db";
import { PromoteClient } from "@/components/PromoteClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Refer, Promote & Earn | RAMART",
  description: "Download and share the RAMART Seller Registration QR code as a PDF or image.",
};

export default async function PromotePage() {
  await syncDbFromS3(true);
  const session = await getCurrentSession();

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl bg-gradient-to-r from-[#f97316] to-[#ea580c] p-6 sm:p-8 text-white shadow-lg">
        <p className="text-xs font-bold uppercase tracking-wider text-orange-100">
          RAMART Partner &amp; Seller Network
        </p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold">Refer, Promote &amp; Earn</h1>
        <p className="mt-1 text-sm text-orange-50 max-w-2xl">
          Download the Seller Registration QR Code as a PDF and share it with any business or manufacturer. Anyone who scans it goes directly to Seller Registration!
        </p>
      </div>

      <PromoteClient
        isAuthenticated={Boolean(session?.user)}
        userReferralCode={session?.user?.referral_code || undefined}
      />
    </div>
  );
}
