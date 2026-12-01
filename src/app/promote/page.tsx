import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/data";
import { syncDbFromS3 } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function PromotePage() {
  await syncDbFromS3(true);
  const session = await getCurrentSession();

  if (!session) {
    redirect("/login?next=/promote");
  }

  redirect("/dashboard?tab=refer");
}
