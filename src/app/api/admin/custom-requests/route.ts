import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getDb, syncDbFromS3, syncDbToS3 } from "@/lib/db";
import { requireRole } from "@/lib/data";

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || `custom-${Date.now()}`;
}

export async function POST(req: Request) {
  try {
    await syncDbFromS3(true);
    const session = await requireRole(["admin"]);
    if (!session) {
      return NextResponse.json({ error: "Admin access required." }, { status: 403 });
    }

    const body = (await req.json()) as {
      requestId?: number;
      action?: "approve" | "reject";
      categoryType?: "product" | "machinery" | "service";
      adminNote?: string;
    };

    const requestId = Number(body.requestId || 0);
    const action = body.action;
    if (!requestId || (action !== "approve" && action !== "reject")) {
      return NextResponse.json({ error: "Valid requestId and action (approve/reject) are required." }, { status: 400 });
    }

    const db = getDb();
    const row = db
      .prepare(`SELECT * FROM custom_category_requests WHERE id = ?`)
      .get(requestId) as
      | {
          id: number;
          vendor_id: number;
          user_id: number;
          request_kind: "category" | "subcategory";
          category_type: "product" | "machinery" | "service";
          parent_category_slug: string;
          requested_name: string;
          status: string;
        }
      | undefined;

    if (!row) {
      return NextResponse.json({ error: "Custom category request not found." }, { status: 404 });
    }

    const adminNote = (body.adminNote || "").trim();

    if (action === "reject") {
      db.prepare(
        `UPDATE custom_category_requests
         SET status = 'rejected', admin_note = ?, reviewed_at = datetime('now')
         WHERE id = ?`
      ).run(adminNote, requestId);

      await syncDbToS3();
      revalidatePath("/", "layout");
      return NextResponse.json({ success: true, status: "rejected" });
    }

    // Approve: create Category or Subcategory and attach to vendor
    const resolvedType = body.categoryType || row.category_type || "product";
    const vendor = db.prepare(`SELECT * FROM vendors WHERE id = ?`).get(row.vendor_id) as
      | { id: number; selected_categories?: string; selected_subcategories?: string }
      | undefined;

    let createdCatSlug = row.parent_category_slug || "";
    let createdSubSlug = "";

    if (row.request_kind === "category") {
      let catSlug = toSlug(row.requested_name);
      const existingBySlug = db.prepare(`SELECT id, slug FROM categories WHERE slug = ?`).get(catSlug) as
        | { id: number; slug: string }
        | undefined;
      if (!existingBySlug) {
        const defaultImg =
          resolvedType === "machinery"
            ? "/images/cat-machineries.png"
            : resolvedType === "service"
              ? "/images/cat-services.png"
              : "/images/cat-products.png";
        db.prepare(
          `INSERT INTO categories (name, slug, type, description, image_url, is_active, sort_order)
           VALUES (?, ?, ?, ?, ?, 1, 99)`
        ).run(row.requested_name, catSlug, resolvedType, `${row.requested_name} industrial catalog`, defaultImg);
      }
      createdCatSlug = catSlug;

      if (vendor) {
        let selCats: string[] = [];
        try {
          selCats = JSON.parse(vendor.selected_categories || "[]");
          if (!Array.isArray(selCats)) selCats = [];
        } catch {
          selCats = [];
        }
        if (!selCats.includes(catSlug)) {
          selCats.push(catSlug);
          db.prepare(`UPDATE vendors SET selected_categories = ? WHERE id = ?`).run(
            JSON.stringify(selCats),
            vendor.id
          );
        }
      }
    } else {
      // Subcategory request
      let parentCat = row.parent_category_slug
        ? (db.prepare(`SELECT id, slug, type FROM categories WHERE slug = ?`).get(row.parent_category_slug) as
            | { id: number; slug: string; type: string }
            | undefined)
        : undefined;
      if (!parentCat) {
        parentCat = db
          .prepare(`SELECT id, slug, type FROM categories WHERE type = ? ORDER BY id ASC LIMIT 1`)
          .get(resolvedType) as { id: number; slug: string; type: string } | undefined;
      }

      if (parentCat) {
        createdCatSlug = parentCat.slug;
        let subSlug = toSlug(row.requested_name);
        const existingSub = db
          .prepare(`SELECT id, slug FROM subcategories WHERE slug = ? AND category_id = ?`)
          .get(subSlug, parentCat.id) as { id: number; slug: string } | undefined;

        if (!existingSub) {
          const slugCollision = db.prepare(`SELECT id FROM subcategories WHERE slug = ?`).get(subSlug);
          if (slugCollision) subSlug = `${subSlug}-${parentCat.id}`;
          db.prepare(`INSERT INTO subcategories (category_id, name, slug) VALUES (?, ?, ?)`).run(
            parentCat.id,
            row.requested_name,
            subSlug
          );
        }
        createdSubSlug = subSlug;

        if (vendor) {
          let selCats: string[] = [];
          let selSubs: string[] = [];
          try {
            selCats = JSON.parse(vendor.selected_categories || "[]");
            if (!Array.isArray(selCats)) selCats = [];
          } catch {
            selCats = [];
          }
          try {
            selSubs = JSON.parse(vendor.selected_subcategories || "[]");
            if (!Array.isArray(selSubs)) selSubs = [];
          } catch {
            selSubs = [];
          }
          if (!selCats.includes(parentCat.slug)) selCats.push(parentCat.slug);
          if (!selSubs.includes(subSlug)) selSubs.push(subSlug);
          db.prepare(`UPDATE vendors SET selected_categories = ?, selected_subcategories = ? WHERE id = ?`).run(
            JSON.stringify(selCats),
            JSON.stringify(selSubs),
            vendor.id
          );
        }
      }
    }

    db.prepare(
      `UPDATE custom_category_requests
       SET status = 'approved', category_type = ?, created_category_slug = ?, created_subcategory_slug = ?, admin_note = ?, reviewed_at = datetime('now')
       WHERE id = ?`
    ).run(resolvedType, createdCatSlug, createdSubSlug, adminNote, requestId);

    await syncDbToS3();
    revalidatePath("/", "layout");

    return NextResponse.json({
      success: true,
      status: "approved",
      createdCategorySlug: createdCatSlug,
      createdSubcategorySlug: createdSubSlug,
    });
  } catch (err) {
    console.error("Custom category request review error:", err);
    return NextResponse.json({ error: "Failed to review custom category request." }, { status: 500 });
  }
}
