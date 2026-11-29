import { NextResponse } from "next/server";

function extractCoordsFromUrl(url: string): { lat: string; lng: string } | null {
  const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) return { lat: atMatch[1], lng: atMatch[2] };

  const dataMatch = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (dataMatch) return { lat: dataMatch[1], lng: dataMatch[2] };

  const qMatch = url.match(/[?&](?:q|query|ll|center)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i);
  if (qMatch) return { lat: qMatch[1], lng: qMatch[2] };

  const pathMatch = url.match(/\/(?:search|place)\/(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i);
  if (pathMatch) return { lat: pathMatch[1], lng: pathMatch[2] };

  return null;
}

async function reverseGeocodeWithMapbox(lat: string, lng: string) {
  const token = (process.env.MAPBOX_ACCESS_TOKEN || process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "").trim();
  if (!token) return null;

  try {
    const res = await fetch(
      `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(lng)},${encodeURIComponent(lat)}.json?access_token=${encodeURIComponent(token)}&limit=1`
    );
    if (!res.ok) return null;

    const data = (await res.json()) as {
      features?: Array<{
        place_name?: string;
        context?: Array<{ id: string; text: string }>;
      }>;
    };
    const feature = data.features?.[0];
    if (!feature) return null;

    const ctx = feature.context || [];
    const getCtx = (prefix: string) =>
      ctx.find((c) => c.id.startsWith(`${prefix}.`))?.text || "";

    const city = getCtx("place") || getCtx("locality") || getCtx("district") || "";
    const state = getCtx("region") || "";
    const pincode = getCtx("postcode") || "";
    const country = getCtx("country") || "India";
    const fullAddress = feature.place_name || "";

    return { city, state, pincode, country, doorNo: "", fullAddress };
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { url?: string; lat?: string; lng?: string };
    let lat = (body.lat || "").trim();
    let lng = (body.lng || "").trim();
    let resolvedUrl = (body.url || "").trim();

    if ((!lat || !lng) && resolvedUrl) {
      let coords = extractCoordsFromUrl(resolvedUrl);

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

    const formattedLat = Number(lat).toFixed(6);
    const formattedLng = Number(lng).toFixed(6);
    const locationLink = `https://www.google.com/maps?q=${formattedLat},${formattedLng}`;

    // Primary: Mapbox Geocoding API
    const mbResult = await reverseGeocodeWithMapbox(formattedLat, formattedLng);
    if (mbResult && (mbResult.fullAddress || mbResult.city)) {
      return NextResponse.json({
        latitude: formattedLat,
        longitude: formattedLng,
        locationLink,
        ...mbResult,
      });
    }

    // Fallback: OpenStreetMap Nominatim
    const geoRes = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(formattedLat)}&lon=${encodeURIComponent(formattedLng)}&addressdetails=1`,
      {
        headers: {
          "User-Agent": "RAWMAT-MART/1.0 (https://rawmatmart.com)",
        },
      }
    );

    if (!geoRes.ok) {
      return NextResponse.json({
        latitude: formattedLat,
        longitude: formattedLng,
        locationLink,
      });
    }

    const geo = (await geoRes.json()) as {
      display_name?: string;
      address?: Record<string, string>;
    };
    const addr = geo.address || {};

    return NextResponse.json({
      latitude: formattedLat,
      longitude: formattedLng,
      locationLink,
      fullAddress: geo.display_name || "",
      city: addr.city || addr.town || addr.village || addr.suburb || addr.county || addr.state_district || "",
      state: addr.state || "",
      pincode: addr.postcode || "",
      country: addr.country || "India",
      doorNo: addr.house_number || "",
    });
  } catch (err) {
    console.error("Geocode link error:", err);
    return NextResponse.json({ error: "Failed to resolve location details." }, { status: 500 });
  }
}
