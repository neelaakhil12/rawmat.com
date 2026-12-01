import { NextResponse } from "next/server";
import { getDb, syncDbFromS3, syncDbToS3 } from "@/lib/db";
import { generateReferralCode, getCmsMap, getCurrentSession } from "@/lib/data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  await syncDbFromS3(true);
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Please login to view your referral wallet." }, { status: 401 });
  }

  const db = getDb();
  let referralCode = session.user.referral_code || "";
  if (!referralCode) {
    referralCode = generateReferralCode(session.user.id, session.user.name);
    db.prepare(`UPDATE users SET referral_code = ? WHERE id = ?`).run(referralCode, session.user.id);
    await syncDbToS3();
  }

  const userRow = db
    .prepare(`SELECT wallet_balance FROM users WHERE id = ?`)
    .get(session.user.id) as { wallet_balance?: number } | undefined;
  const walletBalance = Number(userRow?.wallet_balance || 0);

  const transactions = db
    .prepare(
      `SELECT id, type, amount, source, description, reference_id, receipt_url, status, created_at
       FROM wallet_transactions
       WHERE user_id = ?
       ORDER BY id DESC LIMIT 100`
    )
    .all(session.user.id);

  const withdrawals = db
    .prepare(
      `SELECT id, amount, bank_account_name, bank_account_number, ifsc_code, bank_name, upi_id,
              qr_code_url, status, admin_receipt_url, admin_note, processed_at, created_at
       FROM withdrawal_requests
       WHERE user_id = ?
       ORDER BY id DESC LIMIT 50`
    )
    .all(session.user.id);

  const referredSellers = db
    .prepare(
      `SELECT u.id, u.name, u.created_at, v.business_name, v.city,
              (SELECT sp.name FROM user_subscriptions us JOIN subscription_plans sp ON sp.id = us.plan_id
               WHERE us.user_id = u.id AND us.status = 'active' AND sp.price_inr > 0
               ORDER BY us.id DESC LIMIT 1) as active_paid_plan
       FROM users u
       LEFT JOIN vendors v ON v.user_id = u.id
       WHERE u.referred_by_user_id = ?
       ORDER BY u.id DESC LIMIT 100`
    )
    .all(session.user.id);

  const pendingWithdrawalsSumRow = db
    .prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM withdrawal_requests WHERE user_id = ? AND status = 'pending'`)
    .get(session.user.id) as { total: number } | undefined;

  const { contactSettings } = getCmsMap();
  const minWithdrawAmount = Number(contactSettings.minWithdrawAmount ?? 100);
  const referralRewardPercent = Number(contactSettings.referralRewardPercent ?? 10);

  return NextResponse.json({
    referralCode,
    walletBalance,
    pendingWithdrawalAmount: Number(pendingWithdrawalsSumRow?.total || 0),
    minWithdrawAmount,
    referralRewardPercent,
    referralRewardRule: contactSettings.referralRewardRule,
    transactions,
    withdrawals,
    referredSellers,
  });
}
