import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, syncDbFromS3, syncDbToS3 } from "@/lib/db";
import { getCmsMap, getCurrentSession } from "@/lib/data";
import { signPaymentOrderToken } from "@/lib/auth";
import { createRazorpayOrder, isRazorpayConfigured } from "@/lib/razorpay";
import type { SubscriptionPlanRecord } from "@/lib/types";

export async function POST(req: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Please login before purchasing a subscription." }, { status: 401 });
  }

  try {
    await syncDbFromS3(true);
    const body = (await req.json()) as { planId?: number; paymentMethod?: string; useWallet?: boolean };
    const planId = Number(body.planId);
    const useWallet = Boolean(body.useWallet);
    if (!planId) {
      return NextResponse.json({ error: "Select a valid subscription plan." }, { status: 400 });
    }

    const db = getDb();
    const plan = db
      .prepare(`SELECT * FROM subscription_plans WHERE id = ? AND is_active = 1`)
      .get(planId) as unknown as SubscriptionPlanRecord | undefined;

    if (!plan) {
      return NextResponse.json({ error: "Selected subscription plan not found." }, { status: 404 });
    }

    const userWalletRow = db
      .prepare(`SELECT wallet_balance FROM users WHERE id = ?`)
      .get(session.user.id) as { wallet_balance?: number } | undefined;
    const walletBalance = Number(userWalletRow?.wallet_balance || 0);
    const { contactSettings } = getCmsMap();
    const maxWalletPerOrder = Number(contactSettings.maxWalletUsePerOrder ?? 500);
    const walletCap = maxWalletPerOrder > 0 ? maxWalletPerOrder : plan.price_inr;
    const walletUsedInr =
      useWallet && walletBalance > 0
        ? Math.min(plan.price_inr, Math.floor(walletBalance), walletCap)
        : 0;
    const amountInr = Math.max(0, plan.price_inr - walletUsedInr);
    const gstAmountInr = Math.round(amountInr - amountInr / 1.18);

    // If wallet covers 100% of the subscription price, activate immediately
    if (amountInr === 0 && walletUsedInr > 0) {
      const orderId = `ORD_WALLET_${Date.now()}_${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
      const invoiceNumber = `INV-RAW-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;
      const totalMonths = plan.duration_months + plan.bonus_months;
      const startDate = new Date();
      const endDate = new Date(startDate);
      endDate.setMonth(endDate.getMonth() + totalMonths);

      db.exec("BEGIN TRANSACTION");
      try {
        const payRes = db
          .prepare(
            `INSERT INTO payments (order_id, user_id, plan_id, amount_inr, wallet_used_inr, gst_amount_inr, status, payment_method, invoice_number, verified_at)
             VALUES (?, ?, ?, 0, ?, 0, 'paid', 'Wallet Balance', ?, datetime('now'))`
          )
          .run(orderId, session.user.id, plan.id, walletUsedInr, invoiceNumber);
        const paymentId = Number(payRes.lastInsertRowid);

        db.prepare(`UPDATE users SET wallet_balance = MAX(0, wallet_balance - ?) WHERE id = ?`).run(
          walletUsedInr,
          session.user.id
        );
        db.prepare(
          `INSERT INTO wallet_transactions (user_id, type, amount, source, description, reference_id, status)
           VALUES (?, 'debit', ?, 'subscription_payment', ?, ?, 'completed')`
        ).run(
          session.user.id,
          walletUsedInr,
          `Paid for ${plan.name} subscription using Wallet Balance`,
          paymentId
        );

        db.prepare(`UPDATE user_subscriptions SET status = 'expired' WHERE user_id = ? AND status = 'active'`).run(
          session.user.id
        );
        db.prepare(
          `INSERT INTO user_subscriptions (user_id, plan_id, payment_id, status, starts_at, ends_at)
           VALUES (?, ?, ?, 'active', ?, ?)`
        ).run(session.user.id, plan.id, paymentId, startDate.toISOString(), endDate.toISOString());

        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }

      await syncDbToS3();
      return NextResponse.json({
        walletPaidFull: true,
        status: "paid",
        orderId,
        invoiceNumber,
        startsAt: startDate.toISOString(),
        endsAt: endDate.toISOString(),
        plan,
        walletUsedInr,
        amountInr: 0,
        message: `${plan.name} activated using your Wallet Balance!`,
      });
    }

    const orderId = `ORD_RAW_${Date.now()}_${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    let razorpayOrder: { id: string; amount: number; currency: string } | null = null;
    if (isRazorpayConfigured()) {
      try {
        razorpayOrder = await createRazorpayOrder({
          amountInr,
          receipt: orderId,
          notes: {
            planName: plan.name,
            userId: String(session.user.id),
            userMobile: session.user.mobile,
            walletUsedInr: String(walletUsedInr),
          },
        });
      } catch (rzpErr) {
        console.error("Razorpay order creation fallback:", rzpErr);
      }
    }

    db.prepare(
      `INSERT INTO payments (order_id, user_id, plan_id, amount_inr, wallet_used_inr, gst_amount_inr, status, payment_method)
       VALUES (?, ?, ?, ?, ?, ?, 'created', ?)`
    ).run(orderId, session.user.id, plan.id, amountInr, walletUsedInr, gstAmountInr, body.paymentMethod || "Razorpay / UPI / Card");
    await syncDbToS3();

    const orderToken = signPaymentOrderToken(orderId, session.user.id, plan.id, amountInr);

    return NextResponse.json({
      orderId,
      orderToken,
      plan,
      amountInr,
      walletUsedInr,
      gstAmountInr,
      baseAmountInr: amountInr - gstAmountInr,
      razorpayOrderId: razorpayOrder?.id || null,
      razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || null,
      gateway: razorpayOrder ? "razorpay" : "native",
    });
  } catch {
    return NextResponse.json({ error: "Unable to create payment order." }, { status: 500 });
  }
}

