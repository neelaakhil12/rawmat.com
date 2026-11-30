import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Cog,
  FileText,
  Globe,
  Handshake,
  Layers,
  Lock,
  MapPin,
  Package,
  Phone,
  Plus,
  Scale,
  ShieldCheck,
  Sparkles,
  Tag,
  TrendingUp,
  Users,
  Wrench,
} from "lucide-react";
import {
  getCategories,
  getCmsMap,
  getRequirements,
  getSubscriptionPlans,
  queryListings,
} from "@/lib/data";
import { syncDbFromS3 } from "@/lib/db";
import { HeroSection } from "@/components/HeroSection";
import { Reveal } from "@/components/Reveal";
import { AnimatedCounter } from "@/components/AnimatedCounter";
import { ListingCard } from "@/components/ListingCard";
import { BusinessSupportCards } from "@/components/BusinessSupportCards";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HomePage() {
  await syncDbFromS3(true);
  const cms = getCmsMap();
  const { items: featuredListings } = queryListings({ limit: 6, featured: true });
  const { items: recentListings } = queryListings({ limit: 8 });
  const displayListings = featuredListings.length >= 3 ? featuredListings : recentListings;
  const serviceCategories = getCategories("service");
  const plans = getSubscriptionPlans();
  const requirements = getRequirements({ limit: 4 });

  const mainPillars = [
    {
      title: "Products",
      subtitle: "Rubber, Plastic, Metals, Bio Petro Chemical",
      href: "/products",
      image: "/images/cat-products.png",
      icon: Package,
    },
    {
      title: "Industry",
      subtitle: "Rubber, Plastic, Metals - Plants & Machineries",
      href: "/machineries",
      image: "/images/cat-machineries.png",
      icon: Cog,
    },
    {
      title: "Services",
      subtitle: "Manpower, AMC, Maintenance, Logistics & More",
      href: "/services",
      image: "/images/cat-services.png",
      icon: Wrench,
    },
  ];

  const statIcons: Record<string, typeof Users> = {
    users: Users,
    handshake: Handshake,
    shield: ShieldCheck,
    clock: Clock,
  };

  // Top highlight plans for homepage teaser (Free, Popular 6M, Launch Offer 4Y)
  const highlightPlans = plans.filter((p) => p.id === 1 || p.id === 3 || p.bonus_months > 0);
  const displayPlans = highlightPlans.length >= 3 ? highlightPlans.slice(0, 3) : plans.slice(0, 3);

  return (
    <div className="space-y-10 sm:space-y-14 pb-12">
      {/* 1. Hero Section with Carousel + Search */}
      <HeroSection slides={cms.heroSlides} />

      {/* 2. Three Main Pillar Cards (Products, Machineries, Services) */}
      <section className="relative z-20 mx-auto max-w-[1400px] px-4 sm:px-6 -mt-8 md:-mt-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-5">
          {mainPillars.map((card, i) => {
            const Icon = card.icon;
            return (
              <Reveal key={card.title} delayMs={i * 70}>
                <Link
                  href={card.href}
                  className="card-orange-accent group flex items-center justify-between rounded-2xl border border-blue-100/90 bg-white p-3.5 sm:p-4 shadow-[0_4px_20px_rgba(10,36,88,0.06)] hover:shadow-[0_10px_28px_rgba(10,36,88,0.12)] hover:-translate-y-1 transition-all duration-300"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-16 w-20 sm:h-18 sm:w-24 shrink-0 rounded-xl overflow-hidden bg-slate-50 border border-blue-100/80 shadow-xs">
                      <img
                        src={card.image}
                        alt={card.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Icon className="h-4 w-4 text-[#f97316] shrink-0" />
                        <h2 className="text-base sm:text-lg font-extrabold text-[#0a2458] group-hover:text-[#1652b8] transition-colors truncate">
                          {card.title}
                        </h2>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 leading-snug line-clamp-2">
                        {card.subtitle}
                      </p>
                    </div>
                  </div>
                  <span className="ml-2 inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-[#0a2458] text-white group-hover:bg-[#f97316] transition-colors shadow-xs">
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* 3. Single Unified Real-Time Requirement Desk (Sleek, Not Duplicate) */}
      <section className="mx-auto max-w-[1400px] px-4 sm:px-6">
        <div className="rounded-3xl bg-gradient-to-r from-[#0a2458] via-[#103274] to-[#0a2458] p-5 sm:p-7 text-white shadow-lg border border-blue-900/40">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/20 border border-orange-400/40 px-3 py-0.5 text-[11px] font-extrabold text-orange-300 uppercase tracking-wider mb-2">
                <Sparkles className="h-3 w-3" />
                Live B2B Trade Desk
              </span>
              <h3 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight">
                Looking to Buy or Sell Industrial Raw Materials &amp; Plants?
              </h3>
              <p className="text-xs sm:text-sm text-blue-100 mt-1 leading-relaxed">
                Post your requirement to trigger instant WhatsApp alerts to verified suppliers across India, or browse live buyer inquiries.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/requirements#post"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white px-5 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-extrabold shadow-md transition-all active:scale-98"
              >
                <Plus className="h-4 w-4" />
                <span>Post Requirement</span>
              </Link>
              <Link
                href="/requirements"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-white hover:bg-slate-100 text-[#0a2458] px-5 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm font-extrabold shadow-md transition-all active:scale-98"
              >
                <span>Find Requirements</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {requirements.length > 0 && (
            <div className="mt-5 pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {requirements.map((req) => (
                <Link
                  key={req.id}
                  href="/requirements"
                  className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 p-3 transition-all flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider">
                      <span className="text-orange-300 truncate">{req.category_slug.replace(/-/g, " ")}</span>
                      <span className="rounded-full bg-emerald-500/20 text-emerald-300 px-2 py-0.5 shrink-0">
                        {req.matched_vendors_count} Matched
                      </span>
                    </div>
                    <h4 className="mt-1.5 text-xs font-bold text-white line-clamp-2 group-hover:text-orange-200 transition-colors">
                      {req.title}
                    </h4>
                  </div>
                  <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-blue-200">
                    <span className="inline-flex items-center gap-1 truncate">
                      <MapPin className="h-3 w-3 text-orange-400 shrink-0" />
                      {req.location}
                    </span>
                    <span className="font-semibold text-white shrink-0">{req.quantity}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 4. Featured Verified Industrial Products & Listings */}
      <section className="mx-auto max-w-[1400px] px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#f97316]">
              <BadgeCheck className="h-4 w-4 text-emerald-600" />
              Verified Indian Industrial Marketplace
            </span>
            <h2 className="text-xl sm:text-3xl font-extrabold text-[#0a2458] mt-1 tracking-tight">
              Featured Products, Industry &amp; Plants
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/products"
              className="rounded-full border border-slate-200 bg-white hover:bg-[#0a2458] hover:text-white px-3.5 py-1.5 text-xs font-bold text-[#0a2458] transition-colors shadow-2xs"
            >
              All Products
            </Link>
            <Link
              href="/machineries"
              className="rounded-full border border-slate-200 bg-white hover:bg-[#0a2458] hover:text-white px-3.5 py-1.5 text-xs font-bold text-[#0a2458] transition-colors shadow-2xs"
            >
              All Industry
            </Link>
            <Link
              href="/services"
              className="rounded-full border border-slate-200 bg-white hover:bg-[#0a2458] hover:text-white px-3.5 py-1.5 text-xs font-bold text-[#0a2458] transition-colors shadow-2xs"
            >
              All Services
            </Link>
          </div>
        </div>

        {displayListings.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
            {displayListings.map((listing, idx) => (
              <Reveal key={listing.id} delayMs={(idx % 4) * 60}>
                <ListingCard listing={listing} />
              </Reveal>
            ))}
          </div>
        ) : (
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-slate-500">
            <Package className="h-10 w-10 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-semibold">New verified products are being onboarded daily.</p>
            <Link href="/products" className="inline-block mt-3 text-xs font-bold text-[#f97316] hover:underline">
              Browse All Categories &rarr;
            </Link>
          </div>
        )}
      </section>

      {/* 5. Industrial & Business Services (Curated Top 8 Grid with View All CTA) */}
      <section className="bg-slate-50/80 border-y border-slate-200/80 py-10 sm:py-12">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6 sm:mb-8">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#f97316]">
                End-to-End Plant &amp; Manufacturing Services
              </p>
              <h2 className="text-xl sm:text-3xl font-extrabold text-[#0a2458] mt-1 tracking-tight">
                Industrial &amp; Business Services
              </h2>
            </div>
            <Link
              href="/services"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#1652b8] hover:text-[#f97316] transition-colors"
            >
              <span>Explore All 12 Industrial Services</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4.5">
            {serviceCategories.slice(0, 8).map((svc, idx) => (
              <Reveal key={svc.id} delayMs={(idx % 4) * 50}>
                <Link
                  href={`/services/${svc.slug}`}
                  className="group rounded-2xl border border-slate-200/90 bg-white overflow-hidden shadow-xs hover:shadow-lg hover:-translate-y-1 hover:border-blue-200 transition-all duration-300 flex flex-col justify-between h-full"
                >
                  <div>
                    <div className="relative h-28 sm:h-36 w-full bg-slate-100 overflow-hidden">
                      <img
                        src={svc.image_url || "/images/cat-services.png"}
                        alt={svc.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0a2458]/70 via-transparent to-transparent" />
                      <span className="absolute bottom-2 left-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 backdrop-blur px-2 py-0.5 text-[9.5px] sm:text-[10px] font-extrabold text-[#0a2458] shadow-xs">
                        <Briefcase className="h-2.5 w-2.5 text-[#f97316]" />
                        Verified Service
                      </span>
                    </div>
                    <div className="p-3 sm:p-4">
                      <h3 className="text-xs sm:text-sm font-extrabold text-[#0a2458] group-hover:text-[#1652b8] transition-colors line-clamp-1">
                        {svc.name}
                      </h3>
                      <p className="mt-1 text-[11px] sm:text-xs text-slate-500 leading-snug line-clamp-2">
                        {svc.description}
                      </p>
                    </div>
                  </div>
                  <div className="px-3 sm:px-4 pb-3 pt-1 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold text-[#f97316]">
                    <span>View &amp; Enquire</span>
                    <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Advisory & Statutory Filing Support (Clean 3-Card Banner) */}
      <section className="mx-auto max-w-[1400px] px-4 sm:px-6">
        <div className="rounded-3xl border border-blue-100 bg-gradient-to-br from-white via-[#f4f8ff] to-[#ebf2ff] p-5 sm:p-8 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0a2458] text-white px-3 py-0.5 text-xs font-bold">
                <Building2 className="h-3.5 w-3.5 text-orange-400" />
                Business Support Services for Paid Subscribers
              </span>
              <h2 className="mt-2 text-xl sm:text-2xl font-extrabold text-[#0a2458] tracking-tight">
                Advisory &amp; Statutory Filing Support
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-600">
                Value-added business compliance assistance promoted through RAMART.{" "}
                <strong className="text-[#0a2458]">Conditions Apply • Check with Customer Care ({cms.contactSettings.mobile}).</strong>
              </p>
            </div>
            <Link
              href="/subscriptions"
              className="inline-flex items-center gap-2 rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white px-5 py-2 text-xs sm:text-sm font-bold shadow-xs shrink-0"
            >
              <span>View Paid Plans</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <Reveal>
            <BusinessSupportCards
              items={cms.businessSupport}
              mobile={cms.contactSettings.mobile}
              whatsapp={cms.contactSettings.whatsapp}
            />
          </Reveal>
        </div>
      </section>

      {/* 7. Subscription Plans Highlight (Clean 3-Tier Teaser, Not 8 Overwhelming Tables) */}
      <section className="mx-auto max-w-[1400px] px-4 sm:px-6">
        <div className="rounded-3xl bg-white border border-slate-200/90 p-6 sm:p-8 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 pb-6 border-b border-slate-100">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#f97316]">
                Transparent GST-Inclusive Pricing
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#0a2458] mt-1 tracking-tight">
                Unlock Real-Time B2B Trade &amp; Instant WhatsApp Leads
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-xl">
                Choose a plan to view verified seller details, direct WhatsApp inquiries, and access launching offer benefits.
              </p>
            </div>
            <Link
              href="/subscriptions"
              className="inline-flex items-center gap-2 rounded-full bg-[#0a2458] hover:bg-[#1652b8] text-white px-5 py-2.5 text-xs sm:text-sm font-bold shadow-xs shrink-0"
            >
              <span>View All Subscription Plans</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            {displayPlans.map((plan) => {
              const isLaunch = plan.bonus_months > 0;
              let features: string[] = [];
              try {
                features = JSON.parse(plan.features || "[]");
              } catch {
                features = [];
              }

              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl p-5 flex flex-col justify-between transition-all ${isLaunch
                    ? "bg-gradient-to-b from-[#0a2458] to-[#06183d] text-white border-2 border-[#f97316] shadow-md relative"
                    : "bg-slate-50/70 border border-slate-200/90 hover:border-blue-300"
                    }`}
                >
                  <div>
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${isLaunch ? "bg-[#f97316] text-white" : "bg-blue-100 text-[#0a2458]"
                        }`}
                    >
                      {plan.badge_text}
                    </span>
                    <h3 className={`mt-2.5 text-base font-extrabold ${isLaunch ? "text-white" : "text-[#0a2458]"}`}>
                      {plan.name}
                    </h3>
                    <div className="mt-2 flex items-baseline gap-1">
                      <span className={`text-2xl font-black ${isLaunch ? "text-white" : "text-[#0a2458]"}`}>
                        ₹{plan.price_inr.toLocaleString("en-IN")}
                      </span>
                    </div>
                    <p className={`text-[11px] mt-0.5 font-medium ${isLaunch ? "text-orange-300" : "text-slate-500"}`}>
                      Incl. 18% GST • {plan.duration_months + plan.bonus_months} Months Validity
                    </p>

                    <ul className="mt-3.5 space-y-1.5 text-xs">
                      {features.slice(0, 4).map((f) => (
                        <li key={f} className="flex items-start gap-1.5">
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${isLaunch ? "text-orange-400" : "text-emerald-600"
                              }`}
                          />
                          <span className={isLaunch ? "text-blue-100" : "text-slate-600"}>{f}</span>
                        </li>
                      ))}
                    </ul>
                    <h3 className={`mt-3 text-lg font-extrabold ${isLaunch ? "text-white" : "text-[#0a2458]"}`}>
                      {plan.name}
                    </h3>
                    <div className="mt-3 flex items-baseline gap-1.5">
                      <span className={`text-3xl font-extrabold ${isLaunch ? "text-white" : "text-[#0a2458]"}`}>
                        ₹{plan.price_inr.toLocaleString("en-IN")}
                      </span>
                    </div>
                    <p className={`text-xs mt-1 font-medium ${isLaunch ? "text-orange-300" : "text-slate-500"}`}>
                      Including 18% GST • {plan.duration_months + plan.bonus_months} Months Validity
                    </p>

                    <ul className="mt-4 space-y-2 text-xs">
                      {features.slice(0, 4).map((f) => (
                        <li key={f} className="flex items-start gap-2">
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 mt-0.5 ${isLaunch ? "text-orange-400" : "text-emerald-600"
                              }`}
                          />
                          <span className={isLaunch ? "text-blue-100" : "text-slate-600"}>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href={`/checkout?planId=${plan.id}`}
                    className={`mt-5 w-full inline-flex items-center justify-center gap-1.5 rounded-full py-2.5 px-4 text-xs font-extrabold transition-all ${isLaunch
                      ? "bg-[#f97316] hover:bg-[#ea580c] text-white shadow-xs"
                      : "bg-[#0a2458] hover:bg-[#1652b8] text-white"
                      }`}
                  >
                    <span>Subscribe Now</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. Trust Metrics, About Us & Launching Offer (Credibility Section at Bottom) */}
      <section className="mx-auto max-w-[1400px] px-4 sm:px-6">
        <div className="rounded-3xl bg-white border border-slate-200/90 p-5 sm:p-7 shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* About Block */}
          <div className="lg:col-span-4 space-y-2.5">
            <span className="block h-1 w-8 rounded-full bg-[#f97316]" />
            <h2 className="text-lg sm:text-xl font-extrabold text-[#0a2458]">
              {cms.aboutContent.headline}
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">{cms.aboutContent.summary}</p>
            <div className="pt-1">
              <Link
                href="/about"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0a2458] hover:bg-[#1652b8] text-white px-4 py-1.5 text-xs font-bold shadow-xs transition-all"
              >
                <span>Know More</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Animated Viewport Statistics */}
          <div className="lg:col-span-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-2 border-y lg:border-y-0 lg:border-x border-slate-200 py-3 lg:py-0 lg:px-4">
            {cms.aboutContent.stats.map((stat, idx) => {
              const Icon = statIcons[stat.icon] || Users;
              return (
                <div
                  key={stat.key}
                  className={`flex flex-col items-center text-center px-1.5 py-1 ${idx > 0 ? "xl:border-l xl:border-slate-200" : ""
                    }`}
                >
                  <Icon className="h-5 w-5 text-[#1652b8] mb-1" strokeWidth={2} />
                  <div className="text-lg sm:text-xl font-black text-[#0a2458] tracking-tight">
                    <AnimatedCounter target={stat.target} suffix={stat.suffix} />
                  </div>
                  <div className="text-[10.5px] font-medium text-slate-500 mt-0.5 leading-tight">
                    {stat.label}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Launching Offer Card */}
          <div className="lg:col-span-4">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0e347a] via-[#0a2458] to-[#06183d] p-4 sm:p-5 text-white shadow-md flex items-center justify-between gap-3">
              <div className="relative z-10 space-y-1.5 max-w-[65%]">
                <div className="inline-flex items-center gap-1 text-xs font-extrabold text-white">
                  <Tag className="h-3.5 w-3.5 text-orange-400" />
                  <span>{cms.launchingOffer.title}</span>
                </div>
                <p className="text-xs text-blue-100 leading-snug">
                  {cms.launchingOffer.subtitle}
                </p>
                <p className="text-[11px] font-semibold text-orange-300">
                  3 Years + 4th Year FREE Offer!
                </p>
                <Link
                  href="/subscriptions"
                  className="inline-flex items-center gap-1 rounded-full bg-[#f97316] hover:bg-[#ea580c] text-white px-3.5 py-1.5 text-xs font-bold shadow-xs transition-all active:scale-95"
                >
                  <span>{cms.launchingOffer.ctaText}</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="relative z-10 h-22 w-22 sm:h-26 sm:w-26 shrink-0 rounded-xl overflow-hidden shadow-sm">
                <img
                  src="/images/offer-gift.png"
                  alt="Launching Offer Gift"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 9. Value Assurance Ribbon (Free Listings, CA on Call, GST Returns, Contact) */}
      <section className="mx-auto max-w-[1400px] px-4 sm:px-6">
        <div className="rounded-2xl bg-[#0a2458] text-white overflow-hidden shadow-sm flex flex-col xl:flex-row items-stretch">
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/15 py-3 px-4 gap-2 sm:gap-0">
            <div className="flex items-center gap-2.5 sm:px-3">
              <Globe className="h-5 w-5 text-blue-300 shrink-0" />
              <div className="text-xs leading-snug">
                <p className="font-bold">Free Listings for Verified Businesses</p>
                <p className="text-blue-200 text-[11px]">(GST / Authentic ID Required)</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 sm:px-3">
              <Scale className="h-5 w-5 text-blue-300 shrink-0" />
              <div className="text-xs leading-snug">
                <p className="font-bold">Chartered Accountant Advice</p>
                <p className="text-blue-200 text-[11px]">on Call (Conditions Apply)</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 sm:px-3">
              <FileText className="h-5 w-5 text-blue-300 shrink-0" />
              <div className="text-xs leading-snug">
                <p className="font-bold">GST &amp; IT Returns Filing</p>
                <p className="text-blue-200 text-[11px]">(Conditions Apply)</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 sm:px-3">
              <Phone className="h-5 w-5 text-orange-400 shrink-0" />
              <div className="text-xs leading-snug">
                <p className="font-bold">Contact Support:</p>
                <a
                  href={`tel:${cms.contactSettings.mobile.replace(/\s+/g, "")}`}
                  className="text-orange-300 font-bold hover:underline"
                >
                  {cms.contactSettings.mobile}
                </a>
              </div>
            </div>
          </div>

          <Link
            href="/promote"
            className="bg-gradient-to-r from-[#f97316] to-[#ea580c] hover:from-[#ea580c] hover:to-[#c2410c] px-5 py-3 flex items-center justify-center gap-2 font-bold text-xs sm:text-sm text-white shrink-0 transition-all"
          >
            <span>Promote Us • Grow With Us</span>
            <TrendingUp className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
