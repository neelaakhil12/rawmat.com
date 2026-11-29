import { NextResponse } from "next/server";

interface GeocodeResult {
  doorNo: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  fullAddress: string;
}

function extractCoordsAndPlaceFromUrl(url: string): { lat?: string; lng?: string; placeName?: string } {
  let lat: string | undefined;
  let lng: string | undefined;
  let placeName: string | undefined;

  const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    lat = atMatch[1];
    lng = atMatch[2];
  }

  const dataMatch = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (dataMatch && (!lat || !lng)) {
    lat = dataMatch[1];
    lng = dataMatch[2];
  }

  const qMatch = url.match(/[?&](?:q|query|ll|center)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i);
  if (qMatch && (!lat || !lng)) {
    lat = qMatch[1];
    lng = qMatch[2];
  }

  const pathMatch = url.match(/\/(?:search|place)\/(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i);
  if (pathMatch && (!lat || !lng)) {
    lat = pathMatch[1];
    lng = pathMatch[2];
  }

  // Extract place name if present in /place/NAME/@...
  const placeMatch = url.match(/\/place\/([^\/@?#]+)/i);
  if (placeMatch) {
    try {
      const rawPlace = decodeURIComponent(placeMatch[1].replace(/\+/g, " ")).trim();
      if (!/^-?\d+\.\d+,-?\d+\.\d+$/.test(rawPlace)) {
        placeName = rawPlace;
      }
    } catch {
      // ignore decode error
    }
  }

  return { lat, lng, placeName };
}

async function reverseGeocodeWithGoogle(lat: string, lng: string): Promise<GeocodeResult | null> {
  const apiKey = (process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "").trim();
  if (!apiKey) return null;

  try {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${encodeURIComponent(lat)},${encodeURIComponent(lng)}&key=${encodeURIComponent(apiKey)}`
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (data.status !== "OK" || !data.results?.[0]) return null;

    const result = data.results[0];
    const components: Array<{ long_name: string; types: string[] }> = result.address_components || [];
    const getComp = (type: string) => components.find((c) => c.types.includes(type))?.long_name || "";

    const doorNo = getComp("street_number") || getComp("premise") || getComp("subpremise") || "";
    const city = getComp("locality") || getComp("administrative_area_level_2") || "";
    const state = getComp("administrative_area_level_1") || "";
    const pincode = getComp("postal_code") || "";
    const country = getComp("country") || "India";

    return {
      doorNo,
      city,
      state,
      pincode,
      country,
      fullAddress: result.formatted_address || "",
    };
  } catch (err) {
    console.error("Google Geocoding error:", err);
    return null;
  }
}

async function reverseGeocodeWithOsm(lat: string, lng: string): Promise<GeocodeResult | null> {
  try {
    const [osmRes, bdcRes] = await Promise.allSettled([
      fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&addressdetails=1&zoom=18`,
        {
          headers: {
            "User-Agent": "RAWMAT-MART/1.0 (https://rawmatmart.com; contact@rawmatmart.com)",
            "Accept-Language": "en",
          },
        }
      ),
      fetch(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&localityLanguage=en`
      ),
    ]);

    let osmData: { address?: Record<string, string>; display_name?: string } | null = null;
    if (osmRes.status === "fulfilled" && osmRes.value.ok) {
      osmData = await osmRes.value.json();
    }

    let bdcData: { city?: string; principalSubdivision?: string; postcode?: string; countryName?: string } | null = null;
    if (bdcRes.status === "fulfilled" && bdcRes.value.ok) {
      bdcData = await bdcRes.value.json();
    }

    if (!osmData && !bdcData) return null;

    const addr = osmData?.address || {};
    const doorNo = addr.house_number || addr.building || addr.house_name || "";
    const road = addr.road || addr.street || "";
    const neighbourhood = addr.neighbourhood || addr.subdivision || "";
    const suburb = addr.suburb || addr.residential || "";
    const majorCity = bdcData?.city || addr.city || addr.town || addr.municipality || addr.village || "";
    const state = addr.state || bdcData?.principalSubdivision || "";
    const pincode = addr.postcode || bdcData?.postcode || "";
    const country = addr.country || bdcData?.countryName || "India";

    const parts = [
      doorNo,
      road,
      neighbourhood,
      suburb,
      majorCity,
      state,
      pincode,
      country,
    ].filter(Boolean);

    // Deduplicate case-insensitively while preserving natural address order
    const seen = new Set<string>();
    const cleanParts: string[] = [];
    for (const p of parts) {
      const lower = String(p).toLowerCase().trim();
      if (!seen.has(lower)) {
        seen.add(lower);
        cleanParts.push(String(p).trim());
      }
    }

    const fullAddress = cleanParts.length > 0 ? cleanParts.join(", ") : osmData?.display_name || "";

    return {
      doorNo,
      city: majorCity || suburb || "Hyderabad",
      state: state || "Telangana",
      pincode,
      country,
      fullAddress,
    };
  } catch (err) {
    console.error("OSM/BDC Geocoding error:", err);
    return null;
  }
}

async function reverseGeocodeWithMapbox(lat: string, lng: string): Promise<GeocodeResult | null> {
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
    const getCtx = (prefix: string) => ctx.find((c) => c.id.startsWith(`${prefix}.`))?.text || "";

    const city = getCtx("place") || getCtx("locality") || getCtx("district") || "";
    const state = getCtx("region") || "";
    const pincode = getCtx("postcode") || "";
    const country = getCtx("country") || "India";
    const fullAddress = feature.place_name || "";

    return { doorNo: "", city, state, pincode, country, fullAddress };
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
    let placeName: string | undefined;

    if ((!lat || !lng) && resolvedUrl) {
      const parsed = extractCoordsAndPlaceFromUrl(resolvedUrl);
      if (parsed.lat && parsed.lng) {
        lat = parsed.lat;
        lng = parsed.lng;
      }
      if (parsed.placeName) {
        placeName = parsed.placeName;
      }

      if ((!lat || !lng) && /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl|g\.co)\//i.test(resolvedUrl)) {
        try {
          const resp = await fetch(resolvedUrl, { method: "GET", redirect: "follow" });
          if (resp.url) {
            resolvedUrl = resp.url;
            const redirectedParsed = extractCoordsAndPlaceFromUrl(resolvedUrl);
            if (redirectedParsed.lat && redirectedParsed.lng) {
              lat = redirectedParsed.lat;
              lng = redirectedParsed.lng;
            }
            if (redirectedParsed.placeName) {
              placeName = redirectedParsed.placeName;
            }
          }
          if (!lat || !lng) {
            const html = await resp.text();
            const htmlParsed = extractCoordsAndPlaceFromUrl(html);
            if (htmlParsed.lat && htmlParsed.lng) {
              lat = htmlParsed.lat;
              lng = htmlParsed.lng;
            }
          }
        } catch {
          // Ignore redirect fetch failure
        }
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

    // 1. Primary: Google Geocoding API if key configured
    let resolved = await reverseGeocodeWithGoogle(formattedLat, formattedLng);

    // 2. High-Accuracy OSM + BigDataCloud (accurate for Indian neighbourhoods, suburbs & pincodes)
    if (!resolved || !resolved.fullAddress) {
      resolved = await reverseGeocodeWithOsm(formattedLat, formattedLng);
    }

    // 3. Fallback: Mapbox
    if (!resolved || !resolved.fullAddress) {
      resolved = await reverseGeocodeWithMapbox(formattedLat, formattedLng);
    }

    if (!resolved) {
      return NextResponse.json({
        latitude: formattedLat,
        longitude: formattedLng,
        locationLink,
      });
    }

    // If a specific place name was extracted from the Google Maps link, prefer it for fullAddress
    let finalAddress = resolved.fullAddress;
    let extractedDoorNo = resolved.doorNo || "";

    if (placeName) {
      // Try to extract Plot No / Door No / Shop No from placeName if present
      const doorMatch = placeName.match(/^(?:Plot|Shop|Door|Flat|House|H\.No|Plot\s*No|Shop\s*No|Door\s*No|Flat\s*No|H\.No\.)[^\,]+(?:,\s*(?:Rd|Road|Street)[^\,]+)?/i);
      if (doorMatch && !extractedDoorNo) {
        extractedDoorNo = doorMatch[0].trim();
      }

      if (/telangana|india|\b\d{6}\b/i.test(placeName)) {
        finalAddress = placeName;
      } else if (!finalAddress.toLowerCase().includes(placeName.toLowerCase())) {
        finalAddress = `${placeName}, ${finalAddress}`;
      }
    }

    return NextResponse.json({
      latitude: formattedLat,
      longitude: formattedLng,
      locationLink,
      ...resolved,
      doorNo: extractedDoorNo,
      fullAddress: finalAddress,
    });
  } catch (err) {
    console.error("Geocode link error:", err);
    return NextResponse.json({ error: "Failed to resolve location details." }, { status: 500 });
  }
}
