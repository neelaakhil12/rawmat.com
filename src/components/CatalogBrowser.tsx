"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronRight,
  Cog,
  Handshake,
  Package,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import type { CategoryRecord, ListingRecord, SubcategoryRecord } from "@/lib/types";
import { ListingCard } from "./ListingCard";
import { BackButton } from "./BackButton";

interface CatalogBrowserProps {
  type: "product" | "machinery" | "service";
  title: string;
  subtitle: string;
  categories: CategoryRecord[];
  subcategories: SubcategoryRecord[];
  initialCategory?: string;
  initialItems: ListingRecord[];
  initialTotal: number;
  basePath: string;
}

const SHOP_SECTIONS = [
  { key: "machinery" as const, label: "Industry", href: "/machineries", icon: Cog },
  { key: "product" as const, label: "Products", href: "/products", icon: Package },
  { key: "service" as const, label: "Services", href: "/services", icon: Handshake },
];

function getCategoryThumb(cat: CategoryRecord, sectionType: string): string {
  if (cat.image_url && cat.image_url !== "/images/cat-products.png") {
    return cat.image_url;
  }
  const n = cat.name.toLowerCase();
  if (n.includes("rubber")) return "/images/cat-thumb-rubber.png";
  if (n.includes("plastic")) return "/images/cat-thumb-plastic.png";
  if (n.includes("metal") || n.includes("steel") || n.includes("pipe")) return "/images/cat-thumb-metals.png";
  if (n.includes("bio")) return "/images/cat-thumb-bio.png";
  if (n.includes("petrol") || n.includes("oil") || n.includes("lube")) return "/images/cat-thumb-petrolium.png";
  if (n.includes("chem") || n.includes("solvent")) return "/images/cat-thumb-chemical.png";
  if (n.includes("coco") || n.includes("peat")) return "/images/cat-thumb-cocopeat.png";
  if (n.includes("harish")) return "/images/cat-thumb-harish.png";
  if (sectionType === "machinery") return "/images/cat-machineries.png";
  if (sectionType === "service") return "/images/cat-services.png";
  return "/images/cat-thumb-rubber.png";
}

export function CatalogBrowser({
  type,
  title,
  categories: initialCategories,
  subcategories: initialSubcategories,
  initialCategory = "",
  initialItems,
  initialTotal,
  basePath,
}: CatalogBrowserProps) {
  const router = useRouter();
  const [categories, setCategories] = useState<CategoryRecord[]>(initialCategories);
  const [subcategories, setSubcategories] = useState<SubcategoryRecord[]>(initialSubcategories);
  const [items, setItems] = useState<ListingRecord[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [category, setCategory] = useState(initialCategory);
  const [subcategory, setSubcategory] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"newest" | "views" | "title">("newest");
  const [loading, setLoading] = useState(false);
  const [offset, setOffset] = useState(0);
  const [allPortalCategories, setAllPortalCategories] = useState<CategoryRecord[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestItems, setSuggestItems] = useState<ListingRecord[]>([]);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const limit = 12;

  useEffect(() => {
    let active = true;
    fetch("/api/categories", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!active || !Array.isArray(data?.categories)) return;
        setAllPortalCategories(data.categories);
        const filtered = data.categories.filter((c: CategoryRecord) => !type || c.type === type);
        if (filtered.length > 0) setCategories(filtered);
        if (Array.isArray(data?.subcategories)) setSubcategories(data.subcategories);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [type]);

  const activeCategoryObj = categories.find((c) => c.slug === category);
  const visibleSubs = activeCategoryObj
    ? subcategories.filter((s) => s.category_id === activeCategoryObj.id)
    : subcategories.filter((s) => categories.some((c) => c.id === s.category_id));

  async function fetchFiltered(
    nextCat = category,
    nextSub = subcategory,
    nextQ = q,
    nextSort = sort,
    nextOffset = 0,
    append = false
  ) {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        type,
        category: nextCat,
        subcategory: nextSub,
        q: nextQ,
        sort: nextSort,
        limit: String(limit),
        offset: String(nextOffset),
      });
      const res = await fetch(`/api/listings?${params.toString()}`, { cache: "no-store" });
      const data = await res.json();
      setItems((prev) => (append ? [...prev, ...(data.items || [])] : data.items || []));
      setTotal(data.total || 0);
      setOffset(nextOffset);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setCategory(initialCategory);
    setSubcategory("");
    setItems(initialItems);
    setTotal(initialTotal);
  }, [initialCategory, initialItems, initialTotal]);

  const didMountSearch = React.useRef(false);
  useEffect(() => {
    if (!didMountSearch.current) {
      didMountSearch.current = true;
      return;
    }
    const trimmed = q.trim();
    const timer = setTimeout(() => {
      // When searching, search across all categories of this section (don't lock inside current category)
      fetchFiltered(trimmed ? "" : category, subcategory, trimmed, sort, 0, false);

      if (trimmed) {
        setSuggestLoading(true);
        fetch(`/api/listings?q=${encodeURIComponent(trimmed)}&limit=8`, { cache: "no-store" })
          .then((r) => r.json())
          .then((d) => {
            setSuggestItems(Array.isArray(d?.items) ? d.items : []);
          })
          .catch(() => {})
          .finally(() => setSuggestLoading(false));
      } else {
        setSuggestItems([]);
      }
    }, 200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const qLower = q.trim().toLowerCase();
  const matchedPortalCategories = React.useMemo(() => {
    if (!qLower) return [];
    const pool = allPortalCategories.length > 0 ? allPortalCategories : categories;
    return pool
      .filter(
        (cat) =>
          cat.name.toLowerCase().includes(qLower) ||
          cat.slug.toLowerCase().includes(qLower)
      )
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(qLower) ? 0 : 1;
        const bStarts = b.name.toLowerCase().startsWith(qLower) ? 0 : 1;
        return aStarts - bStarts || a.name.localeCompare(b.name);
      })
      .slice(0, 6);
  }, [qLower, allPortalCategories, categories]);

  const displayedCategories = qLower
    ? categories.filter(
        (cat) =>
          cat.name.toLowerCase().includes(qLower) ||
          cat.slug.toLowerCase().includes(qLower) ||
          (cat.description || "").toLowerCase().includes(qLower)
      )
    : categories;

  function handleReset() {
    setCategory("");
    setSubcategory("");
    setQ("");
    setSort("newest");
    if (initialCategory) {
      router.push(basePath);
      return;
    }
    fetchFiltered("", "", "", "newest", 0, false);
  }

  function handleCategorySelect(slug: string) {
    setCategory(slug);
    setSubcategory("");
    if (slug) {
      router.push(`${basePath}/${slug}`);
    } else {
      router.push(basePath);
    }
  }

  return (
    <div className="mx-auto max-w-[1400px] px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-5">
      {/* Back Button & Breadcrumbs Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BackButton fallbackHref="/" label="Back" />
          <nav className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Link href="/" className="hover:text-[#0a2458]">Home</Link>
            <span>/</span>
            <Link href={basePath} className="capitalize hover:text-[#0a2458]">{type}</Link>
            {category && (
              <>
                <span>/</span>
                <span className="text-[#0a2458] font-bold capitalize">{category.replace(/-/g, " ")}</span>
              </>
            )}
          </nav>
        </div>
      </div>
      {/* 1. Top Clean Search Bar with Instant Suggestions */}
      <div className="relative z-30">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSuggestOpen(false);
            if (q.trim()) {
              router.push(`/search?q=${encodeURIComponent(q.trim())}`);
            } else {
              fetchFiltered(category, subcategory, "", sort, 0, false);
            }
          }}
          className="flex items-center rounded-full bg-white border border-slate-200 p-1.5 shadow-sm focus-within:border-[#1652b8] focus-within:shadow-md transition-all"
        >
          <Search className="h-5 w-5 text-slate-400 ml-3 shrink-0" />
          <input
            type="text"
            value={q}
            onFocus={() => {
              if (q.trim()) setSuggestOpen(true);
            }}
            onChange={(e) => {
              setQ(e.target.value);
              setSuggestOpen(Boolean(e.target.value.trim()));
            }}
            placeholder="Search for industry, products or services..."
            aria-label="Search catalog"
            className="w-full min-w-0 bg-transparent px-3 py-2 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
          {q && (
            <button
              type="button"
              onClick={() => {
                setQ("");
                setSuggestOpen(false);
                setSuggestItems([]);
              }}
              className="px-2 text-xs font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label="Clear search"
            >
              ✕
            </button>
          )}
          <button
            type="submit"
            className="rounded-full bg-[#0a2458] hover:bg-[#f97316] text-white px-5 sm:px-7 py-2 text-xs sm:text-sm font-bold transition-colors shrink-0 cursor-pointer"
          >
            Search
          </button>
        </form>

        {suggestOpen && q.trim() && (
          <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-96 overflow-y-auto divide-y divide-slate-100">
            {matchedPortalCategories.length > 0 && (
              <div className="p-2.5">
                <p className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Matching Categories
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                  {matchedPortalCategories.map((cat) => {
                    const catHref =
                      cat.type === "machinery"
                        ? `/machineries/${cat.slug}`
                        : cat.type === "service"
                        ? `/services/${cat.slug}`
                        : `/products/${cat.slug}`;
                    return (
                      <Link
                        key={cat.id}
                        href={catHref}
                        onClick={() => setSuggestOpen(false)}
                        className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-bold text-[#0a2458] hover:bg-orange-50/70 transition-colors"
                      >
                        <span className="truncate">{cat.name}</span>
                        <span className="text-[10px] uppercase font-extrabold text-[#f97316] shrink-0">
                          {cat.type === "machinery" ? "Industry" : cat.type}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="p-2.5">
              <p className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                Matching Products &amp; Services {suggestLoading ? "(Searching...)" : ""}
              </p>
              {suggestItems.length > 0 ? (
                <div className="space-y-1">
                  {suggestItems.map((item) => (
                    <Link
                      key={item.id}
                      href={`/listings/${item.slug}`}
                      onClick={() => setSuggestOpen(false)}
                      className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 hover:bg-blue-50/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#0a2458] truncate">{item.title}</p>
                        <p className="text-[10px] text-slate-500 capitalize truncate">
                          {item.type === "machinery" ? "Industry" : item.type} • {item.category_slug.replace(/-/g, " ")}
                        </p>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    </Link>
                  ))}
                </div>
              ) : !suggestLoading ? (
                <p className="px-3 py-2 text-xs text-slate-500">
                  No direct product matches. Press Search to view full results.
                </p>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {/* 2. Below Search Box: Products | Machinery | Services Switcher Pill Bar (Reference: image copy 21.png) */}
      <nav
        aria-label="Shop sections"
        className="rounded-full bg-white border border-slate-200 p-1 shadow-xs grid grid-cols-3 items-center max-w-2xl mx-auto"
      >
        {SHOP_SECTIONS.map((sec, idx) => {
          const Icon = sec.icon;
          const isActive = type === sec.key;
          return (
            <Link
              key={sec.key}
              href={sec.href}
              className={`flex items-center justify-center gap-1.5 sm:gap-2 rounded-full py-2 sm:py-2.5 px-2 text-xs sm:text-sm font-extrabold transition-all ${
                isActive
                  ? "bg-[#0a2458] text-white shadow-sm"
                  : `text-[#0a2458] hover:bg-blue-50/70 ${idx > 0 ? "border-l border-slate-100" : ""}`
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{sec.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* 3. Visual Category Cards Row (when viewing All Categories) OR Dedicated Category Header */}
      <section aria-label="Categories">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="h-5 w-1 rounded-full bg-[#f97316]" />
            <h1 className="text-base sm:text-2xl font-extrabold text-[#0a2458]">
              {activeCategoryObj ? activeCategoryObj.name : title}
            </h1>
          </div>
          {category && (
            <button
              type="button"
              onClick={() => {
                handleReset();
                router.push(basePath);
              }}
              className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 hover:border-[#0a2458] px-3.5 py-1.5 text-xs font-bold text-[#0a2458] shrink-0 cursor-pointer"
            >
              <span>All {type === "machinery" ? "Industry" : type === "service" ? "Services" : "Products"} Categories</span>
              <ChevronRight className="h-3.5 w-3.5 text-[#f97316]" />
            </button>
          )}
        </div>

        {activeCategoryObj ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-xs flex items-center gap-4">
            <img
              src={getCategoryThumb(activeCategoryObj, type)}
              alt={activeCategoryObj.name}
              className="h-16 w-16 sm:h-20 sm:w-20 rounded-xl object-cover border border-slate-100 shrink-0"
            />
            <div className="min-w-0">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#f97316]">
                {type === "machinery" ? "Industry & Turnkey Plants" : type === "service" ? "Industrial Service" : "Industrial Product"}
              </span>
              <h2 className="text-lg sm:text-xl font-black text-[#0a2458] truncate">
                {activeCategoryObj.name}
              </h2>
              {activeCategoryObj.description && (
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5 line-clamp-2">
                  {activeCategoryObj.description}
                </p>
              )}
            </div>
          </div>
        ) : (
          /* 4-per-row Category Grid: strictly 4 columns per row without horizontal side-scrolling */
          displayedCategories.length > 0 ? (
            <div className="grid grid-cols-4 gap-2 sm:gap-3.5">
              {displayedCategories.map((cat) => {
              const isSelected = category === cat.slug;
              return (
                <Link
                  key={cat.id}
                  href={`${basePath}/${cat.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    setCategory(cat.slug);
                    setSubcategory("");
                    fetchFiltered(cat.slug, "", q, sort, 0, false);
                    router.push(`${basePath}/${cat.slug}`, { scroll: false });
                  }}
                  className={`group w-full rounded-xl sm:rounded-2xl bg-white p-2 sm:p-3 border transition-all flex flex-col items-center text-center shadow-xs hover:shadow-md hover:-translate-y-0.5 ${
                    isSelected
                      ? "border-[#f97316] ring-2 ring-[#f97316]/25 bg-orange-50/30"
                      : "border-slate-100 hover:border-blue-200"
                  }`}
                >
                  <div className="w-12 h-12 sm:w-16 sm:h-16 md:w-20 md:h-20 rounded-lg sm:rounded-xl overflow-hidden bg-slate-50 border border-slate-100 shadow-xs mb-1 sm:mb-2 shrink-0">
                    <img
                      src={getCategoryThumb(cat, type)}
                      alt={cat.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = getCategoryThumb(cat, type);
                      }}
                    />
                  </div>
                  <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-tight text-[#0a2458] group-hover:text-[#1652b8] line-clamp-2 leading-tight text-center">
                    {cat.name}
                  </span>
                </Link>
              );
            })}
            </div>
          ) : null
        )}
      </section>

      {/* 4. Dropdown Filter Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 sm:p-4 shadow-xs grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-center">
        <div className="col-span-2 sm:col-span-7">
          <select
            value={category}
            onChange={(e) => handleCategorySelect(e.target.value)}
            aria-label="Filter by category"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm font-semibold text-[#0a2458] bg-slate-50/70 focus:border-[#1652b8] focus:outline-none"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="col-span-1 sm:col-span-4">
          <select
            value={sort}
            onChange={(e) => {
              const nextSort = e.target.value as "newest" | "views" | "title";
              setSort(nextSort);
              fetchFiltered(category, subcategory, q, nextSort, 0, false);
            }}
            aria-label="Sort listings"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm bg-white focus:border-[#1652b8] focus:outline-none"
          >
            <option value="newest">Newest</option>
            <option value="views">Popular</option>
            <option value="title">A–Z</option>
          </select>
        </div>

        <div className="col-span-2 sm:col-span-1 flex justify-end">
          <button
            type="button"
            onClick={handleReset}
            title="Reset filters"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="sm:hidden">Reset</span>
          </button>
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs sm:text-sm text-slate-600">
        <p className="font-medium flex items-center gap-1.5">
          <SlidersHorizontal className="h-4 w-4 text-[#1652b8]" />
          Showing <strong>{items.length}</strong> of <strong>{total}</strong> verified listings
        </p>
        <Link href="/requirements#post" className="text-xs font-bold text-[#f97316] hover:underline">
          + Post Custom Requirement
        </Link>
      </div>

      {/* 5. Responsive 2-Column Mobile / Multi-Column Desktop Listings Grid */}
      {loading && items.length === 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="rounded-2xl bg-white border border-slate-200 h-64 animate-pulse p-3 space-y-2.5">
              <div className="h-32 rounded-xl bg-slate-200" />
              <div className="h-3.5 w-2/3 rounded bg-slate-200" />
              <div className="h-3 w-full rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center">
          <p className="text-base sm:text-lg font-bold text-[#0a2458]">No matching listings found</p>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            Try resetting filters or post a Real-Time Requirement so verified vendors contact you directly.
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <button
              type="button"
              onClick={handleReset}
              className="rounded-full border border-slate-300 px-5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reset Filters
            </button>
            <Link
              href="/requirements#post"
              className="rounded-full bg-[#f97316] text-white px-5 py-2 text-xs sm:text-sm font-semibold"
            >
              Post Requirement
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
            {items.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>

          {items.length < total && (
            <div className="mt-8 text-center">
              <button
                type="button"
                disabled={loading}
                onClick={() => fetchFiltered(category, subcategory, q, sort, offset + limit, true)}
                className="rounded-full bg-[#0a2458] hover:bg-[#06183d] disabled:opacity-60 text-white px-7 py-3 text-sm font-bold shadow transition-all"
              >
                {loading ? "Loading..." : `Load More (${total - items.length} remaining)`}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
