import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getDb, syncDbFromS3, syncDbToS3 } from "@/lib/db";
import { requireRole, slugify } from "@/lib/data";

export async function POST(req: Request) {
  const session = await requireRole(["admin"]);
  if (!session) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

  try {
    await syncDbFromS3(true);
    const body = (await req.json()) as {
      name?: string;
      user_type?: "buyer" | "seller" | "all";
      price_inr?: number;
      duration_months?: number;
      bonus_months?: number;
      listing_allowance?: number;
      badge_text?: string;
      highlight_text?: string;
      features?: string[];
      is_active?: boolean;
    };

    const name = (body.name || "").trim();
    if (!name) {
      return NextResponse.json({ error: "Plan name is required." }, { status: 400 });
    }

    const userType = body.user_type || "all";
    const priceInr = Math.max(0, Number(body.price_inr ?? 0));
    const durationMonths = Math.max(1, Number(body.duration_months ?? 1));
    const bonusMonths = Math.max(0, Number(body.bonus_months ?? 0));
    const listingAllowance = userType === "buyer" ? 0 : Number(body.listing_allowance ?? 10);
    const badgeText = (body.badge_text || (userType === "buyer" ? "Buyer Plan" : "Seller Plan")).trim();
    const highlightText = (body.highlight_text || `${durationMonths} Months Access`).trim();
    const features = Array.isArray(body.features) ? body.features.filter(Boolean) : [];
    const isActive = body.is_active === false ? 0 : 1;

    const db = getDb();
    const baseSlug = `${userType === "buyer" ? "buyer-" : ""}${slugify(name)}`;
    const existing = db.prepare(`SELECT id FROM subscription_plans WHERE slug = ?`).get(baseSlug);
    const slug = existing ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    const maxSortRow = db.prepare(`SELECT COALESCE(MAX(sort_order), 0) as m FROM subscription_plans`).get() as {
      m: number;
    };

    const res = db
      .prepare(
        `INSERT INTO subscription_plans (
           name, slug, duration_months, bonus_months, price_inr, gst_included,
           badge_text, highlight_text, features, is_active, sort_order, listing_allowance, user_type
         ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        name,
        slug,
        durationMonths,
        bonusMonths,
        priceInr,
        badgeText,
        highlightText,
        JSON.stringify(features),
        isActive,
        Number(maxSortRow?.m || 0) + 1,
        listingAllowance,
        userType
      );

    await syncDbToS3();
    revalidatePath("/", "layout");
    return NextResponse.json({ success: true, id: Number(res.lastInsertRowid) }, { status: 201 });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to create subscription plan.";
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const session = await requireRole(["admin"]);
  if (!session) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

  const body = (await req.json()) as {
    id?: number;
    name?: string;
    user_type?: "buyer" | "seller" | "all";
    price_inr?: number;
    duration_months?: number;
    bonus_months?: number;
    listing_allowance?: number;
    badge_text?: string;
    highlight_text?: string;
    features?: string[];
    is_active?: boolean;
  };

  if (!body.id) return NextResponse.json({ error: "Plan ID required." }, { status: 400 });

  try {
    await syncDbFromS3(true);
    const db = getDb();
    db.prepare(
      `UPDATE subscription_plans SET
        name = COALESCE(?, name),
        user_type = COALESCE(?, user_type),
        price_inr = COALESCE(?, price_inr),
        duration_months = COALESCE(?, duration_months),
        bonus_months = COALESCE(?, bonus_months),
        listing_allowance = COALESCE(?, listing_allowance),
        badge_text = COALESCE(?, badge_text),
        highlight_text = COALESCE(?, highlight_text),
        features = COALESCE(?, features),
        is_active = COALESCE(?, is_active)
      WHERE id = ?`
    ).run(
      body.name ?? null,
      body.user_type ?? null,
      body.price_inr ?? null,
      body.duration_months ?? null,
      body.bonus_months ?? null,
      body.listing_allowance ?? null,
      body.badge_text ?? null,
      body.highlight_text ?? null,
      body.features ? JSON.stringify(body.features) : null,
      typeof body.is_active === "boolean" ? (body.is_active ? 1 : 0) : null,
      body.id
    );

    await syncDbToS3();
    revalidatePath("/", "layout");
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to update subscription plan.";
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const session = await requireRole(["admin"]);
  if (!session) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "Plan ID required." }, { status: 400 });

  try {
    await syncDbFromS3(true);
    const db = getDb();
    try {
      db.prepare(`DELETE FROM subscription_plans WHERE id = ?`).run(id);
    } catch {
      // If referenced by past payments/subscriptions, deactivate so it's hidden everywhere
      db.prepare(`UPDATE subscription_plans SET is_active = 0 WHERE id = ?`).run(id);
    }

    await syncDbToS3();
    revalidatePath("/", "layout");
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Failed to delete subscription plan.";
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}
