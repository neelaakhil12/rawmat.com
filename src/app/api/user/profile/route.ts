import { NextResponse } from "next/server";
import { getDb, markLocalDbWrite, syncDbFromS3, syncDbToS3 } from "@/lib/db";
import { getCurrentSession } from "@/lib/data";

export async function PATCH(req: Request) {
  try {
    await syncDbFromS3(true);
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = (await req.json()) as {
      name?: string;
      email?: string;
      mobile?: string;
      whatsapp?: string;
    };

    const name = (body.name || "").trim();
    const email = (body.email || "").trim().toLowerCase();
    const mobile = (body.mobile || "").replace(/\D/g, "").slice(-10);
    const whatsapp = (body.whatsapp || "").replace(/\D/g, "");

    if (!name || !email || mobile.length !== 10) {
      return NextResponse.json(
        { error: "Please enter a valid name, email address, and 10-digit mobile number." },
        { status: 400 }
      );
    }

    const db = getDb();

    const duplicate = db
      .prepare(
        `SELECT id FROM users WHERE (LOWER(email) = ? OR mobile = ?) AND id != ? LIMIT 1`
      )
      .get(email, mobile, session.user.id) as { id: number } | undefined;

    if (duplicate) {
      return NextResponse.json(
        { error: "Another account already uses this email or mobile number." },
        { status: 409 }
      );
    }

    const finalWhatsapp = whatsapp || `91${mobile}`;

    db.prepare(
      `UPDATE users SET name = ?, email = ?, mobile = ?, whatsapp = ? WHERE id = ?`
    ).run(name, email, mobile, finalWhatsapp, session.user.id);

    markLocalDbWrite();
    await syncDbToS3();

    return NextResponse.json({
      success: true,
      user: {
        ...session.user,
        name,
        email,
        mobile,
        whatsapp: finalWhatsapp,
      },
    });
  } catch (err) {
    console.error("Update user profile error:", err);
    return NextResponse.json({ error: "Failed to update profile." }, { status: 500 });
  }
}
