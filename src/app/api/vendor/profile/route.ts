import { NextResponse } from "next/server";
import { getDb, syncDbFromS3, syncDbToS3 } from "@/lib/db";
import { requireRole } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET() {
  await syncDbFromS3(true);
  const session = await requireRole(["vendor"]);
  if (!session || !session.vendor) {
    return NextResponse.json({ error: "Vendor authentication required." }, { status: 401 });
  }

  const db = getDb();
  const enquiries = db
    .prepare(
      `SELECT e.*, l.title as listing_title
       FROM enquiries e
       LEFT JOIN listings l ON l.id = e.listing_id
       WHERE e.vendor_id = ?
       ORDER BY e.id DESC LIMIT 50`
    )
    .all(session.vendor.id);

  const notifications = db
    .prepare(
      `SELECT wn.*, r.title as requirement_title, r.quantity, r.location, r.mobile as buyer_mobile, r.whatsapp as buyer_whatsapp
       FROM whatsapp_notifications wn
       LEFT JOIN requirements r ON r.id = wn.requirement_id
       WHERE wn.vendor_id = ?
       ORDER BY wn.id DESC LIMIT 50`
    )
    .all(session.vendor.id);

  const requirements = db
    .prepare(`SELECT * FROM requirements ORDER BY id DESC LIMIT 30`)
    .all();

  const payments = db
    .prepare(
      `SELECT p.*, sp.name as plan_name, sp.duration_months, sp.bonus_months
       FROM payments p
       JOIN subscription_plans sp ON sp.id = p.plan_id
       WHERE p.user_id = ?
         AND (sp.user_type != 'buyer' AND sp.slug NOT LIKE 'buyer-%')
       ORDER BY p.id DESC`
    )
    .all(session.user.id);

  const activeSubscription = db
    .prepare(
      `SELECT us.id, us.plan_id, sp.name as plan_name, sp.price_inr, sp.listing_allowance,
              sp.duration_months, sp.bonus_months, us.starts_at, us.ends_at, us.status
       FROM user_subscriptions us
       JOIN subscription_plans sp ON sp.id = us.plan_id
       WHERE us.user_id = ?
         AND us.status = 'active'
         AND datetime(us.ends_at) > datetime('now')
         AND (sp.user_type != 'buyer' AND sp.slug NOT LIKE 'buyer-%')
       ORDER BY sp.price_inr DESC, us.id DESC LIMIT 1`
    )
    .get(session.user.id);

  const customCategoryRequests = db
    .prepare(
      `SELECT * FROM custom_category_requests
       WHERE vendor_id = ?
       ORDER BY id DESC`
    )
    .all(session.vendor.id);

  return NextResponse.json({
    vendor: session.vendor,
    enquiries,
    notifications,
    requirements,
    payments,
    activeSubscription: activeSubscription || null,
    customCategoryRequests,
  });
}

export async function PATCH(req: Request) {
  await syncDbFromS3(true);
  const session = await requireRole(["vendor"]);
  if (!session || !session.vendor) {
    return NextResponse.json({ error: "Vendor authentication required." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      whatsapp?: string;
      city?: string;
      state?: string;
      address?: string;
      description?: string;
      whatsapp_opt_in?: boolean;
      whatsapp_categories?: string[];
    };

    const db = getDb();
    db.prepare(
      `UPDATE vendors SET
        whatsapp = COALESCE(?, whatsapp),
        city = COALESCE(?, city),
        state = COALESCE(?, state),
        address = COALESCE(?, address),
        description = COALESCE(?, description),
        whatsapp_opt_in = COALESCE(?, whatsapp_opt_in),
        whatsapp_categories = COALESCE(?, whatsapp_categories)
      WHERE id = ?`
    ).run(
      body.whatsapp ?? null,
      body.city ?? null,
      body.state ?? null,
      body.address ?? null,
      body.description ?? null,
      typeof body.whatsapp_opt_in === "boolean" ? (body.whatsapp_opt_in ? 1 : 0) : null,
      body.whatsapp_categories ? JSON.stringify(body.whatsapp_categories) : null,
      session.vendor.id
    );

    await syncDbToS3();

    return NextResponse.json({ success: true, message: "Vendor profile & WhatsApp notification controls updated." });
  } catch {
    return NextResponse.json({ error: "Failed to update vendor profile." }, { status: 500 });
  }
}

