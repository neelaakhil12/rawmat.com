import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, syncDbFromS3, syncDbToS3 } from "@/lib/db";
import { ensureSeeded } from "@/lib/seed";
import { hashPassword, sanitizeUser, setSessionCookie } from "@/lib/auth";
import { sendWelcomeRegistrationEmail } from "@/lib/email";

export async function POST(req: Request) {
  try {
    await syncDbFromS3(true);
    ensureSeeded();
    const body = (await req.json()) as {
      name?: string;
      email?: string;
      mobile?: string;
      whatsapp?: string;
      password?: string;
      referralCode?: string;
    };

    const name = (body.name || "").trim();
    const email = (body.email || "").trim().toLowerCase();
    const mobile = (body.mobile || "").replace(/\D/g, "").slice(-10);
    const whatsapp = (body.whatsapp || mobile).replace(/\D/g, "");
    const password = body.password || "";
    const incomingReferralCode = (body.referralCode || "").trim().toUpperCase();

    if (!name || !email || mobile.length !== 10 || password.length < 6) {
      return NextResponse.json(
        { error: "Provide valid name, email, 10-digit mobile number, and password (min 6 chars)." },
        { status: 400 }
      );
    }

    const db = getDb();
    const existingEmail = db
      .prepare(`SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1`)
      .get(email);
    if (existingEmail) {
      return NextResponse.json(
        { error: "An account with this email address already exists. Please Sign In instead." },
        { status: 409 }
      );
    }

    const existingMobile = db
      .prepare(`SELECT id FROM users WHERE mobile = ? LIMIT 1`)
      .get(mobile);
    if (existingMobile) {
      return NextResponse.json(
        { error: "This mobile number is already registered with another account. Please use a different mobile number or Sign In." },
        { status: 409 }
      );
    }

    let referredByUserId: number | null = null;
    if (incomingReferralCode) {
      const referrerRow = db
        .prepare(`SELECT id FROM users WHERE UPPER(referral_code) = ? LIMIT 1`)
        .get(incomingReferralCode) as { id: number } | undefined;
      if (referrerRow) {
        referredByUserId = referrerRow.id;
      }
    }

    const ownReferralCode = `RAW-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

    const result = db
      .prepare(
        `INSERT INTO users (name, email, mobile, whatsapp, password_hash, role, status, referral_code, referred_by_user_id)
         VALUES (?, ?, ?, ?, ?, 'customer', 'active', ?, ?)`
      )
      .run(
        name,
        email,
        mobile,
        whatsapp || `91${mobile}`,
        hashPassword(password),
        ownReferralCode,
        referredByUserId
      );

    const userRow = db
      .prepare(`SELECT id, name, email, mobile, whatsapp, role, status, created_at FROM users WHERE id = ?`)
      .get(result.lastInsertRowid) as Record<string, unknown>;

    const user = sanitizeUser(userRow);
    await syncDbToS3();
    await setSessionCookie(user.id, user.role);

    // Send real confirmation welcome email
    sendWelcomeRegistrationEmail(email, name).catch((err) => {
      console.warn("sendWelcomeRegistrationEmail async error:", err);
    });

    return NextResponse.json({ success: true, user }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Registration failed. Please try again." }, { status: 500 });
  }
}

