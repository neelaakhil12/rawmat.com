import { NextRequest, NextResponse } from "next/server";

function getSiteOrigin(req: NextRequest): string {
  if (req.nextUrl.hostname === "localhost" || req.nextUrl.hostname === "127.0.0.1") {
    return req.nextUrl.origin;
  }
  return (process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin).replace(/\/$/, "");
}

export async function GET(req: NextRequest) {
  const role = req.nextUrl.searchParams.get("role") === "seller" ? "seller" : "user";
  const next = req.nextUrl.searchParams.get("next") || "";
  const origin = getSiteOrigin(req);
  const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();

  if (!clientId) {
    const fallbackPath = role === "seller" ? "/seller" : "/login";
    return NextResponse.redirect(`${origin}${fallbackPath}?google_error=not_configured`);
  }

  const redirectUri = `${origin}/api/auth/google/callback`;
  const state = Buffer.from(JSON.stringify({ role, next }), "utf8").toString("base64url");

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    prompt: "select_account",
    state,
  });

  return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}
