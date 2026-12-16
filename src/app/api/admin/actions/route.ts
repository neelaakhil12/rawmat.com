import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getDb, syncDbFromS3, syncDbToS3 } from "@/lib/db";
import { requireRole } from "@/lib/data";
import { dispatchWhatsAppOpportunity } from "@/lib/whatsapp";
import type { RequirementRecord } from "@/lib/types";

export async function PATCH(req: Request) {
  const session = await requireRole(["admin"]);
  if (!session) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

  const body = (await req.json()) as {
    action?: string;
    id?: number;
    status?: string;
    rewardNote?: string;
    receiptUrl?: string;
    adminNote?: string;
    name?: string;
    businessName?: string;
    mobile?: string;
    whatsapp?: string;
    email?: string;
    categoryType?: "product" | "machinery" | "service";
    categorySlug?: string;
    title?: string;
    quantity?: string;
    location?: string;
    description?: string;
  };

  try {
    await syncDbFromS3(true);
    const db = getDb();

    if (body.action === "user_status" && body.id && body.status) {
      db.prepare(`UPDATE users SET status = ? WHERE id = ? AND role != 'admin'`).run(body.status, body.id);
      await syncDbToS3();
      revalidatePath("/", "layout");
      return NextResponse.json({ success: true });
    }

    if (body.action === "user_delete" && body.id) {
      const targetUser = db.prepare(`SELECT * FROM users WHERE id = ?`).get(body.id) as
        | { id: number; name: string; email: string; role: string }
        | undefined;
      if (!targetUser) {
        return NextResponse.json({ error: "User not found." }, { status: 404 });
      }
      if (targetUser.role === "admin") {
        return NextResponse.json({ error: "Admin accounts cannot be deleted." }, { status: 403 });
      }

      db.exec("BEGIN");
      try {
        // 1. If user is a vendor, remove all vendor-related records
        const vendor = db.prepare(`SELECT id, business_name FROM vendors WHERE user_id = ?`).get(targetUser.id) as
          | { id: number; business_name: string }
          | undefined;
        if (vendor) {
          db.prepare(`DELETE FROM vendor_catalog_selections WHERE vendor_id = ?`).run(vendor.id);
          db.prepare(`DELETE FROM listings WHERE vendor_id = ?`).run(vendor.id);
          db.prepare(`DELETE FROM whatsapp_notifications WHERE vendor_id = ?`).run(vendor.id);
          db.prepare(`DELETE FROM enquiries WHERE vendor_id = ?`).run(vendor.id);
          db.prepare(`DELETE FROM vendors WHERE id = ?`).run(vendor.id);
        }

        // 2. Remove user's saved listings, subscriptions, forms, payments
        db.prepare(`DELETE FROM saved_listings WHERE user_id = ?`).run(targetUser.id);
        db.prepare(`DELETE FROM user_subscriptions WHERE user_id = ?`).run(targetUser.id);
        db.prepare(`DELETE FROM subscription_forms WHERE user_id = ?`).run(targetUser.id);
        db.prepare(`DELETE FROM payments WHERE user_id = ?`).run(targetUser.id);

        // 3. Clean up requirements & enquiries submitted by this user
        db.prepare(`DELETE FROM requirements WHERE user_id = ?`).run(targetUser.id);
        db.prepare(`DELETE FROM enquiries WHERE user_id = ?`).run(targetUser.id);

        // 4. Delete the user
        db.prepare(`DELETE FROM users WHERE id = ? AND role != 'admin'`).run(targetUser.id);

        // 5. Audit Log
        db.prepare(`
          INSERT INTO audit_logs (
            user_id, user_email, action, entity_type, entity_id,
            target_user_id, admin_id, details
          ) VALUES (?, ?, 'User Deleted', 'user', ?, ?, ?, ?)
        `).run(
          session.user.id,
          session.user.email,
          targetUser.id,
          targetUser.id,
          session.user.id,
          `User: ${targetUser.name} (${targetUser.email}, Role: ${targetUser.role}) permanently deleted by Admin #${session.user.id}`
        );

        db.exec("COMMIT");
      } catch (txErr) {
        db.exec("ROLLBACK");
        throw txErr;
      }

      await syncDbToS3();
      revalidatePath("/", "layout");
      return NextResponse.json({ success: true, message: `User "${targetUser.name}" has been permanently deleted.` });
    }

    if (body.action === "requirement_create") {
      const name = (body.name || "RAMART Admin").trim();
      const mobile = (body.mobile || "7382177653").replace(/\D/g, "").slice(-10) || "7382177653";
      const whatsapp = (body.whatsapp || mobile).replace(/\D/g, "") || `91${mobile}`;
      const title = (body.title || "").trim();
      const categorySlug = (body.categorySlug || "rubber").trim();
      if (!title) {
        return NextResponse.json({ error: "Requirement title is required." }, { status: 400 });
      }
      const res = db
        .prepare(
          `INSERT INTO requirements (
            user_id, name, business_name, mobile, whatsapp, email,
            category_type, category_slug, title, quantity, location,
            description, attachment_url, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'open')`
        )
        .run(
          session.user.id,
          name,
          (body.businessName || "RAMART Desk").trim(),
          mobile,
          whatsapp,
          (body.email || "").trim(),
          body.categoryType || "product",
          categorySlug,
          title,
          (body.quantity || "").trim(),
          (body.location || "Pan India").trim(),
          (body.description || "").trim()
        );
      await syncDbToS3();
      revalidatePath("/", "layout");
      return NextResponse.json({ success: true, id: Number(res.lastInsertRowid) }, { status: 201 });
    }

    if (body.action === "requirement_delete" && body.id) {
      db.prepare(`DELETE FROM requirements WHERE id = ?`).run(body.id);
      await syncDbToS3();
      revalidatePath("/", "layout");
      return NextResponse.json({ success: true });
    }

    if (body.action === "requirement_status" && body.id && body.status) {
      db.prepare(`UPDATE requirements SET status = ? WHERE id = ?`).run(body.status, body.id);
      await syncDbToS3();
      revalidatePath("/", "layout");
      return NextResponse.json({ success: true });
    }

    if (body.action === "requirement_dispatch_whatsapp" && body.id) {
      const reqRow = db.prepare(`SELECT * FROM requirements WHERE id = ?`).get(body.id) as
        | RequirementRecord
        | undefined;
      if (!reqRow) return NextResponse.json({ error: "Requirement not found." }, { status: 404 });
      const result = dispatchWhatsAppOpportunity(reqRow);
      await syncDbToS3();
      return NextResponse.json({ success: true, ...result });
    }

    if (body.action === "enquiry_status" && body.id && body.status) {
      db.prepare(`UPDATE enquiries SET status = ? WHERE id = ?`).run(body.status, body.id);
      await syncDbToS3();
      revalidatePath("/", "layout");
      return NextResponse.json({ success: true });
    }

    if (body.action === "referral_update" && body.id) {
      db.prepare(`UPDATE referrals SET status = COALESCE(?, status), reward_note = COALESCE(?, reward_note) WHERE id = ?`).run(
        body.status ?? null,
        body.rewardNote ?? null,
        body.id
      );
      await syncDbToS3();
      revalidatePath("/", "layout");
      return NextResponse.json({ success: true });
    }

    if (body.action === "referral_chain_delete" && body.id) {
      db.prepare(`UPDATE users SET referred_by_user_id = NULL, referred_by_code = '' WHERE id = ?`).run(body.id);
      await syncDbToS3();
      revalidatePath("/", "layout");
      return NextResponse.json({ success: true, message: "Referral record permanently deleted." });
    }

    if (body.action === "referral_chain_clear_all") {
      db.prepare(
        `UPDATE users SET referred_by_user_id = NULL, referred_by_code = '' WHERE referred_by_user_id IS NOT NULL OR (referred_by_code IS NOT NULL AND referred_by_code != '')`
      ).run();
      db.prepare(`DELETE FROM referrals`).run();
      await syncDbToS3();
      revalidatePath("/", "layout");
      return NextResponse.json({ success: true, message: "All promote & referral data permanently deleted." });
    }

    if (body.action === "withdrawal_approve" && body.id) {
      const wd = db
        .prepare(`SELECT * FROM withdrawal_requests WHERE id = ?`)
        .get(body.id) as
        | { id: number; user_id: number; amount: number; status: string }
        | undefined;
      if (!wd) return NextResponse.json({ error: "Withdrawal request not found." }, { status: 404 });
      if (wd.status === "paid") {
        return NextResponse.json({ error: "Withdrawal request already marked as paid." }, { status: 400 });
      }
      const receiptUrl = (body.receiptUrl || "").trim();
      const adminNote = (body.adminNote || "").trim();
      if (!receiptUrl) {
        return NextResponse.json({ error: "Please upload the payment receipt before marking paid." }, { status: 400 });
      }

      db.exec("BEGIN TRANSACTION");
      try {
        db.prepare(
          `UPDATE withdrawal_requests
           SET status = 'paid', admin_receipt_url = ?, admin_note = ?, processed_at = datetime('now')
           WHERE id = ?`
        ).run(receiptUrl, adminNote, wd.id);

        db.prepare(`UPDATE users SET wallet_balance = MAX(0, wallet_balance - ?) WHERE id = ?`).run(
          wd.amount,
          wd.user_id
        );

        db.prepare(
          `INSERT INTO wallet_transactions (user_id, type, amount, source, description, reference_id, receipt_url, status)
           VALUES (?, 'debit', ?, 'withdrawal', ?, ?, ?, 'completed')`
        ).run(
          wd.user_id,
          wd.amount,
          `Bank / UPI Withdrawal Paid (Request #${wd.id})`,
          wd.id,
          receiptUrl
        );

        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }

      await syncDbToS3();
      revalidatePath("/", "layout");
      return NextResponse.json({ success: true, message: "Withdrawal marked paid & debited from user wallet!" });
    }

    if (body.action === "withdrawal_reject" && body.id) {
      db.prepare(
        `UPDATE withdrawal_requests SET status = 'rejected', admin_note = ?, processed_at = datetime('now') WHERE id = ?`
      ).run((body.adminNote || "Rejected by admin").trim(), body.id);
      await syncDbToS3();
      revalidatePath("/", "layout");
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Unknown admin action." }, { status: 400 });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to execute action.";
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}

