import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, syncDbFromS3, syncDbToS3 } from "@/lib/db";
import { getCmsMap, getCurrentSession } from "@/lib/data";
import { verifyPaymentOrderToken } from "@/lib/auth";
import { verifyRazorpaySignature } from "@/lib/razorpay";
import type { SubscriptionPlanRecord } from "@/lib/types";

export async function POST(req: Request) {
  const session = await getCurrentSession();
  if (!session) {
    await syncDbToS3();

    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    await syncDbFromS3(true);
    const body = (await req.json()) as {
      orderId?: string;
      orderToken?: string;
      outcome?: "paid" | "failed" | "pending" | "cancelled";
      paymentMethod?: string;
      failureReason?: string;
      razorpayPaymentId?: string;
      razorpayOrderId?: string;
      razorpaySignature?: string;
    };

    const orderId = (body.orderId || "").trim();
    const orderToken = (body.orderToken || "").trim();
    const outcome = body.outcome || "paid";

    if (!orderId || !orderToken) {
      await syncDbToS3();

    return NextResponse.json({ error: "Missing order verification details." }, { status: 400 });
    }

    const db = getDb();
    const payment = db
      .prepare(`SELECT * FROM payments WHERE order_id = ? AND user_id = ?`)
      .get(orderId, session.user.id) as
      | {
          id: number;
          order_id: string;
          user_id: number;
          plan_id: number;
          amount_inr: number;
          wallet_used_inr?: number;
          gst_amount_inr: number;
          status: string;
          invoice_number: string;
        }
      | undefined;

    if (!payment) {
      await syncDbToS3();

    return NextResponse.json({ error: "Payment order not found." }, { status: 404 });
    }

    // Duplicate payment protection
    if (payment.status === "paid") {
      await syncDbToS3();

    return NextResponse.json({
        success: true,
        duplicateProtected: true,
        status: "paid",
        invoiceNumber: payment.invoice_number,
        message: "Payment already verified and subscription activated.",
      });
    }

    // If Razorpay signature is sent, verify with Razorpay HMAC
    if (body.razorpaySignature && body.razorpayPaymentId && body.razorpayOrderId) {
      const isValidRzp = verifyRazorpaySignature({
        orderId: body.razorpayOrderId,
        paymentId: body.razorpayPaymentId,
        signature: body.razorpaySignature,
      });
      if (!isValidRzp) {
        await syncDbToS3();

    return NextResponse.json({ error: "Invalid Razorpay payment signature." }, { status: 403 });
      }
    } else {
      // Verify server-issued HMAC signature
      if (!verifyPaymentOrderToken(orderToken, payment.order_id, session.user.id, payment.plan_id, payment.amount_inr)) {
        await syncDbToS3();

    return NextResponse.json({ error: "Invalid payment verification signature." }, { status: 403 });
      }
    }

    if (outcome === "failed" || outcome === "cancelled" || outcome === "pending") {
      const reason =
        body.failureReason ||
        (outcome === "cancelled"
          ? "Cancelled by user during checkout"
          : outcome === "pending"
            ? "Awaiting bank / UPI confirmation"
            : "Payment declined by issuing bank");

      db.prepare(
        `UPDATE payments SET status = ?, failure_reason = ?, payment_method = COALESCE(?, payment_method) WHERE id = ?`
      ).run(outcome, reason, body.paymentMethod ?? null, payment.id);

      return NextResponse.json(
        {
          success: false,
          status: outcome,
          message: reason,
        },
        { status: outcome === "pending" ? 202 : 402 }
      );
    }

    const plan = db
      .prepare(`SELECT * FROM subscription_plans WHERE id = ?`)
      .get(payment.plan_id) as unknown as SubscriptionPlanRecord;

    const paymentGatewayId = body.razorpayPaymentId || `PAY_${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
    const invoiceNumber = `INV-RAW-${new Date().getFullYear()}-${String(payment.id).padStart(4, "0")}`;
    const totalMonths = plan.duration_months + plan.bonus_months;

    const startDate = new Date();
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + totalMonths);

    db.exec("BEGIN TRANSACTION");
    try {
      db.prepare(
        `UPDATE payments
         SET status = 'paid', payment_id = ?, signature = ?, invoice_number = ?,
             payment_method = COALESCE(?, payment_method), verified_at = datetime('now')
         WHERE id = ?`
      ).run(paymentGatewayId, orderToken, invoiceNumber, body.paymentMethod ?? null, payment.id);

      // Expire prior active subscriptions cleanly before activating new period
      db.prepare(`UPDATE user_subscriptions SET status = 'expired' WHERE user_id = ? AND status = 'active'`).run(
        session.user.id
      );

      db.prepare(
        `INSERT INTO user_subscriptions (user_id, plan_id, payment_id, status, starts_at, ends_at)
         VALUES (?, ?, ?, 'active', ?, ?)`
      ).run(session.user.id, plan.id, payment.id, startDate.toISOString(), endDate.toISOString());

      // Deduct wallet balance if wallet was used in this order
      const walletUsed = Number(payment.wallet_used_inr || 0);
      if (walletUsed > 0) {
        db.prepare(`UPDATE users SET wallet_balance = MAX(0, wallet_balance - ?) WHERE id = ?`).run(
          walletUsed,
          session.user.id
        );
        db.prepare(
          `INSERT INTO wallet_transactions (user_id, type, amount, source, description, reference_id, status)
           VALUES (?, 'debit', ?, 'subscription_payment', ?, ?, 'completed')`
        ).run(
          session.user.id,
          walletUsed,
          `Applied ₹${walletUsed} Wallet Balance toward ${plan.name}`,
          payment.id
        );
      }

      // Credit referral reward to referrer's Buyer Wallet ONLY if subscriber completed Seller Registration & purchased a Paid Seller Subscription
      const isSellerPlan = plan.user_type !== "buyer" && !String(plan.slug || "").startsWith("buyer-");
      if (payment.amount_inr > 0 && isSellerPlan) {
        const subUser = db
          .prepare(`SELECT referred_by_user_id FROM users WHERE id = ?`)
          .get(session.user.id) as { referred_by_user_id: number | null } | undefined;
        const completedSeller = db
          .prepare(`SELECT id FROM vendors WHERE user_id = ? LIMIT 1`)
          .get(session.user.id);

        if (completedSeller && subUser?.referred_by_user_id && subUser.referred_by_user_id !== session.user.id) {
          const alreadyRewarded = db
            .prepare(
              `SELECT id FROM wallet_transactions WHERE reference_id = ? AND source = 'referral_reward' LIMIT 1`
            )
            .get(payment.id);

          if (!alreadyRewarded) {
            const { contactSettings } = getCmsMap();
            const rewardAmount = Math.round(Number(contactSettings.referralRewardAmount ?? 50));
            if (rewardAmount > 0) {
              db.prepare(`UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?`).run(
                rewardAmount,
                subUser.referred_by_user_id
              );
              db.prepare(
                `INSERT INTO wallet_transactions (user_id, type, amount, source, description, reference_id, status)
                 VALUES (?, 'credit', ?, 'referral_reward', ?, ?, 'completed')`
              ).run(
                subUser.referred_by_user_id,
                rewardAmount,
                `Referral reward (₹${rewardAmount}) from ${session.user.name} (${plan.name})`,
                payment.id
              );
            }
          }
        }
      }

      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }

    await syncDbToS3();

    return NextResponse.json({
      success: true,
      status: "paid",
      paymentId: paymentGatewayId,
      invoiceNumber,
      startsAt: startDate.toISOString(),
      endsAt: endDate.toISOString(),
      planName: plan.name,
      message: `Subscription activated! GST Invoice ${invoiceNumber} generated.`,
    });
  } catch {
    await syncDbToS3();

    return NextResponse.json({ error: "Payment verification error." }, { status: 500 });
  }
}

