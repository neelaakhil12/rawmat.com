"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Send,
  ShieldCheck,
  Tag,
  X,
  FileText,
  BadgeCheck,
  Package,
  Lock,
  Sparkles,
  LogIn,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";

export interface SellerOfferItem {
  listing_id: number;
  price_display: string;
  price_numeric: number;
  price_unit: string;
  min_order_qty: string;
  availability: string;
  location: string;
  specifications: string;
  description: string;
  master_product_id: number | null;
  vendor_id: number;
  user_id: number;
  seller_name: string;
  business_name: string;
  mobile: string;
  whatsapp: string;
  email: string;
  gst_number: string;
  vendor_city: string;
  vendor_state: string;
  verification_status: string;
  latitude?: string;
  longitude?: string;
  location_link?: string;
  is_current?: number;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

interface MultiSellerSectionProps {
  productTitle: string;
  productImage: string;
  categoryName: string;
  subcategoryName?: string;
  productDescription: string;
  sellers: SellerOfferItem[];
  isAuthenticated?: boolean;
  isSubscribed?: boolean;
}

export function MultiSellerSection({
  productTitle,
  productImage,
  categoryName,
  subcategoryName,
  productDescription,
  sellers,
  isAuthenticated = false,
  isSubscribed = false,
}: MultiSellerSectionProps) {
  const { showToast } = useToast();

  const [detailModalSeller, setDetailModalSeller] = useState<SellerOfferItem | null>(null);
  const [contactModalSeller, setContactModalSeller] = useState<SellerOfferItem | null>(null);
  const [buyerCoords, setBuyerCoords] = useState<{ lat: number; lng: number; label?: string } | null>(null);
  const [locatingBuyer, setLocatingBuyer] = useState(false);
  const [selectedSellerId, setSelectedSellerId] = useState<number | null>(null);

  // Gating modals
  const [showAuthGateModal, setShowAuthGateModal] = useState<boolean>(false);
  const [showSubGateModal, setShowSubGateModal] = useState<boolean>(false);

  function requireAccess(actionCallback: () => void) {
    if (!isAuthenticated) {
      setShowAuthGateModal(true);
      return;
    }
    if (!isSubscribed) {
      setShowSubGateModal(true);
      return;
    }
    actionCallback();
  }

  function handleFindNearbySellers() {
    if (!navigator.geolocation) {
      showToast("Geolocation is not supported by your browser.", "error");
      return;
    }
    setLocatingBuyer(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let label = `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
        try {
          const res = await fetch("/api/geocode-link", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lat: String(lat), lng: String(lng) }),
          });
          if (res.ok) {
            const geo = await res.json();
            if (geo.city || geo.state) {
              label = [geo.city, geo.state].filter(Boolean).join(", ");
            }
          }
        } catch {
          // Use coordinates as label
        }
        setBuyerCoords({ lat, lng, label });
        setLocatingBuyer(false);
        showToast(`Showing nearest sellers to ${label}!`, "success");
      },
      () => {
        setLocatingBuyer(false);
        showToast("Please allow location permission to find nearby sellers.", "error");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  const rankedSellers = React.useMemo(() => {
    const withDist = sellers.map((s) => {
      const sLat = Number(s.latitude);
      const sLng = Number(s.longitude);
      const hasCoords = Boolean(s.latitude && s.longitude && !Number.isNaN(sLat) && !Number.isNaN(sLng));
      const distanceKm =
        buyerCoords && hasCoords ? haversineKm(buyerCoords.lat, buyerCoords.lng, sLat, sLng) : null;
      return { seller: s, distanceKm };
    });
    if (buyerCoords) {
      withDist.sort((a, b) => {
        if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
        if (a.distanceKm !== null) return -1;
        if (b.distanceKm !== null) return 1;
        return 0;
      });
    }
    return withDist;
  }, [sellers, buyerCoords]);

  const selectedSellerObj = React.useMemo(() => {
    if (!selectedSellerId) return null;
    return rankedSellers.find((item) => item.seller.listing_id === selectedSellerId) || null;
  }, [rankedSellers, selectedSellerId]);

  // When buyer locates themselves or when sellers load, if no seller is selected yet, or to pick nearest
  React.useEffect(() => {
    if (buyerCoords && rankedSellers.length > 0 && !selectedSellerId) {
      setSelectedSellerId(rankedSellers[0].seller.listing_id);
    }
  }, [buyerCoords, rankedSellers, selectedSellerId]);

  // Contact / Enquiry form state
  const [buyerName, setBuyerName] = useState("");
  const [buyerMobile, setBuyerMobile] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerMessage, setBuyerMessage] = useState("");
  const [submittingEnquiry, setSubmittingEnquiry] = useState(false);

  async function handleSendEnquiry(e: React.FormEvent) {
    e.preventDefault();
    if (!contactModalSeller) return;
    if (!buyerName || buyerMobile.length < 10) {
      showToast("Please enter your name and valid 10-digit mobile number.", "error");
      return;
    }

    setSubmittingEnquiry(true);
    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingId: contactModalSeller.listing_id,
          vendorId: contactModalSeller.vendor_id,
          name: buyerName,
          mobile: buyerMobile,
          email: buyerEmail,
          message: buyerMessage || `I am interested in "${productTitle}" offered at ${contactModalSeller.price_display}. Please provide a quotation and delivery details.`,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to send enquiry.", "error");
        return;
      }

      showToast("Enquiry sent successfully to the seller! They will contact you shortly.", "success");
      setContactModalSeller(null);
      setBuyerMessage("");
    } catch {
      showToast("Unable to send enquiry. Please try again.", "error");
    } finally {
      setSubmittingEnquiry(false);
    }
  }

  if (!sellers || sellers.length === 0) {
    return (
      <div className="mt-5 rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 text-center shadow-xs space-y-3">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
          <Building2 className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-black text-[#0a2458]">
          No Sellers Yet
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
          No verified sellers have listed <strong>{productTitle}</strong> yet. Post your requirement so our team can connect you with suppliers, or list this item as a seller.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/requirements#post"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0a2458] hover:bg-[#1652b8] text-white px-5 py-2.5 text-xs font-bold shadow-xs transition-colors"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Post Requirement</span>
          </Link>
          <Link
            href="/seller"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#f97316] text-[#f97316] hover:bg-orange-50 px-5 py-2.5 text-xs font-bold transition-colors"
          >
            <span>Sell This Item</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-5 rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100 pb-3 mb-3.5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-extrabold text-[#0a2458]">
            <ShieldCheck className="h-3 w-3 text-[#f97316]" />
            Verified Marketplace Multi-Vendor Comparison
          </span>
          <h2 className="text-base sm:text-lg font-black text-[#0a2458] mt-1">
            Available Sellers for This Product ({sellers.length})
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Compare prices, minimum order quantities, and nearby seller locations across verified suppliers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {buyerCoords?.label && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
              <MapPin className="h-3 w-3" />
              Near: {buyerCoords.label}
            </span>
          )}
          <button
            type="button"
            disabled={locatingBuyer}
            onClick={handleFindNearbySellers}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0a2458] hover:bg-[#1652b8] disabled:opacity-60 text-white px-3 py-1.5 text-xs font-bold shadow-xs transition-all cursor-pointer"
          >
            <Navigation className="h-3 w-3 text-[#f97316]" />
            <span>{locatingBuyer ? "Locating..." : buyerCoords ? "Update Location" : "Find Nearby Sellers"}</span>
          </button>
        </div>
      </div>

      {/* Dropdown Selector Area */}
      <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 sm:p-3 mb-3 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 mb-1.5">
          <label htmlFor="seller-select" className="text-[11px] font-black text-[#0a2458] uppercase tracking-wider flex items-center gap-1">
            <Building2 className="h-3.5 w-3.5 text-[#1652b8]" />
            <span>Select a Verified Seller / Supplier</span>
          </label>
          <span className="text-[10px] font-bold text-slate-500">
            {sellers.length} {sellers.length === 1 ? "seller offering this product" : "sellers offering this product"}
          </span>
        </div>

        <div className="relative">
          <select
            id="seller-select"
            value={selectedSellerId ?? ""}
            onChange={(e) => {
              const val = e.target.value ? Number(e.target.value) : null;
              setSelectedSellerId(val);
            }}
            className="w-full appearance-none rounded-lg border border-slate-300 bg-white hover:border-[#1652b8] focus:border-[#0a2458] px-3 py-2 text-xs font-bold text-[#0a2458] shadow-2xs transition-all pr-8 cursor-pointer focus:outline-none"
          >
            <option value="">-- Choose a Seller from Dropdown to View Details &amp; Price --</option>
            {rankedSellers.map(({ seller: s, distanceKm }) => (
              <option key={s.listing_id} value={s.listing_id}>
                {s.business_name} • {s.price_display || `₹${s.price_numeric} / ${s.price_unit || "Unit"}`} • {s.location || s.vendor_city || "Pan India"} {distanceKm !== null ? `(${distanceKm < 1 ? Math.round(distanceKm * 1000) + ' m' : distanceKm.toFixed(1) + ' km'} away)` : ""}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
        </div>
      </div>

      {/* Selected Seller Product Details View */}
      {selectedSellerObj ? (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-2xs">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2.5 border-b border-slate-100">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-black text-[#0a2458]">
                  {selectedSellerObj.seller.business_name}
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5 text-[10px] font-bold">
                  <BadgeCheck className="h-3 w-3" /> GST Verified
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Authorized Contact: <strong className="text-slate-700">{selectedSellerObj.seller.seller_name}</strong>
              </p>
            </div>

            {/* Offered Price Callout */}
            <div className="rounded-xl bg-orange-50 border border-orange-200/80 px-3.5 py-1.5 sm:text-right shrink-0">
              <span className="text-[10px] font-bold text-orange-800 uppercase tracking-wide block">
                Offered Price
              </span>
              <div className="text-lg sm:text-xl font-black text-[#f97316]">
                {selectedSellerObj.seller.price_display ||
                  (selectedSellerObj.seller.price_numeric > 0
                    ? `₹${selectedSellerObj.seller.price_numeric} / ${selectedSellerObj.seller.price_unit || "Unit"}`
                    : "Request Quote")}
              </div>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 my-2.5 text-xs">
            <div className="rounded-lg bg-slate-50 border border-slate-100 p-2">
              <span className="text-slate-400 block mb-0.5 text-[11px]">Location</span>
              <div className="font-bold text-slate-700 flex items-center gap-1 text-[11px]">
                <MapPin className="h-3 w-3 text-[#1652b8] shrink-0" />
                <span className="truncate">{selectedSellerObj.seller.location || selectedSellerObj.seller.vendor_city || "Pan India"}</span>
              </div>
              {selectedSellerObj.distanceKm !== null && (
                <span className="mt-0.5 inline-block rounded-full bg-emerald-100 text-emerald-800 px-1.5 py-0.2 text-[9px] font-extrabold">
                  {selectedSellerObj.distanceKm < 1
                    ? `${Math.round(selectedSellerObj.distanceKm * 1000)} m away`
                    : `${selectedSellerObj.distanceKm.toFixed(1)} km away`}
                </span>
              )}
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-100 p-2">
              <span className="text-slate-400 block mb-0.5 text-[11px]">Min Order Qty (MOQ)</span>
              <div className="font-bold text-slate-700 text-[11px]">{selectedSellerObj.seller.min_order_qty || "1 Unit"}</div>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-100 p-2">
              <span className="text-slate-400 block mb-0.5 text-[11px]">Stock Availability</span>
              <div className="font-bold text-emerald-600 text-[11px]">{selectedSellerObj.seller.availability || "In Stock"}</div>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-100 p-2">
              <span className="text-slate-400 block mb-0.5 text-[11px]">Map Location</span>
              {selectedSellerObj.seller.location_link || (selectedSellerObj.seller.latitude && selectedSellerObj.seller.longitude) ? (
                <button
                  type="button"
                  onClick={() =>
                    requireAccess(() => {
                      const mapUrl = selectedSellerObj.seller.location_link || `https://www.google.com/maps?q=${selectedSellerObj.seller.latitude},${selectedSellerObj.seller.longitude}`;
                      window.open(mapUrl, "_blank");
                    })
                  }
                  className="inline-flex items-center gap-1 font-bold text-[#1652b8] hover:underline cursor-pointer text-[11px]"
                >
                  <span>View Map Pin</span>
                  <ExternalLink className="h-3 w-3" />
                </button>
              ) : (
                <span className="text-slate-500 text-[11px]">Address verified</span>
              )}
            </div>
          </div>

          {/* Seller Notes / Terms */}
          {selectedSellerObj.seller.description && (
            <div className="mb-2.5 rounded-lg bg-slate-50/80 border border-slate-100 p-2.5 text-xs text-slate-600">
              <span className="font-bold text-slate-700 block mb-0.5 text-[11px]">Seller Notes:</span>
              <p className="leading-relaxed text-[11px]">{selectedSellerObj.seller.description}</p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-slate-100">
            <button
              type="button"
              onClick={() => requireAccess(() => setContactModalSeller(selectedSellerObj.seller))}
              className="rounded-full bg-[#0a2458] hover:bg-[#1652b8] text-white px-4 py-1.5 text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="h-3 w-3" />
              <span>Contact Seller / Send Enquiry</span>
            </button>

            {(() => {
              const cleanWa = (selectedSellerObj.seller.whatsapp || selectedSellerObj.seller.mobile || "917382177653").replace(/\D/g, "");
              const waLink = `https://wa.me/${cleanWa.length === 10 ? `91${cleanWa}` : cleanWa}?text=${encodeURIComponent(
                `Hello ${selectedSellerObj.seller.business_name}, I saw your offer for "${productTitle}" at ${selectedSellerObj.seller.price_display} on RAMART and would like to place an enquiry.`
              )}`;
              return (
                <button
                  type="button"
                  onClick={() => requireAccess(() => window.open(waLink, "_blank"))}
                  className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-1.5 text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="h-3 w-3" />
                  <span>WhatsApp Chat</span>
                </button>
              );
            })()}

            <button
              type="button"
              onClick={() => requireAccess(() => setDetailModalSeller(selectedSellerObj.seller))}
              className="rounded-full border border-slate-300 hover:border-slate-400 text-slate-700 hover:bg-slate-50 px-3.5 py-1.5 text-xs font-bold transition-all sm:ml-auto cursor-pointer"
            >
              View Full Details
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-5 text-center">
          <Package className="h-6 w-6 text-slate-400 mx-auto mb-1.5" />
          <h4 className="text-xs font-bold text-[#0a2458]">Select a seller from the dropdown above</h4>
          <p className="text-[11px] text-slate-500 mt-0.5 max-w-md mx-auto">
            Choose any verified seller from the list above to view their offered price, MOQ, nearby distance, and contact details.
          </p>
        </div>
      )}

      {/* 1. VIEW DETAILS MODAL */}
      {detailModalSeller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-fadeIn">
          <div className="rounded-3xl bg-white max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setDetailModalSeller(null)}
              className="absolute top-5 right-5 rounded-full p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Modal Header with Admin Master Image & Product Info */}
            <div className="flex flex-col sm:flex-row gap-5 items-start pb-5 border-b border-slate-200">
              <img
                src={productImage || "/images/cat-products.png"}
                alt={productTitle}
                className="h-28 w-28 rounded-2xl object-cover border border-slate-200 bg-slate-50 shrink-0"
              />
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 text-[#0a2458] px-2.5 py-0.5 text-xs font-bold uppercase">
                  {categoryName} {subcategoryName ? `• ${subcategoryName}` : ""}
                </span>
                <h3 className="text-xl font-black text-[#0a2458] mt-1.5 leading-snug">
                  {productTitle}
                </h3>
                <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                  {productDescription}
                </p>
              </div>
            </div>

            {/* Specific Seller Offering Details */}
            <div className="mt-5 space-y-4">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold text-slate-500 uppercase">Selected Supplier</span>
                    <h4 className="text-lg font-black text-[#0a2458]">{detailModalSeller.business_name}</h4>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Proprietor / Representative: <strong>{detailModalSeller.seller_name}</strong>
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold text-orange-800 uppercase">Selling Price</span>
                    <div className="text-2xl font-black text-[#f97316]">
                      {detailModalSeller.price_display || `₹${detailModalSeller.price_numeric} / ${detailModalSeller.price_unit}`}
                    </div>
                  </div>
                </div>
              </div>

              {/* Commercial Parameters */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border border-slate-200 p-3 bg-white">
                  <span className="text-slate-400 block mb-0.5">Supply Location</span>
                  <strong className="text-slate-800 text-sm">
                    {detailModalSeller.location || detailModalSeller.vendor_city || "Pan India"}
                  </strong>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 bg-white">
                  <span className="text-slate-400 block mb-0.5">Min Order Qty</span>
                  <strong className="text-slate-800 text-sm">{detailModalSeller.min_order_qty || "1 Unit"}</strong>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 bg-white">
                  <span className="text-slate-400 block mb-0.5">Availability</span>
                  <strong className="text-emerald-700 text-sm">{detailModalSeller.availability || "In Stock"}</strong>
                </div>
              </div>

              {/* Seller Description */}
              {detailModalSeller.description && (
                <div className="rounded-xl border border-slate-200 p-3.5 bg-white text-xs">
                  <span className="font-bold text-slate-700 block mb-1">Seller Notes & Terms:</span>
                  <p className="text-slate-600 leading-relaxed">{detailModalSeller.description}</p>
                </div>
              )}

              {/* Specifications */}
              {detailModalSeller.specifications && (
                <div className="rounded-xl border border-slate-200 p-3.5 bg-white text-xs">
                  <span className="font-bold text-slate-700 block mb-2">Technical Specifications:</span>
                  <div className="space-y-1.5 text-slate-600 font-mono">
                    {detailModalSeller.specifications}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDetailModalSeller(null)}
                className="rounded-full px-5 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const s = detailModalSeller;
                  setDetailModalSeller(null);
                  setContactModalSeller(s);
                }}
                className="rounded-full bg-[#0a2458] hover:bg-[#1652b8] text-white px-6 py-2.5 text-xs font-extrabold shadow-sm"
              >
                CONTACT THIS SELLER
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. CONTACT SELLER MODAL */}
      {contactModalSeller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-fadeIn">
          <div className="rounded-3xl bg-white max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setContactModalSeller(null)}
              className="absolute top-5 right-5 rounded-full p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mb-5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-700 bg-orange-50 px-2.5 py-0.5 rounded-full">
                <Building2 className="h-3.5 w-3.5" />
                Contact Seller
              </span>
              <h3 className="text-xl font-extrabold text-[#0a2458] mt-2">
                {contactModalSeller.business_name}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Representative: {contactModalSeller.seller_name} • GST: {contactModalSeller.gst_number || "Verified"}
              </p>
            </div>

            {/* Direct Connect Options: WhatsApp & Phone */}
            <div className="grid grid-cols-2 gap-3 mb-6">
              {(() => {
                const cleanWa = (contactModalSeller.whatsapp || contactModalSeller.mobile || "917382177653").replace(/\D/g, "");
                const waHref = `https://wa.me/${cleanWa.length === 10 ? `91${cleanWa}` : cleanWa}?text=${encodeURIComponent(
                  `Hello ${contactModalSeller.business_name}, I saw "${productTitle}" offered at ${contactModalSeller.price_display} on RAMART and would like to place an order/quotation enquiry.`
                )}`;
                return (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white py-3 px-3 text-xs font-bold shadow-xs transition-colors"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>WhatsApp Chat</span>
                  </a>
                );
              })()}

              <a
                href={`tel:${contactModalSeller.mobile || "+917382177653"}`}
                className="flex items-center justify-center gap-2 rounded-2xl bg-[#0a2458] hover:bg-[#1652b8] text-white py-3 px-3 text-xs font-bold shadow-xs transition-colors"
              >
                <Phone className="h-4 w-4" />
                <span>Call Now</span>
              </a>
            </div>

            {/* Send Verified Enquiry Form */}
            <form onSubmit={handleSendEnquiry} className="space-y-3.5 border-t border-slate-100 pt-5">
              <p className="text-xs font-bold text-slate-700">Or Send a Direct Trade Enquiry:</p>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Your Full Name *</label>
                <input
                  type="text"
                  required
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs focus:border-[#0a2458] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Mobile Number (10 digits) *</label>
                  <input
                    type="tel"
                    required
                    value={buyerMobile}
                    onChange={(e) => setBuyerMobile(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder="10-digit mobile number"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs focus:border-[#0a2458] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Business Email (Optional)</label>
                  <input
                    type="email"
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    placeholder="buyer@company.com"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs focus:border-[#0a2458] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Requirement / Message</label>
                <textarea
                  rows={3}
                  value={buyerMessage}
                  onChange={(e) => setBuyerMessage(e.target.value)}
                  placeholder={`Please quote for "${productTitle}" with delivery to my location.`}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs focus:border-[#0a2458] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submittingEnquiry}
                className="w-full rounded-full bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-60 text-white py-3 text-xs font-extrabold shadow-sm transition-all flex items-center justify-center gap-2"
              >
                {submittingEnquiry ? (
                  <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    <span>Submit Enquiry to Seller</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 3. LOGIN REQUIRED MODAL (FOR GUEST USERS) */}
      {showAuthGateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-fadeIn">
          <div className="rounded-3xl bg-white max-w-md w-full p-6 sm:p-8 shadow-2xl relative text-center">
            <button
              type="button"
              onClick={() => setShowAuthGateModal(false)}
              className="absolute top-4 right-4 rounded-full p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="mx-auto h-14 w-14 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center mb-4 shadow-xs">
              <LogIn className="h-7 w-7 text-[#0a2458]" />
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 text-[#0a2458] px-3 py-1 text-xs font-black uppercase tracking-wider mb-2">
              Login Required
            </span>
            <h3 className="text-xl font-black text-[#0a2458] mb-2">
              Log In to View Supplier Details
            </h3>
            <p className="text-xs text-slate-600 mb-6 leading-relaxed">
              Please sign in with your account or Google to view direct verified seller contact details, phone numbers, and quotation tools.
            </p>
            <div className="flex flex-col gap-2.5">
              <Link
                href="/login"
                className="w-full rounded-full bg-[#0a2458] hover:bg-[#1652b8] text-white py-3 text-xs font-extrabold shadow-sm transition-all"
              >
                Log In to Your Account
              </Link>
              <button
                type="button"
                onClick={() => setShowAuthGateModal(false)}
                className="w-full rounded-full border border-slate-200 text-slate-700 hover:bg-slate-50 py-2.5 text-xs font-bold transition-all cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. SUBSCRIPTION REQUIRED MODAL (FOR LOGGED IN USERS WITHOUT SUBSCRIPTION) */}
      {showSubGateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 animate-fadeIn">
          <div className="rounded-3xl bg-white max-w-md w-full p-6 sm:p-8 shadow-2xl relative text-center">
            <button
              type="button"
              onClick={() => setShowSubGateModal(false)}
              className="absolute top-4 right-4 rounded-full p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="mx-auto h-14 w-14 rounded-2xl bg-orange-50 border border-orange-200 flex items-center justify-center mb-4 shadow-xs">
              <Lock className="h-7 w-7 text-[#f97316]" />
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 text-orange-800 px-3 py-1 text-xs font-black uppercase tracking-wider mb-2">
              Subscription Required
            </span>
            <h3 className="text-xl font-black text-[#0a2458] mb-2">
              Subscribe to View Seller Details
            </h3>
            <p className="text-xs text-slate-600 mb-6 leading-relaxed">
              To unlock full verified seller commercial details, direct phone contact, WhatsApp chat, and submit trade enquiries, an active subscription is required.
            </p>
            <div className="flex flex-col gap-2.5">
              <Link
                href="/subscriptions"
                className="w-full rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white py-3 text-xs font-extrabold shadow-sm transition-all flex items-center justify-center gap-1.5"
              >
                <Sparkles className="h-4 w-4" />
                <span>View Subscription Plans &amp; Activate</span>
              </Link>
              <button
                type="button"
                onClick={() => setShowSubGateModal(false)}
                className="w-full rounded-full border border-slate-200 text-slate-700 hover:bg-slate-50 py-2.5 text-xs font-bold transition-all cursor-pointer"
              >
                Maybe Later
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
