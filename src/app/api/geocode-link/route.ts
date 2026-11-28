import { NextResponse } from "next/server";

function extractCoordsFromUrl(url: string): { lat: string; lng: string } | null {
  // Match @lat,lng (standard Google Maps URL)
  const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) return { lat: atMatch[1], lng: atMatch[2] };

  // Match !3dLAT!4dLNG (embedded place coordinates)
  const dataMatch = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (dataMatch) return { lat: dataMatch[1], lng: dataMatch[2] };

  // Match ?q=lat,lng or &query=lat,lng or ll=lat,lng
  const qMatch = url.match(/[?&](?:q|query|ll|center)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i);
  if (qMatch) return { lat: qMatch[1], lng: qMatch[2] };

  // Match /search/lat,lng or /place/lat,lng
  const pathMatch = url.match(/\/(?:search|place)\/(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i);
  if (pathMatch) return { lat: pathMatch[1], lng: pathMatch[2] };

  return null;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { url?: string; lat?: string; lng?: string };
    let lat = (body.lat || "").trim();
    let lng = (body.lng || "").trim();
    let resolvedUrl = (body.url || "").trim();

    if ((!lat || !lng) && resolvedUrl) {
      let coords = extractCoordsFromUrl(resolvedUrl);

      // Follow redirects for short Google Maps links (maps.app.goo.gl / goo.gl/maps)
      if (!coords && /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl|g\.co)\//i.test(resolvedUrl)) {
        try {
          const resp = await fetch(resolvedUrl, { method: "GET", redirect: "follow" });
          if (resp.url) {
            resolvedUrl = resp.url;
            coords = extractCoordsFromUrl(resolvedUrl);
          }
          if (!coords) {
            const html = await resp.text();
            coords = extractCoordsFromUrl(html);
          }
        } catch {
          // Ignore redirect fetch failure
        }
      }

      if (coords) {
        lat = coords.lat;
        lng = coords.lng;
      }
    }

    if (!lat || !lng) {
      return NextResponse.json(
        { error: "Could not extract coordinates from this link. Please paste a valid Google Maps pin link or use Locate Me." },
        { status: 400 }
      );
    }

    const geoRes = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&addressdetails=1`,
      {
        headers: {
          "User-Agent": "RAWMAT-MART/1.0 (https://rawmatmart.com)",
        },
      }
    );

    if (!geoRes.ok) {
      return NextResponse.json({
        latitude: Number(lat).toFixed(6),
        longitude: Number(lng).toFixed(6),
        locationLink: `https://www.google.com/maps?q=${Number(lat).toFixed(6)},${Number(lng).toFixed(6)}`,
      });
    }

    const geo = (await geoRes.json()) as {
      display_name?: string;
      address?: Record<string, string>;
    };
    const addr = geo.address || {};

    const city =
      addr.city ||
      addr.town ||
      addr.village ||
      addr.suburb ||
      addr.county ||
      addr.state_district ||
      "";
    const state = addr.state || "";
    const pincode = addr.postcode || "";
    const country = addr.country || "India";
    const doorNo = addr.house_number || "";
    const fullAddress = geo.display_name || "";

    return NextResponse.json({
      latitude: Number(lat).toFixed(6),
      longitude: Number(lng).toFixed(6),
      locationLink: `https://www.google.com/maps?q=${Number(lat).toFixed(6)},${Number(lng).toFixed(6)}`,
      fullAddress,
      city,
      state,
      pincode,
      country,
      doorNo,
    });
  } catch (err) {
    console.error("Geocode link error:", err);
    return NextResponse.json({ error: "Failed to resolve location details." }, { status: 500 });
  }
}
