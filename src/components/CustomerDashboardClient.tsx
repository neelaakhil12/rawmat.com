"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  Bookmark,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  FileText,
  Gift,
  LogOut,
  Mail,
  MessageSquare,
  Phone,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useToast } from "./ToastProvider";
import { ReferAndWalletPanel } from "./ReferAndWalletPanel";
import { downloadSubscriptionInvoicePdf } from "@/lib/invoicePdf";

interface DashboardPayload {
  user: { id: number; name: string; email: string; mobile: string; whatsapp: string; role: string };
  vendor?: { id: number; business_name: string; verification_status: string } | null;
  activeSubscription: { plan_name: string; starts_at: string; ends_at: string; status: string } | null;
  savedListings: Array<{ id: number; title: string; slug: string; category_slug: string; price_display: string; image_url: string; vendor_name: string }>;
  requirements: Array<{ id: number; title: string; category_slug: string; quantity: string; location: string; status: string; matched_vendors_count: number; created_at: string }>;
  enquiries: Array<{ id: number; listing_title: string; vendor_name: string; message: string; status: string; created_at: string }>;
  payments: Array<{
    id: number;
    order_id: string;
    razorpay_payment_id?: string | null;
    plan_name: string;
    duration_months?: number | null;
    bonus_months?: number | null;
    amount_inr: number;
    gst_amount_inr: number;
    wallet_used_inr?: number | null;
    status: string;
    invoice_number: string;
    created_at: string;
  }>;
}

export function CustomerDashboardClient() {
  const router = useRouter();
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"overview" | "saved" | "requirements" | "enquiries" | "payments" | "refer">("overview");
  const [invoicePayment, setInvoicePayment] = useState<DashboardPayload["payments"][number] | null>(null);
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<number | null>(null);
  const [notSellerModal, setNotSellerModal] = useState(false);

  async function handleDownloadInvoice(p: DashboardPayload["payments"][number]) {
    if (!data) return;
    setDownloadingInvoiceId(p.id);
    try {
      await downloadSubscriptionInvoicePdf(p, {
        name: data.user.name,
        email: data.user.email,
        mobile: data.user.mobile,
        businessName: data.vendor?.business_name || null,
      });
      showToast("Invoice PDF downloaded!", "success");
    } catch {
      showToast("Could not generate invoice PDF. Please try again.", "error");
    } finally {
      setDownloadingInvoiceId(null);
    }
  }
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({ name: "", email: "", mobile: "", whatsapp: "" });

  async function loadDashboard() {
    setLoading(true);
    try {
      const res = await fetch("/api/user/dashboard");
      if (res.status === 401) {
        router.push("/login?next=/dashboard");
        return;
      }
      const d = await res.json();
      setData(d);
      if (d?.user) {
        setProfileForm({
          name: d.user.name || "",
          email: d.user.email || "",
          mobile: d.user.mobile || "",
          whatsapp: d.user.whatsapp || "",
        });
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profileForm),
      });
      const result = await res.json();
      if (!res.ok) {
        showToast(result.error || "Failed to update profile.", "error");
        return;
      }
      setData((prev) => (prev ? { ...prev, user: result.user } : prev));
      setEditingProfile(false);
      showToast("Profile details updated successfully!", "success");
      router.refresh();
    } catch {
      showToast("Network error while saving profile.", "error");
    } finally {
      setSavingProfile(false);
    }
  }

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("tab") === "refer") {
        setTab("refer");
      }
    }
    loadDashboard();
  }, []);

  async function removeSaved(listingId: number) {
    await fetch(`/api/saved-listings?listingId=${listingId}`, { method: "DELETE" });
    showToast("Removed from saved listings.", "info");
    loadDashboard();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  if (loading || !data) {
    return <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-slate-500">Loading your dashboard...</div>;
  }

  const navItems = [
    { id: "overview", label: "Profile & Overview", icon: User },
    { id: "saved", label: "Saved Listings", count: data.savedListings.length, icon: Bookmark },
    { id: "requirements", label: "Requirements", count: data.requirements.length, icon: FileText },
    { id: "enquiries", label: "Enquiries", count: data.enquiries.length, icon: MessageSquare },
    { id: "payments", label: "Payments & Invoices", count: data.payments.length, icon: CreditCard },
    { id: "refer", label: "Refer a Seller & Wallet", icon: Gift },
  ] as const;

  return (
    <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-8">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Left Sidebar */}
        <aside className="w-full lg:w-72 shrink-0 rounded-3xl bg-white border border-slate-200 shadow-sm overflow-hidden lg:sticky lg:top-24">
          {/* User Profile Header */}
          <div className="bg-gradient-to-br from-[#0a2458] to-[#123983] p-6 text-white">
            <p className="text-[10px] font-bold uppercase tracking-wider text-orange-300">
              RAMART Customer Portal
            </p>
            <h1 className="text-xl font-extrabold mt-1 truncate">Welcome, {data.user.name}</h1>
            <p className="text-xs text-blue-100 mt-1 break-all">
              {data.user.mobile} • {data.user.email}
            </p>
            <Link
              href="/subscriptions"
              className="mt-4 w-full inline-flex items-center justify-center rounded-full bg-[#f97316] hover:bg-[#ea580c] px-4 py-2 text-xs font-bold text-white shadow transition-all"
            >
              {data.activeSubscription ? `Active: ${data.activeSubscription.plan_name}` : "Upgrade to Paid Plan"}
            </Link>
            <button
              type="button"
              onClick={() => {
                if (data.vendor) {
                  router.push("/seller/dashboard");
                } else {
                  setNotSellerModal(true);
                }
              }}
              className="mt-2 w-full inline-flex items-center justify-center rounded-full bg-white/15 hover:bg-white/25 border border-white/20 px-4 py-2 text-xs font-bold text-white transition-all cursor-pointer"
            >
              Seller View →
            </button>
          </div>

          {/* Sidebar Navigation */}
          <nav className="p-3 space-y-1">
            {navItems.map((t) => {
              const Icon = t.icon;
              const isActive = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-all cursor-pointer ${isActive
                    ? "bg-[#0a2458] text-white shadow-sm"
                    : "text-slate-700 hover:bg-slate-100 hover:text-[#0a2458]"
                    }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 ${isActive ? "text-[#f97316]" : "text-slate-400"}`} />
                    <span>{t.label}</span>
                  </span>
                  {"count" in t && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                        }`}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Logout Action */}
          <div className="p-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 px-4 py-2.5 text-xs font-extrabold text-red-600 transition-all cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 w-full">
          {/* Super Admin Privileges Banner */}
          {data.user.role === "admin" && (
            <div className="mb-6 rounded-3xl bg-gradient-to-r from-orange-600 via-orange-500 to-[#0a2458] p-5 sm:p-6 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-lg border border-orange-400/30">
              <div className="flex items-center gap-3.5">
                <div className="h-12 w-12 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center font-bold shrink-0">
                  <ShieldCheck className="h-7 w-7 text-white" />
                </div>
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider mb-1">
                    <span>Super Administrator</span>
                  </div>
                  <h3 className="font-black text-lg text-white">Full Master Admin Privileges Active</h3>
                  <p className="text-xs text-orange-100 max-w-xl">
                    You have master access to manage all Marketplace Products, Categories, Subcategories, Verified Sellers, CMS Content, and System Controls.
                  </p>
                </div>
              </div>
              <Link
                href="/admin/dashboard"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white hover:bg-orange-50 text-[#0a2458] px-6 py-3 text-sm font-black shadow-md hover:shadow-lg transition-all shrink-0"
              >
                <span>Open Super Admin Panel</span>
                <ArrowRight className="h-4 w-4 text-[#f97316]" />
              </Link>
            </div>
          )}

          {tab === "overview" && (
            <div className="space-y-6">
              {/* My Profile Details Card */}
              <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#0a2458] flex items-center gap-2">
                      <User className="h-5 w-5 text-[#f97316]" />
                      <span>My Profile Details</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      View and manage your registered RAMART account information.
                    </p>
                  </div>
                  {!editingProfile ? (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileForm({
                          name: data.user.name || "",
                          email: data.user.email || "",
                          mobile: data.user.mobile || "",
                          whatsapp: data.user.whatsapp || "",
                        });
                        setEditingProfile(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#0a2458] hover:bg-[#1652b8] text-white px-4 py-2 text-xs font-bold shadow-xs transition-all cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-[#f97316]" />
                      <span>Edit Profile</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingProfile(false)}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 hover:bg-slate-50 text-slate-600 px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>

                {!editingProfile ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
                    <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">Full Name</span>
                      <p className="text-sm font-extrabold text-[#0a2458] mt-1">{data.user.name}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                        <Mail className="h-3 w-3 text-[#f97316]" /> Email Address
                      </span>
                      <p className="text-sm font-bold text-slate-800 mt-1 break-all">{data.user.email}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                        <Phone className="h-3 w-3 text-[#f97316]" /> Mobile Number
                      </span>
                      <p className="text-sm font-bold text-slate-800 mt-1">{data.user.mobile}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">WhatsApp Number</span>
                      <p className="text-sm font-bold text-slate-800 mt-1">{data.user.whatsapp || `91${data.user.mobile}`}</p>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSaveProfile} className="pt-4 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">Full Name *</label>
                        <input
                          type="text"
                          required
                          value={profileForm.name}
                          onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#0a2458] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">Email Address *</label>
                        <input
                          type="email"
                          required
                          value={profileForm.email}
                          onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#0a2458] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">Mobile Number (10 Digits) *</label>
                        <input
                          type="tel"
                          required
                          value={profileForm.mobile}
                          onChange={(e) => setProfileForm((p) => ({ ...p, mobile: e.target.value }))}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#0a2458] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">WhatsApp Number</label>
                        <input
                          type="tel"
                          value={profileForm.whatsapp}
                          onChange={(e) => setProfileForm((p) => ({ ...p, whatsapp: e.target.value }))}
                          placeholder="10-digit WhatsApp number"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#0a2458] focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingProfile(false)}
                        className="rounded-full border border-slate-200 px-5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#f97316] hover:bg-[#ea580c] disabled:opacity-60 text-white px-6 py-2 text-xs font-extrabold shadow cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>{savingProfile ? "Saving..." : "Save Profile Changes"}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
                  <h2 className="text-lg font-extrabold text-[#0a2458]">Subscription Access</h2>
                  {data.activeSubscription ? (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900 space-y-1">
                      <p className="font-extrabold flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        {data.activeSubscription.plan_name}
                      </p>
                      <p className="text-xs">Valid until: {new Date(data.activeSubscription.ends_at).toLocaleDateString("en-IN")}</p>
                      <p className="text-xs text-emerald-700 pt-1">Enhanced buyer contacts, CA advice &amp; GST support unlocked*</p>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 space-y-2">
                      <p className="font-bold">Free Tier Access</p>
                      <p className="text-xs">Upgrade to a paid plan to unlock Launching Offer benefits, CA advice, and priority supplier access.</p>
                      <Link href="/subscriptions" className="inline-block rounded-full bg-[#f97316] text-white px-4 py-1.5 text-xs font-bold">
                        View Plans
                      </Link>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
                  <h2 className="text-lg font-extrabold text-[#0a2458]">Quick Browse &amp; Actions</h2>
                  <div className="grid grid-cols-1 gap-2 text-sm">
                    <Link href="/products" className="rounded-xl border border-slate-200 px-4 py-2.5 font-semibold text-[#0a2458] hover:bg-blue-50 flex items-center justify-between">
                      <span>Browse Products</span>
                      <Search className="h-4 w-4 text-[#f97316]" />
                    </Link>
                    <Link href="/machineries" className="rounded-xl border border-slate-200 px-4 py-2.5 font-semibold text-[#0a2458] hover:bg-blue-50 flex items-center justify-between">
                      <span>Explore Machineries</span>
                      <Search className="h-4 w-4 text-[#f97316]" />
                    </Link>
                    <Link href="/requirements#post" className="rounded-xl bg-[#0a2458] text-white px-4 py-2.5 font-bold hover:bg-[#06183d] text-center">
                      + Post New Requirement
                    </Link>
                  </div>
                </div>

                <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
                  <h2 className="text-lg font-extrabold text-[#0a2458] flex items-center gap-2">
                    <Bell className="h-5 w-5 text-[#f97316]" />
                    Account Notifications
                  </h2>
                  <ul className="space-y-2 text-xs text-slate-600">
                    <li className="rounded-xl bg-slate-50 p-3">
                      <strong>Portal Active:</strong> Your account can post requirements and enquire with GST-verified suppliers.
                    </li>
                    {data.requirements.slice(0, 2).map((r) => (
                      <li key={r.id} className="rounded-xl bg-blue-50/70 p-3">
                        Requirement &quot;{r.title}&quot; matched <strong>{r.matched_vendors_count}</strong> vendor(s).
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {tab === "saved" && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.savedListings.length === 0 ? (
                <div className="col-span-full rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-600">
                  You have no saved listings yet. Browse the marketplace to bookmark suppliers.
                </div>
              ) : (
                data.savedListings.map((l) => (
                  <div key={l.id} className="rounded-2xl bg-white border border-slate-200 p-4 flex gap-4 items-center">
                    <img src={l.image_url} alt={l.title} className="h-20 w-24 rounded-xl object-cover shrink-0" />
                    <div className="min-w-0 flex-1">
                      <Link href={`/listings/${l.slug}`} className="font-bold text-sm text-[#0a2458] hover:underline line-clamp-2">
                        {l.title}
                      </Link>
                      <p className="text-xs text-slate-500 mt-0.5">{l.vendor_name}</p>
                      <p className="text-xs font-bold text-[#f97316] mt-1">{l.price_display}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeSaved(l.id)}
                      aria-label="Remove saved listing"
                      className="p-2 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "requirements" && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
              {data.requirements.length === 0 ? (
                <p className="text-sm text-slate-600">No requirements posted yet.</p>
              ) : (
                data.requirements.map((r) => (
                  <div key={r.id} className="rounded-xl border border-slate-100 bg-slate-50 p-4 flex flex-wrap justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase text-[#1652b8]">{r.category_slug}</span>
                      <h3 className="font-bold text-[#0a2458]">{r.title}</h3>
                      <p className="text-xs text-slate-500">Qty: {r.quantity || "—"} • Location: {r.location || "—"}</p>
                    </div>
                    <span className="self-start rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-xs font-bold">
                      {r.matched_vendors_count} Vendor(s) Notified
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "enquiries" && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3">
              {data.enquiries.length === 0 ? (
                <p className="text-sm text-slate-600">No enquiries sent yet.</p>
              ) : (
                data.enquiries.map((e) => (
                  <div key={e.id} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-[#0a2458]">{e.listing_title || "General Enquiry"}</span>
                      <span className="uppercase text-[#f97316]">{e.status}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">Vendor: {e.vendor_name || "RAMART Desk"}</p>
                    <p className="text-sm text-slate-700 mt-2">{e.message}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "payments" && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 overflow-x-auto">
              {data.payments.length === 0 ? (
                <p className="text-sm text-slate-600">No subscription payment records yet.</p>
              ) : (
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-2.5 pr-4">Order ID</th>
                      <th className="py-2.5 pr-4">Plan</th>
                      <th className="py-2.5 pr-4">Amount (incl. GST)</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5">Invoice</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 pr-4 font-mono text-xs">{p.order_id}</td>
                        <td className="py-3 pr-4 font-semibold">{p.plan_name}</td>
                        <td className="py-3 pr-4 font-bold">₹{p.amount_inr.toLocaleString("en-IN")}</td>
                        <td className="py-3 pr-4">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${p.status === "paid"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800"
                              }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="py-3">
                          {p.invoice_number ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setInvoicePayment(p)}
                                className="inline-flex items-center gap-1 text-xs font-bold text-[#0a2458] hover:underline cursor-pointer"
                              >
                                <FileText className="h-3.5 w-3.5 text-[#f97316]" />
                                {p.invoice_number}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadInvoice(p)}
                                disabled={downloadingInvoiceId === p.id}
                                className="inline-flex items-center gap-1 rounded-full bg-[#0a2458] hover:bg-[#123983] text-white px-2.5 py-1 text-[11px] font-bold transition-colors disabled:opacity-60 cursor-pointer"
                              >
                                <Download className="h-3 w-3 text-[#f97316]" />
                                {downloadingInvoiceId === p.id ? "..." : "Download"}
                              </button>
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === "refer" && <ReferAndWalletPanel mode="user" />}

        </main>
      </div>

      {invoicePayment && (
        <div className="fixed inset-0 z-[80] bg-black/60 flex items-center justify-center p-4" onClick={() => setInvoicePayment(null)}>
          <div
            className="bg-white rounded-3xl max-w-xl w-full p-2 shadow-2xl border-2 border-[#0a2458]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rounded-2xl border border-[#f97316] overflow-hidden">
              {/* Navy Header with RAMART Logo */}
              <div className="bg-[#0a2458] px-5 py-4 flex items-center justify-between gap-3 border-b-2 border-[#f97316]">
                <div className="flex items-center gap-3">
                  <div className="bg-white rounded-xl px-2.5 py-1.5 shadow-xs">
                    <img src="/images/ramart-logo.png" alt="RAMART" className="h-7 w-auto object-contain" />
                  </div>
                  <div>
                    <span className="inline-block rounded-full bg-[#f97316] text-white text-[10px] font-black px-2.5 py-0.5 uppercase tracking-wider">
                      GST Tax Invoice
                    </span>
                    <p className="text-xs font-mono font-bold text-blue-100 mt-1">{invoicePayment.invoice_number}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadInvoice(invoicePayment)}
                  disabled={downloadingInvoiceId === invoicePayment.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white px-4 py-2 text-xs font-extrabold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloadingInvoiceId === invoicePayment.id ? "Generating..." : "Download PDF"}
                </button>
              </div>

              {/* Invoice Body */}
              <div className="p-5 space-y-4 bg-white">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                    <p className="text-[10px] font-black uppercase tracking-wider text-[#f97316]">Billed To</p>
                    <p className="font-extrabold text-sm text-[#0a2458]">{data.user.name}</p>
                    {data.vendor?.business_name && (
                      <p className="text-slate-600 font-semibold">{data.vendor.business_name}</p>
                    )}
                    <p className="text-slate-600">Mobile: {data.user.mobile}</p>
                    <p className="text-slate-600 truncate">Email: {data.user.email}</p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                    <p className="text-[10px] font-black uppercase tracking-wider text-[#f97316]">Invoice Details</p>
                    <p className="text-slate-600">
                      <span className="font-semibold text-slate-800">Date:</span>{" "}
                      {new Date(invoicePayment.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                    </p>
                    <p className="text-slate-600 font-mono text-[11px] truncate">
                      <span className="font-sans font-semibold text-slate-800">Order:</span> {invoicePayment.order_id}
                    </p>
                    <p className="text-slate-600">
                      <span className="font-semibold text-slate-800">Status:</span>{" "}
                      <span className="inline-block rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-black uppercase">
                        {invoicePayment.status}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Subscription & Amount Breakdown */}
                <div className="rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="bg-[#0a2458] text-white px-4 py-2 text-[11px] font-bold flex justify-between">
                    <span>Subscription Plan</span>
                    <span>Amount</span>
                  </div>
                  <div className="p-4 space-y-2 text-xs">
                    <div className="flex justify-between items-start gap-2 pb-2 border-b border-slate-100">
                      <div>
                        <p className="font-extrabold text-[#0a2458] text-sm">{invoicePayment.plan_name}</p>
                        <p className="text-slate-500 text-[11px]">
                          Validity:{" "}
                          {(Number(invoicePayment.duration_months) || 0) + (Number(invoicePayment.bonus_months) || 0) > 0
                            ? `${(Number(invoicePayment.duration_months) || 0) + (Number(invoicePayment.bonus_months) || 0)} Month(s)`
                            : "Active Term"}{" "}
                          • RAMART Portal Access
                        </p>
                      </div>
                      <span className="font-bold text-slate-900">
                        ₹{Math.max(0, invoicePayment.amount_inr - invoicePayment.gst_amount_inr).toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>GST (18% Included)</span>
                      <span className="font-semibold text-slate-800">₹{invoicePayment.gst_amount_inr.toLocaleString("en-IN")}</span>
                    </div>
                    {Number(invoicePayment.wallet_used_inr || 0) > 0 && (
                      <div className="flex justify-between text-emerald-700 font-semibold">
                        <span>Wallet Credit Applied</span>
                        <span>- ₹{Number(invoicePayment.wallet_used_inr).toLocaleString("en-IN")}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center pt-2 border-t border-slate-200 text-sm font-black text-[#0a2458]">
                      <span>Total Paid (Incl. 18% GST)</span>
                      <span className="text-[#f97316]">₹{invoicePayment.amount_inr.toLocaleString("en-IN")}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <p className="text-[11px] text-slate-400">Sirrinidhi Enterprises • https://ramart.co.in</p>
                  <button
                    type="button"
                    onClick={() => setInvoicePayment(null)}
                    className="rounded-full border border-slate-200 px-5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {notSellerModal && (
        <div className="fixed inset-0 z-[80] bg-black/60 flex items-center justify-center p-4" onClick={() => setNotSellerModal(false)}>
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl text-center" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setNotSellerModal(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mx-auto h-14 w-14 rounded-2xl bg-orange-100 flex items-center justify-center">
              <ShieldCheck className="h-7 w-7 text-[#f97316]" />
            </div>
            <h3 className="text-xl font-black text-[#0a2458]">You Are Not a Seller Yet</h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Your account (<strong>{data.user.email}</strong>) is not registered as a Seller. Please sign up as a Seller to access the Seller Dashboard and list products.
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <Link
                href="/seller/register"
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white py-3 text-sm font-extrabold shadow"
              >
                <span>Sign Up as Seller</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => setNotSellerModal(false)}
                className="w-full rounded-full border border-slate-200 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

