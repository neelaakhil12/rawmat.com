import { NextResponse } from "next/server";
import { getDb, syncDbFromS3, syncDbToS3 } from "@/lib/db";
import { getCurrentSession } from "@/lib/data";

export async function POST() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Please sign in to activate the free plan." }, { status: 401 });
  }

  try {
    await syncDbFromS3(true);
    const db = getDb();

    // Find the Free Plan
    const freePlan = db
      .prepare(`SELECT * FROM subscription_plans WHERE price_inr = 0 AND is_active = 1 LIMIT 1`)
      .get() as
      | { id: number; name: string; duration_months: number; bonus_months: number; listing_allowance: number }
      | undefined;

    if (!freePlan) {
      return NextResponse.json({ error: "Free plan is currently not available." }, { status: 404 });
    }

    const alreadyUsedFree = db
      .prepare(
        `SELECT us.id FROM user_subscriptions us
         JOIN subscription_plans sp ON sp.id = us.plan_id
         WHERE us.user_id = ? AND sp.price_inr = 0 LIMIT 1`
      )
      .get(session.user.id);

    if (alreadyUsedFree) {
      return NextResponse.json(
        { error: "Already Free Plan Used. Please subscribe to a paid plan to continue." },
        { status: 400 }
      );
    }

    const startDate = new Date();
    const endDate = new Date(startDate);
    endDate.setFullYear(endDate.getFullYear() + 1); // 1 Year validity for free plan

    // Expire any existing active subscriptions cleanly
    db.prepare(`UPDATE user_subscriptions SET status = 'expired' WHERE user_id = ? AND status = 'active'`).run(
      session.user.id
    );

    // Create free payment record
    let payment = db
      .prepare(`SELECT id FROM payments WHERE user_id = ? AND plan_id = ? AND status = 'paid' LIMIT 1`)
      .get(session.user.id, freePlan.id) as { id: number } | undefined;

    if (!payment) {
      const orderId = `FREE_PLAN_${session.user.id}_${Date.now()}`;
      const res = db
        .prepare(
          `INSERT INTO payments (order_id, user_id, plan_id, amount_inr, gst_amount_inr, status, payment_method, invoice_number)
           VALUES (?, ?, ?, 0, 0, 'paid', 'Free Plan Allowance', ?)`
        )
        .run(orderId, session.user.id, freePlan.id, `INV-FREE-${session.user.id}-${Date.now().toString(36).toUpperCase()}`);
      payment = { id: Number(res.lastInsertRowid) };
    }

    db.prepare(
      `INSERT INTO user_subscriptions (user_id, plan_id, payment_id, status, starts_at, ends_at)
       VALUES (?, ?, ?, 'active', ?, ?)`
    ).run(session.user.id, freePlan.id, payment.id, startDate.toISOString(), endDate.toISOString());

    await syncDbToS3();

    return NextResponse.json({
      success: true,
      message: "Free Seller Plan activated successfully! You can now list your products.",
      planName: freePlan.name,
      listingAllowance: freePlan.listing_allowance,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to activate free plan.";
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}
