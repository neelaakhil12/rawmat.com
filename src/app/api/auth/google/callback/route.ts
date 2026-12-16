import { NextRequest, NextResponse } from "next/server";
import { getDb, syncDbFromS3 } from "@/lib/db";
import { ensureSeeded } from "@/lib/seed";
import { setSessionCookie } from "@/lib/auth";
import type { UserRole } from "@/lib/types";

function getSiteOrigin(req: NextRequest): string {
  // First, check host headers forwarded by Nginx reverse proxy
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") || "https";
  if (host && !host.includes("localhost") && !host.includes("127.0.0.1")) {
    return `${proto}://${host}`.replace(/\/$/, "");
  }

  // Next, if NEXT_PUBLIC_SITE_URL is explicitly configured for production, prioritize it
  const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (envUrl && !envUrl.includes("localhost") && !envUrl.includes("127.0.0.1")) {
    return envUrl.replace(/\/$/, "");
  }

  // Fallback for local development
  return req.nextUrl.origin.replace(/\/$/, "");
}

export async function GET(req: NextRequest) {
  const origin = getSiteOrigin(req);
  const code = req.nextUrl.searchParams.get("code") || "";
  const rawState = req.nextUrl.searchParams.get("state") || "";
  const oauthError = req.nextUrl.searchParams.get("error") || "";

  let role: "user" | "seller" = "user";
  let next = "";
  try {
    if (rawState) {
      const parsed = JSON.parse(Buffer.from(rawState, "base64url").toString("utf8")) as {
        role?: string;
        next?: string;
      };
      if (parsed.role === "seller") role = "seller";
      if (parsed.next && parsed.next.startsWith("/")) next = parsed.next;
    }
  } catch {
    // Ignore malformed state
  }

  const baseFailPath = role === "seller" ? "/seller" : "/login";

  if (oauthError || !code) {
    return NextResponse.redirect(`${origin}${baseFailPath}?google_error=cancelled`);
  }

  const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(`${origin}${baseFailPath}?google_error=not_configured`);
  }

  try {
    const redirectUri = `${origin}/api/auth/google/callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${origin}${baseFailPath}?google_error=token_failed`);
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return NextResponse.redirect(`${origin}${baseFailPath}?google_error=token_failed`);
    }

    const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!userInfoRes.ok) {
      return NextResponse.redirect(`${origin}${baseFailPath}?google_error=userinfo_failed`);
    }

    const profile = (await userInfoRes.json()) as {
      email?: string;
      name?: string;
      verified_email?: boolean;
    };

    const email = (profile.email || "").trim().toLowerCase();
    const name = (profile.name || "").trim();

    if (!email) {
      return NextResponse.redirect(`${origin}${baseFailPath}?google_error=no_email`);
    }

    await syncDbFromS3(true);
    ensureSeeded();
    const db = getDb();

    let userRow = db
      .prepare(`SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1`)
      .get(email) as Record<string, unknown> | undefined;

    if (!userRow) {
      // Also check if a Seller registered with this business email in vendors
      const vendorByEmail = db
        .prepare(`SELECT user_id FROM vendors WHERE LOWER(email) = ? AND user_id IS NOT NULL LIMIT 1`)
        .get(email) as { user_id: number } | undefined;
      if (vendorByEmail?.user_id) {
        userRow = db
          .prepare(`SELECT * FROM users WHERE id = ? LIMIT 1`)
          .get(vendorByEmail.user_id) as Record<string, unknown> | undefined;
      }
    }

    if (!userRow) {
      const params = new URLSearchParams({
        google_unregistered: "1",
        email,
        name,
      });
      return NextResponse.redirect(`${origin}${baseFailPath}?${params.toString()}`);
    }

    if (String(userRow.status) === "suspended") {
      return NextResponse.redirect(`${origin}${baseFailPath}?google_error=suspended`);
    }

    const userId = Number(userRow.id);
    const rawRole = String(userRow.role || "customer");
    const userRole: UserRole = rawRole === "admin" || rawRole === "vendor" ? rawRole : "customer";

    if (role === "seller") {
      const vendorRow = db
        .prepare(`SELECT * FROM vendors WHERE user_id = ? OR LOWER(email) = ? LIMIT 1`)
        .get(userId, email) as Record<string, unknown> | undefined;

      if (!vendorRow && userRole !== "vendor") {
        const params = new URLSearchParams({
          google_unregistered: "1",
          email,
          name,
        });
        return NextResponse.redirect(`${origin}/seller?${params.toString()}`);
      }

      const verificationStatus = vendorRow ? String(vendorRow.verification_status || "pending") : "approved";
      if (verificationStatus === "pending") {
        return NextResponse.redirect(`${origin}/seller?google_error=pending`);
      }
      if (verificationStatus === "rejected") {
        return NextResponse.redirect(`${origin}/seller?google_error=rejected`);
      }

      await setSessionCookie(userId, userRole, 1);
      return NextResponse.redirect(`${origin}/vendor/dashboard`);
    }

    // Standard User login: always land in User View (/dashboard) even if user is also a Seller;
    // they can switch to Seller View anytime from their dashboard.
    await setSessionCookie(userId, userRole, 1);
    const dest =
      next ||
      (userRole === "admin" ? "/admin/dashboard" : "/dashboard");
    return NextResponse.redirect(`${origin}${dest}`);
  } catch (err) {
    console.error("Google OAuth callback error:", err);
    return NextResponse.redirect(`${origin}${baseFailPath}?google_error=server_error`);
  }
}
