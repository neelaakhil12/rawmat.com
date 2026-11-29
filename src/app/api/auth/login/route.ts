import { NextResponse } from "next/server";
import { getDb, syncDbFromS3 } from "@/lib/db";
import { ensureSeeded } from "@/lib/seed";
import { sanitizeUser, setSessionCookie, verifyPassword } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    await syncDbFromS3(true);
    ensureSeeded();
    const body = (await req.json()) as {
      identifier?: string;
      password?: string;
      expectedRole?: "admin" | "vendor" | "customer";
    };

    const identifier = (body.identifier || "").trim().toLowerCase();
    const password = body.password || "";

    if (!identifier || !password) {
      return NextResponse.json({ error: "Email/mobile and password are required." }, { status: 400 });
    }

    const allowedAdminEmail = (process.env.ADMIN_SEED_EMAIL || "rawmatmart@gmail.com").trim().toLowerCase();
    if (body.expectedRole === "admin" && identifier !== allowedAdminEmail) {
      return NextResponse.json({ error: "Not an admin." }, { status: 403 });
    }

    const db = getDb();
    const row = db
      .prepare(
        `SELECT * FROM users WHERE LOWER(email) = ? OR mobile = ? LIMIT 1`
      )
      .get(identifier, identifier.replace(/^\+91/, "").replace(/\s+/g, "")) as
      | Record<string, unknown>
      | undefined;

    if (body.expectedRole === "admin" && (!row || row.role !== "admin")) {
      return NextResponse.json({ error: "Not an admin." }, { status: 403 });
    }

    if (!row || !verifyPassword(password, String(row.password_hash))) {
      return NextResponse.json({ error: "Invalid credentials. Please check your email and password." }, { status: 401 });
    }

    if (row.status === "suspended") {
      return NextResponse.json({ error: "Your account is currently suspended. Contact customer care." }, { status: 403 });
    }

    const user = sanitizeUser(row);
    await setSessionCookie(user.id, user.role, Number(row.session_version || 1));

    return NextResponse.json({ success: true, user });
  } catch {
    return NextResponse.json({ error: "Unable to complete login." }, { status: 500 });
  }
}

