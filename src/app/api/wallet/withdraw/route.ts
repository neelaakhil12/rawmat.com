import { NextResponse } from "next/server";
import { getDb, syncDbFromS3, syncDbToS3 } from "@/lib/db";
import { getCmsMap, getCurrentSession } from "@/lib/data";

export async function POST(req: Request) {
  await syncDbFromS3(true);
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      amount?: number;
      bankAccountName?: string;
      bankAccountNumber?: string;
      ifscCode?: string;
      bankName?: string;
      upiId?: string;
      qrCodeUrl?: string;
    };

    const amount = Number(body.amount || 0);
    const bankAccountName = (body.bankAccountName || "").trim();
    const bankAccountNumber = (body.bankAccountNumber || "").trim();
    const ifscCode = (body.ifscCode || "").trim().toUpperCase();
    const bankName = (body.bankName || "").trim();
    const upiId = (body.upiId || "").trim();
    const qrCodeUrl = (body.qrCodeUrl || "").trim();

    const { contactSettings } = getCmsMap();
    const minWithdrawAmount = Number(contactSettings.minWithdrawAmount ?? 100);

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Enter a valid withdrawal amount." }, { status: 400 });
    }
    if (amount < minWithdrawAmount) {
      return NextResponse.json(
        { error: `Minimum withdrawal amount is ₹${minWithdrawAmount.toLocaleString("en-IN")}.` },
        { status: 400 }
      );
    }

    const db = getDb();
    const userRow = db
      .prepare(`SELECT wallet_balance FROM users WHERE id = ?`)
      .get(session.user.id) as { wallet_balance?: number } | undefined;
    const walletBalance = Number(userRow?.wallet_balance || 0);

    const pendingRow = db
      .prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM withdrawal_requests WHERE user_id = ? AND status = 'pending'`)
      .get(session.user.id) as { total: number } | undefined;
    const pendingAmount = Number(pendingRow?.total || 0);
    const availableToWithdraw = Math.max(0, walletBalance - pendingAmount);

    if (amount > availableToWithdraw) {
      return NextResponse.json(
        {
          error:
            pendingAmount > 0
              ? `Insufficient available balance. ₹${pendingAmount.toLocaleString("en-IN")} is already in pending withdrawal.`
              : `Insufficient wallet balance. Available balance is ₹${walletBalance.toLocaleString("en-IN")}.`,
        },
        { status: 400 }
      );
    }

    if ((!bankAccountNumber || !ifscCode || !bankAccountName) && !upiId && !qrCodeUrl) {
      return NextResponse.json(
        { error: "Please provide Bank Details (Account Name, Number, IFSC) or UPI / Payment QR Code." },
        { status: 400 }
      );
    }

    const res = db
      .prepare(
        `INSERT INTO withdrawal_requests (
           user_id, amount, bank_account_name, bank_account_number, ifsc_code, bank_name, upi_id, qr_code_url, status
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
      )
      .run(session.user.id, amount, bankAccountName, bankAccountNumber, ifscCode, bankName, upiId, qrCodeUrl);

    db.prepare(
      `INSERT INTO audit_logs (user_id, user_email, action, entity_type, entity_id, details)
       VALUES (?, ?, 'Wallet Withdrawal Requested', 'withdrawal_request', ?, ?)`
    ).run(
      session.user.id,
      session.user.email,
      Number(res.lastInsertRowid),
      `Requested withdrawal of ₹${amount.toLocaleString("en-IN")}`
    );

    await syncDbToS3();

    return NextResponse.json(
      {
        success: true,
        withdrawalId: Number(res.lastInsertRowid),
        message: "Withdrawal request submitted! Admin will verify and upload the payment receipt shortly.",
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error("Withdrawal request error:", err);
    return NextResponse.json({ error: "Failed to submit withdrawal request." }, { status: 500 });
  }
}
