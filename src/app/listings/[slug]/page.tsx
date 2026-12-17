import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, BadgeCheck, Building2, CheckCircle2, MapPin, ShieldCheck } from "lucide-react";
import { getCurrentSession, getListingBySlug } from "@/lib/data";
import { ListingDetailClient } from "@/components/ListingDetailClient";
import { ListingCard } from "@/components/ListingCard";
import { MultiSellerSection } from "@/components/MultiSellerSection";
import { BackButton } from "@/components/BackButton";
import { syncDbFromS3 } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  await syncDbFromS3(true);
  const { slug } = await params;
  const { listing } = getListingBySlug(slug);
  if (!listing) return { title: "Industrial Listing - RAMART" };
  return {
    title: `${listing.title} | RAMART`,
    description: listing.short_description,
    openGraph: {
      title: listing.title,
      description: listing.short_description,
      images: [{ url: listing.image_url }],
    },
  };
}

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await syncDbFromS3(true);
  const session = await getCurrentSession();
  const isAuthenticated = Boolean(session?.user);

  const { slug } = await params;
  if (!session) {
    redirect(`/login?next=/listings/${encodeURIComponent(slug)}`);
  }

  let { listing, vendor, related, availableSellers } = getListingBySlug(slug);
  if (!listing || !vendor) {
    const fallbackRes = getListingBySlug("natural-rubber-rss4-sheets");
    if (fallbackRes.listing && fallbackRes.vendor) {
      listing = fallbackRes.listing;
      vendor = fallbackRes.vendor;
      related = fallbackRes.related;
      availableSellers = fallbackRes.availableSellers;
    } else {
      notFound();
    }
  }

  const isOwner = Boolean(session?.vendor && listing?.vendor_id === session.vendor.id);
  const isSubscribed = Boolean(session?.hasPaidSubscription || session?.user?.role === "admin" || isOwner);
  if (!isSubscribed) {
    redirect(`/subscriptions?required=1&next=/listings/${encodeURIComponent(slug)}`);
  }

  let specs: Record<string, string> = {};
  try {
    specs = JSON.parse(listing.specifications || "{}");
  } catch {
    specs = {};
  }

  let galleryUrls: string[] = [];
  try {
    galleryUrls = JSON.parse(listing.gallery_urls || "[]");
  } catch {
    galleryUrls = [];
  }
  if (galleryUrls.length === 0) galleryUrls = [listing.image_url];

  const cleanWa = (vendor.whatsapp || vendor.mobile || "917382177653").replace(/\D/g, "");
  const whatsappHref = `https://wa.me/${cleanWa.length === 10 ? `91${cleanWa}` : cleanWa}?text=${encodeURIComponent(
    `Hello ${vendor.business_name}, I found "${listing.title}" on RAMART and would like a quotation.`
  )}`;

  const parentPath =
    listing.type === "product"
      ? "/products"
      : listing.type === "machinery"
        ? "/machineries"
        : "/services";

  const structuredData = {
    "@context": "https://schema.org",
    "@type": listing.type === "service" ? "Service" : "Product",
    name: listing.title,
    description: listing.description || listing.short_description,
    brand: { "@type": "Organization", name: vendor.business_name },
  };

  return (
    <div className="mx-auto max-w-[1280px] px-3 sm:px-6 py-5">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      {/* Navigation Header with Back Button & Breadcrumbs */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <BackButton fallbackHref={`${parentPath}/${listing.category_slug}`} label="Back" />
        <nav className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
          <Link href="/" className="hover:text-[#0a2458]">Home</Link>
          <span>/</span>
          <Link href={parentPath} className="capitalize hover:text-[#0a2458]">{listing.type}</Link>
          <span>/</span>
          <Link href={`${parentPath}/${listing.category_slug}`} className="capitalize hover:text-[#0a2458]">
            {listing.category_slug.replace(/-/g, " ")}
          </Link>
          <span>/</span>
          <span className="text-[#0a2458] font-semibold truncate max-w-xs">{listing.title}</span>
        </nav>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Gallery + Enquiry */}
        <div className="lg:col-span-6">
          <ListingDetailClient
            listingId={listing.id}
            vendorId={vendor.id}
            listingTitle={listing.title}
            whatsappHref={whatsappHref}
            galleryUrls={galleryUrls}
            isAuthenticated={isAuthenticated}
            isSubscribed={isSubscribed}
          />
        </div>

        {/* Right: Specifications & Verified Vendor Info */}
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="rounded-full bg-[#0a2458] text-white px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide">
                {listing.category_slug.replace(/-/g, " ")}
              </span>
              <span className="rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 px-2.5 py-0.5 text-[11px] font-bold">
                {listing.availability}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-black text-[#0a2458] leading-snug">
              {listing.title}
            </h1>

            <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs sm:text-sm">
              <div className="font-black text-lg text-[#f97316]">{listing.price_display}</div>
              <span className="inline-flex items-center gap-1 text-slate-500">
                <MapPin className="h-3.5 w-3.5 text-[#1652b8]" />
                {listing.location}
              </span>
            </div>

            <p className="mt-2.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
              {listing.description || listing.short_description}
            </p>

            {/* Technical Specifications */}
            {Object.keys(specs).length > 0 && (
              <div className="mt-4">
                <h2 className="text-xs font-black uppercase tracking-wider text-[#0a2458] mb-2">
                  Technical Specifications
                </h2>
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <table className="w-full text-xs">
                    <tbody className="divide-y divide-slate-100">
                      {Object.entries(specs).map(([k, v]) => (
                        <tr key={k} className="bg-white even:bg-slate-50/70">
                          <th className="text-left font-semibold text-slate-600 px-3 py-1.5 w-2/5">{k}</th>
                          <td className="font-semibold text-[#0a2458] px-3 py-1.5">{v}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Compact Verified Vendor Card (only when an actual seller owns this listing) */}
          {listing.vendor_id ? (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                  <Building2 className="h-4 w-4 text-[#0a2458]" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-black text-[#0a2458] text-sm">{vendor.business_name}</span>
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5 text-[10px] font-bold">
                      <BadgeCheck className="h-3 w-3" /> Verified
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {vendor.city}, {vendor.state} • GSTIN: <strong>{vendor.gst_number || "Active"}</strong>
                  </p>
                </div>
              </div>
              <Link
                href="/requirements#post"
                className="inline-flex items-center gap-1 rounded-full bg-[#0a2458] hover:bg-[#1652b8] text-white px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                <span>Post Requirement</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-extrabold text-[#0a2458]">
                  {availableSellers && availableSellers.length > 0
                    ? `${availableSellers.length} Verified Seller(s) Available Below`
                    : "No Sellers Yet for This Catalog Item"}
                </p>
                <p className="text-[11px] text-slate-600">
                  {availableSellers && availableSellers.length > 0
                    ? "Compare seller prices and contact details below."
                    : "Post your requirement to get quotes from verified suppliers."}
                </p>
              </div>
              <Link
                href="/requirements#post"
                className="inline-flex items-center gap-1 rounded-full bg-[#0a2458] hover:bg-[#1652b8] text-white px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                <span>Post Requirement</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Available Sellers Comparison Section */}
      <MultiSellerSection
        productTitle={listing.title}
        productImage={listing.image_url}
        categoryName={listing.category_slug.replace(/-/g, " ")}
        subcategoryName={listing.subcategory_slug ? listing.subcategory_slug.replace(/-/g, " ") : undefined}
        productDescription={listing.description || listing.short_description}
        sellers={availableSellers || []}
        isAuthenticated={isAuthenticated}
        isSubscribed={isSubscribed}
      />

      {/* Related Listings */}
      {related.length > 0 && (
        <section className="mt-14">
          <h2 className="text-2xl font-extrabold text-[#0a2458] mb-5">Related Verified Listings</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {related.map((r) => (
              <ListingCard key={r.id} listing={r} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

