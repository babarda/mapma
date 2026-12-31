"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Map as MapIcon,
  Menu,
  Search,
  Upload,
  X,
} from "lucide-react";

import type { Category, Photo } from "@/lib/types";
import { CATEGORIES } from "@/lib/types";
import { YEAR_MAX, YEAR_MIN } from "@/data/samplePhotos";
import { cn } from "@/lib/utils";
import { usePlaceIndex } from "@/components/places/usePlaces";
import { fold, hasWords, nameIn } from "@/lib/placeTypes";
import { categoryKey, localePath, photoIdPrefix, photoPath, slugify } from "@/lib/seo";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { authEnabled, useUser } from "@/lib/useUser";
import Logo from "@/components/Logo";
import TimelineFilter from "./TimelineFilter";
import GalleryGrid from "@/components/gallery/GalleryGrid";
import PhotoDetail from "@/components/photo/PhotoDetail";

function MapLoading() {
  const t = useTranslations("Common");
  return (
    <div className="flex h-full w-full items-center justify-center bg-sepia-100 text-sepia-700">
      {t("loadingMap")}
    </div>
  );
}

// MapLibre touches `window` at import time, so load the map client-only.
const MoroccoMap = dynamic(() => import("@/components/map/MoroccoMap"), {
  ssr: false,
  loading: () => <MapLoading />,
});

interface Props {
  photos: Photo[];
  /** Build time: photos changed after it are read live. */
  since?: string;
}

type View = "map" | "gallery";

export default function ExploreClient({ photos: built, since }: Props) {
  const [photos, setPhotos] = useState(built);
  const t = useTranslations("Home");
  const tc = useTranslations("Common");
  const tn = useTranslations("Nav");
  const tcat = useTranslations("Categories");
  const tb = useTranslations("Place");
  const locale = useLocale();
  const { user } = useUser();

  // Timeline bounds from the archive itself (the oldest photos are 1830s).
  const { yearMin, yearMax } = useMemo(() => {
    const ys = photos.map((p) => p.year).filter((y): y is number => y != null);
    if (ys.length === 0) return { yearMin: YEAR_MIN, yearMax: YEAR_MAX };
    return {
      yearMin: Math.floor(Math.min(...ys) / 10) * 10,
      yearMax: Math.max(...ys),
    };
  }, [photos]);

  const [query, setQuery] = useState("");
  // null = the visitor has not touched the timeline, so it follows the archive
  // when a photo older or newer than the built ones arrives.
  const [picked, setRange] = useState<{ from: number; to: number } | null>(null);
  const range = useMemo(
    () => picked ?? { from: yearMin, to: yearMax },
    [picked, yearMin, yearMax],
  );
  const [activeCategories, setActiveCategories] = useState<Set<Category>>(new Set());
  const [city, setCity] = useState("");
  const [tag, setTag] = useState("");
  const [publisher, setPublisher] = useState("");
  /** A tag page link (?metier= ?photographe= ?personne= ?collection= ?format= ?type=). */
  const [facet, setFacet] = useState<{ kind: string; slug: string } | null>(null);
  /** Slug of a building or place: only its photos, oldest first. */
  const [place, setPlace] = useState("");
  const [featured, setFeatured] = useState(0);

  const [view, setView] = useState<View>("map");
  const [detailPhoto, setDetailPhoto] = useState<Photo | null>(null);
  /** List the arrows of the open photo follow, when it is not the filtered one. */
  const [series, setSeries] = useState<Photo[] | null>(null);
  const [focus, setFocus] = useState<{ photo: Photo; nonce: number } | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // ---- Photo pop-up with its own URL ----
  // Opening a photo pushes /photo/<slug> so it can be shared, bookmarked and
  // counted; the browser back button closes it.
  const pushedRef = useRef(false);
  const lastSeen = useRef<string | null>(null);

  const openDetail = useCallback(
    (p: Photo) => {
      const url = localePath(locale, photoPath(p));
      if (pushedRef.current) window.history.replaceState(window.history.state, "", url);
      else {
        window.history.pushState(window.history.state, "", url);
        pushedRef.current = true;
      }
      setDetailPhoto(p);
    },
    [locale],
  );

  const closeDetail = useCallback(() => {
    setDetailPhoto(null);
    setSeries(null);
    if (pushedRef.current) {
      pushedRef.current = false;
      window.history.back();
    }
  }, []);

  useEffect(() => {
    const onPop = () => {
      const m = window.location.pathname.match(/\/photo\/([^/]+)$/);
      const prefix = m ? photoIdPrefix(m[1]) : null;
      const p = prefix ? photos.find((x) => x.id.toLowerCase().startsWith(prefix)) : undefined;
      pushedRef.current = Boolean(p);
      setDetailPhoto(p ?? null);
      if (!p) setSeries(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [photos]);

  // Back in the gallery, the last photo seen is on screen and has the focus.
  useEffect(() => {
    if (detailPhoto) {
      lastSeen.current = detailPhoto.id;
      return;
    }
    const id = lastSeen.current;
    lastSeen.current = null;
    const card = id ? document.getElementById(`photo-${id}`) : null;
    card?.scrollIntoView({ block: "nearest" });
    card?.focus({ preventScroll: true });
  }, [detailPhoto]);

  // Links from city, decade, theme and subject pages land here pre-filtered:
  // ?city= ?tag= ?theme= ?place= ?from=&to= ?q= and ?photo=<8 hex> (focus on the map).
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const c = sp.get("city");
    if (c) setCity(c);
    const tg = sp.get("tag");
    if (tg) setTag(tg);
    for (const kind of ["metier", "photographe", "personne", "collection", "rue", "format", "type"]) {
      const v = sp.get(kind);
      if (v) setFacet({ kind, slug: v });
    }
    const q = sp.get("q");
    if (q) setQuery(q);
    const pl = sp.get("place");
    if (pl) setPlace(pl);
    const th = sp.get("theme");
    if (th) {
      const cat = CATEGORIES.find((x) => categoryKey(x) === categoryKey(th));
      if (cat) setActiveCategories(new Set([cat]));
    }
    const f = Number(sp.get("from"));
    const to = Number(sp.get("to"));
    if (f || to) {
      const from = f && f >= yearMin ? f : yearMin;
      setRange({ from, to: to && to <= yearMax ? Math.max(to, from) : yearMax });
    }
    const ph = sp.get("photo")?.toLowerCase();
    const focusOn = (list: Photo[]) => {
      const p = ph ? list.find((x) => x.id.toLowerCase().startsWith(ph)) : undefined;
      if (p) setFocus({ photo: p, nonce: 1 });
      return Boolean(p);
    };
    const found = focusOn(photos);

    // Photos added, edited or withdrawn since this page was built.
    if (since) {
      fetch(`/api/photo-changes?since=${encodeURIComponent(since)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { photos: Photo[]; removed: string[] } | null) => {
          if (!d || d.photos.length + d.removed.length === 0) return;
          const drop = new Set([...d.removed, ...d.photos.map((p) => p.id)]);
          setPhotos((cur) => [...d.photos, ...cur.filter((p) => !drop.has(p.id))]);
          if (!found) focusOn(d.photos);
        })
        .catch(() => {
          /* offline: the built archive stays on screen */
        });
    }
    // Read once on arrival only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Distinct values for the browse dropdowns.
  const cities = useMemo(
    () =>
      Array.from(new Set(photos.map((p) => p.city).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [photos],
  );
  const tags = useMemo(
    () =>
      Array.from(new Set(photos.flatMap((p) => p.tags).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [photos],
  );
  const publishers = useMemo(
    () =>
      Array.from(
        new Set(photos.map((p) => p.uploaderName).filter((n): n is string => Boolean(n))),
      ).sort((a, b) => a.localeCompare(b)),
    [photos],
  );

  // Search without accents or capitals: "hotel excelsior" finds "Hôtel Excelsior".
  const words = useMemo(() => fold(query).split(" ").filter(Boolean), [query]);
  const searching = words.length > 0;
  const texts = useMemo(
    () =>
      searching
        ? new Map(
            photos.map((p) => [
              p.id,
              fold(
                [p.title, p.description, p.city, p.region, p.uploaderName, p.source, p.year, ...p.tags, ...p.categories]
                  .filter(Boolean)
                  .join(" "),
              ),
            ]),
          )
        : null,
    [photos, searching],
  );

  // The catalogue of places, read at the first search or place filter.
  const { data: index } = usePlaceIndex(searching || place !== "");
  const placeAt = index && place ? index.places.findIndex((x) => x.s === place) : -1;
  const suggestions = useMemo(() => {
    if (!index || !searching) return [];
    const first = words.join(" ");
    const starts = (x: { fr: string; en: string; ar: string }) =>
      [x.fr, x.en, x.ar].some((n) => ` ${fold(n)}`.includes(` ${first}`)) ? 0 : 1;
    return index.places
      .filter((x) => hasWords(x.q, words))
      .sort((a, b) => starts(a) - starts(b) || b.n - a.n)
      .slice(0, 5);
  }, [index, searching, words]);

  const filtered = useMemo(() => {
    const tagL = tag.toLowerCase();
    const cityL = city.toLowerCase();
    const kept = photos.filter((p) => {
      if (placeAt >= 0 && !index!.of[p.id.slice(0, 8).toLowerCase()]?.includes(placeAt)) return false;
      if (p.year != null && (p.year < range.from || p.year > range.to)) return false;
      if (cityL && p.city.toLowerCase() !== cityL) return false;
      if (tagL && !p.tags.some((t) => t.toLowerCase() === tagL)) return false;
      if (publisher && p.uploaderName !== publisher) return false;
      if (facet && !hasFacet(p, facet.kind, facet.slug)) return false;
      if (activeCategories.size > 0) {
        if (!p.categories.some((c) => activeCategories.has(c))) return false;
      }
      if (texts && !hasWords(texts.get(p.id) ?? "", words)) return false;
      return true;
    });
    if (placeAt >= 0) kept.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.title.localeCompare(b.title, "fr") || a.id.localeCompare(b.id));
    return kept;
  }, [photos, texts, words, range, activeCategories, city, tag, publisher, facet, index, placeAt]);

  // The map goes to the place it is asked for.
  const shownPlace = useRef("");
  useEffect(() => {
    if (placeAt < 0 || shownPlace.current === place || !filtered.length) return;
    shownPlace.current = place;
    const cover = index!.places[placeAt].th;
    const p = filtered.find((x) => x.thumbnailUrl === cover) ?? filtered[0];
    setFocus((f) => ({ photo: p, nonce: (f?.nonce ?? 0) + 1 }));
  }, [placeAt, place, filtered, index]);

  // Keep the featured index valid as the filtered set changes.
  useEffect(() => {
    setFeatured(0);
  }, [query, range, activeCategories, city, tag, publisher, placeAt]);

  const featuredPhoto = filtered[featured] ?? null;
  const hasBrowseFilter = Boolean(city || tag || publisher || placeAt >= 0);

  function toggleCategory(c: Category) {
    setActiveCategories((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });
  }

  function step(dir: 1 | -1) {
    if (filtered.length === 0) return;
    setFeatured((i) => (i + dir + filtered.length) % filtered.length);
  }

  function showOnMap(photo: Photo) {
    closeDetail();
    setView("map");
    setFocus((f) => ({ photo, nonce: (f?.nonce ?? 0) + 1 }));
  }

  // When a marker is selected on the map, move the featured panel to that photo
  // so both sides of the page stay in sync.
  const syncFeatured = useCallback(
    (photo: Photo) => {
      const idx = filtered.findIndex((p) => p.id === photo.id);
      if (idx >= 0) setFeatured(idx);
    },
    [filtered],
  );

  function browseBy(setter: (v: string) => void, value: string) {
    setter(value);
    closeDetail();
    setView("gallery");
  }

  // ---- Reusable nav links ----
  const navLinks = (
    <>
      <Link href="/cities" className="text-sepia-700 hover:text-sepia-900">
        {tn("cities")}
      </Link>
      <Link href="/places" className="text-sepia-700 hover:text-sepia-900">
        {tn("places")}
      </Link>
      <Link href="/decades" className="text-sepia-700 hover:text-sepia-900">
        {tn("decades")}
      </Link>
      <Link href="/themes" className="text-sepia-700 hover:text-sepia-900">
        {tn("themes")}
      </Link>
      <Link href="/topics" className="text-sepia-700 hover:text-sepia-900">
        {tn("topics")}
      </Link>
      <Link href="/art-deco" className="text-sepia-700 hover:text-sepia-900">
        {tn("artDeco")}
      </Link>
      <Link href="/about" className="text-sepia-700 hover:text-sepia-900">
        {tc("about")}
      </Link>
      <Link href="/contribute" className="text-sepia-700 hover:text-sepia-900">
        {tc("contribute")}
      </Link>
      {authEnabled && user ? (
        <>
          <Link
            href="/profile"
            className="inline-block max-w-[140px] truncate align-middle text-sepia-700 hover:text-sepia-900"
            title={user.email ?? ""}
          >
            {user.email}
          </Link>
          <button
            onClick={() => getSupabaseBrowser()?.auth.signOut()}
            className="rounded-full bg-sepia-100 px-3 py-1 text-sepia-800 hover:bg-sepia-200"
          >
            {tc("signOut")}
          </button>
        </>
      ) : (
        <>
          <Link href="/login" className="text-sepia-700 hover:text-sepia-900">
            {tc("signIn")}
          </Link>
          <Link
            href="/signup"
            className="rounded-full bg-sepia-100 px-3 py-1 text-sepia-800 hover:bg-sepia-200"
          >
            {tc("signUp")}
          </Link>
        </>
      )}
    </>
  );

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-parchment lg:flex-row">
      {/* ---------------- Sidebar / mobile top panel ---------------- */}
      <aside className="flex max-h-[58vh] w-full shrink-0 flex-col overflow-y-auto border-b border-sepia-200 lg:h-dvh lg:max-h-none lg:w-[36%] lg:max-w-md lg:shrink lg:border-b-0 lg:border-e">
        {/* Top bar */}
        <div className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-6 lg:flex-col">
          <Link href="/" aria-label="MAPMA home" className="min-w-0 lg:shrink-0">
            <Logo size={28} tagline taglineText={t("tagline")} />
          </Link>
          {/* Desktop nav */}
          <nav className="hidden min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs lg:flex">
            {navLinks}
            <LanguageSwitcher />
          </nav>
          {/* Mobile controls: always-visible language switcher + menu toggle */}
          <div className="flex shrink-0 items-center gap-2 lg:hidden">
            <LanguageSwitcher />
            <button
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Menu"
              className="rounded-full border border-sepia-200 p-2 text-sepia-700"
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile dropdown menu */}
        {menuOpen && (
          <nav className="flex flex-col gap-2 border-b border-sepia-200 px-4 py-3 text-sm lg:hidden">
            {navLinks}
          </nav>
        )}

        {/* Hero: short on phones so the map stays visible, full on desktop.
            In the phone gallery it leaves the room to the photos. */}
        <div className={cn("px-4 pt-3 sm:px-6 lg:block lg:pt-4", view === "gallery" && "hidden")}>
          <h1 className="font-display text-lg leading-tight text-ink lg:text-2xl">
            {t("heroTitle")}
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-ink/70 lg:hidden">{t("heroShort")}</p>
          <p className="mt-2 hidden text-sm leading-relaxed text-ink/70 lg:block">
            {t("heroBody")}
          </p>
        </div>

        {/* Phones: a strip of real photo links, so a first visit sees photos */}
        {filtered.length > 0 && view === "map" && (
          <ul
            aria-label={t("recent")}
            className="flex gap-2 overflow-x-auto px-4 pt-3 sm:px-6 lg:hidden"
          >
            {filtered.slice(0, 10).map((p) => (
              <li key={p.id} className="shrink-0">
                <a
                  href={localePath(locale, photoPath(p))}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                    e.preventDefault();
                    openDetail(p);
                  }}
                  className="block w-24 overflow-hidden rounded-md border border-sepia-200 bg-white"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.thumbnailUrl}
                    alt={p.year ? `${p.title}, ${p.year}` : p.title}
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover"
                  />
                </a>
              </li>
            ))}
          </ul>
        )}

        {/* Controls */}
        <div className="flex flex-col gap-3 p-4 sm:px-6 lg:pt-4">
          {/* View toggle */}
          <div className="flex rounded-full border border-sepia-200 bg-white/60 p-1 text-sm">
            <button
              onClick={() => setView("map")}
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 transition",
                view === "map" ? "bg-sepia-700 text-parchment" : "text-sepia-700",
              )}
            >
              <MapIcon className="h-4 w-4" /> {t("viewMap")}
            </button>
            <button
              onClick={() => setView("gallery")}
              className={cn(
                "flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 transition",
                view === "gallery" ? "bg-sepia-700 text-parchment" : "text-sepia-700",
              )}
            >
              <LayoutGrid className="h-4 w-4" /> {t("viewGallery")}
            </button>
          </div>

          {/* Search */}
          <div className="flex items-center gap-2 rounded-full border border-sepia-200 bg-white/60 px-3 py-2">
            <Search className="h-4 w-4 shrink-0 text-sepia-600" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("searchPlaceholder")}
              className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink/40"
            />
          </div>

          {/* Buildings and places that answer the search: each has all its photos by date */}
          {suggestions.length > 0 && (
            <div className="rounded-lg border border-sepia-200 bg-white/70">
              <p className="px-3 pt-2 text-xs text-sepia-700">{tb("catalogue")}</p>
              <ul className="py-1">
                {suggestions.map((x) => (
                  <li key={x.s}>
                    <Link
                      href={`/place/${x.s}`}
                      prefetch={false}
                      className="group flex items-center gap-3 px-3 py-1.5 hover:bg-sepia-100"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={x.th} alt="" className="h-11 w-14 shrink-0 rounded object-cover" />
                      <span className="min-w-0 text-sm leading-snug">
                        <span className="block font-medium text-ink group-hover:underline">{nameIn(x, locale)}</span>
                        <span className="block text-xs text-sepia-700">
                          {x.c}, {tb("count", { count: x.n })}
                          {x.f != null && `, ${x.f === x.t ? x.f : tb("range", { from: x.f, to: x.t ?? "" })}`}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Active browse-filter chips */}
          {hasBrowseFilter && (
            <div className="flex flex-wrap gap-1.5 text-xs">
              {placeAt >= 0 && (
                <FilterChip
                  label={t("filterPlace", { value: nameIn(index!.places[placeAt], locale) })}
                  onClear={() => setPlace("")}
                />
              )}
              {city && (
                <FilterChip label={t("filterCity", { value: city })} onClear={() => setCity("")} />
              )}
              {tag && (
                <FilterChip label={t("filterTag", { value: tag })} onClear={() => setTag("")} />
              )}
              {facet && (
                <FilterChip
                  label={t("filterTag", { value: facetName(photos, facet.kind, facet.slug) })}
                  onClear={() => setFacet(null)}
                />
              )}
              {publisher && (
                <FilterChip
                  label={t("filterBy", { value: publisher })}
                  onClear={() => setPublisher("")}
                />
              )}
            </div>
          )}

          {/* Filters toggle (mobile only) */}
          <button
            onClick={() => setFiltersOpen((v) => !v)}
            className="flex items-center justify-between rounded-lg border border-sepia-200 bg-white/60 px-3 py-2 text-sm text-sepia-700 lg:hidden"
          >
            <span>{t("filtersBrowse")}</span>
            <ChevronRight
              className={cn("h-4 w-4 transition-transform", filtersOpen && "rotate-90")}
            />
          </button>

          {/* Filter panel (collapsible on mobile, always shown on desktop) */}
          <div className={cn("flex-col gap-3", filtersOpen ? "flex" : "hidden", "lg:flex")}>
            <BrowseSelect
              label={t("selectCity")}
              allLabel={t("all")}
              value={city}
              options={cities}
              onChange={setCity}
            />
            <BrowseSelect
              label={t("selectTag")}
              allLabel={t("all")}
              value={tag}
              options={tags}
              onChange={setTag}
            />
            {publishers.length > 0 && (
              <BrowseSelect
                label={t("selectPublisher")}
                allLabel={t("all")}
                value={publisher}
                options={publishers}
                onChange={setPublisher}
              />
            )}

            {/* Categories */}
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((c) => {
                const active = activeCategories.has(c);
                return (
                  <button
                    key={c}
                    onClick={() => toggleCategory(c)}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs transition",
                      active
                        ? "bg-sepia-700 text-parchment"
                        : "bg-sepia-100 text-sepia-700 hover:bg-sepia-200",
                    )}
                  >
                    {tcat(categoryKey(c))}
                  </button>
                );
              })}
            </div>

            {/* Timeline */}
            <TimelineFilter
              min={yearMin}
              max={yearMax}
              from={range.from}
              to={range.to}
              onChange={setRange}
            />

            {/* Upload CTA */}
            <Link
              href="/upload"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-sepia-700 px-4 py-2.5 text-sm font-medium text-parchment transition hover:bg-sepia-800"
            >
              <Upload className="h-4 w-4" /> {t("uploadCta")}
            </Link>
          </div>

          {/* Counter */}
          <div className="text-xs text-ink/60">
            {t("showing", { count: filtered.length, total: photos.length })}
          </div>
        </div>

        {/* Featured photo — desktop only */}
        {featuredPhoto && (
          <div className="mt-auto hidden p-6 pt-2 lg:block">
            <figure className="overflow-hidden rounded-lg border border-sepia-200 bg-white shadow-frame">
              <button onClick={() => openDetail(featuredPhoto)} className="block w-full cursor-zoom-in">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={featuredPhoto.imageUrl}
                  alt={featuredPhoto.title}
                  className="aspect-[3/2] w-full object-cover"
                />
              </button>
              <figcaption className="px-4 py-3 text-center">
                <div className="font-display text-base leading-snug text-ink">
                  {featuredPhoto.title}
                </div>
                <div className="mt-0.5 text-xs text-sepia-600">
                  {featuredPhoto.city}
                  {featuredPhoto.year ? ` · ${featuredPhoto.year}` : ""}
                </div>
              </figcaption>
              <div className="flex items-center justify-between border-t border-sepia-100 px-4 py-2 text-xs text-sepia-600">
                <button onClick={() => step(-1)} className="flex items-center gap-1 hover:text-sepia-800">
                  <ChevronLeft className="h-4 w-4" /> {t("back")}
                </button>
                <span className="tabular-nums">
                  {filtered.length === 0 ? 0 : featured + 1} / {filtered.length}
                </span>
                <button onClick={() => step(1)} className="flex items-center gap-1 hover:text-sepia-800">
                  {t("next")} <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </figure>
          </div>
        )}
      </aside>

      {/* ---------------- Main: map (always mounted) with gallery overlay ---------------- */}
      <main className="relative min-h-0 flex-1">
        <div className="absolute inset-0 p-2 sm:p-3">
          <div className="h-full w-full overflow-hidden rounded-xl border border-sepia-300 shadow-frame">
            <MoroccoMap
              photos={filtered}
              onOpenDetail={openDetail}
              onSelectPhoto={syncFeatured}
              focusPhoto={focus?.photo ?? null}
              focusNonce={focus?.nonce ?? 0}
            />
          </div>
        </div>
        {view === "gallery" && (
          <div className="absolute inset-0 z-10 bg-parchment">
            <GalleryGrid photos={filtered} onOpen={openDetail} />
          </div>
        )}
      </main>

      {/* ---------------- Photo detail overlay ---------------- */}
      {detailPhoto && (
        <PhotoDetail
          photo={detailPhoto}
          all={photos}
          sequence={series ?? filtered}
          onClose={closeDetail}
          onShowOnMap={showOnMap}
          onOpenPhoto={openDetail}
          onOpenSeries={(list, p) => {
            setSeries(list);
            openDetail(p);
          }}
          onSelectCity={(c) => browseBy(setCity, c)}
          onSelectTag={(t) => browseBy(setTag, t)}
          onSelectPublisher={(n) => browseBy(setPublisher, n)}
        />
      )}
    </div>
  );
}

// ---- Small presentational helpers ----
function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-sepia-700 px-2.5 py-1 text-parchment">
      {label}
      <button onClick={onClear} aria-label={`Clear ${label}`} className="hover:opacity-80">
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function BrowseSelect({
  label,
  allLabel,
  value,
  options,
  onChange,
}: {
  label: string;
  allLabel: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-xs text-ink/60">
      <span className="w-16 shrink-0">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-sepia-200 bg-white px-2 py-1.5 text-sm text-ink outline-none focus:border-sepia-400"
      >
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Does the photo carry this tag (trade, credit, person, series, format, kind)? */
function hasFacet(p: Photo, kind: string, slug: string): boolean {
  switch (kind) {
    case "metier":
      return (p.trades ?? []).includes(slug);
    case "personne":
      return (p.people ?? []).includes(slug);
    case "photographe":
      return [p.photographer, p.publisher].some((n) => !!n && slugify(n) === slug);
    case "collection":
      return !!p.collection && slugify(p.collection) === slug;
    case "rue":
      return !!p.street && `${slugify(p.street)}-${slugify(p.city ?? "")}` === slug;
    case "format":
      return p.orientation === slug;
    case "type":
      return p.kind === slug;
    default:
      return true;
  }
}

/** Name of a tag as printed on its photos, for the filter label. */
function facetName(photos: Photo[], kind: string, slug: string): string {
  if (kind === "rue") {
    for (const p of photos) {
      if (p.street && `${slugify(p.street)}-${slugify(p.city ?? "")}` === slug) return `${p.street}, ${p.city}`;
    }
  }
  if (kind === "photographe" || kind === "collection") {
    for (const p of photos) {
      for (const n of kind === "collection" ? [p.collection] : [p.photographer, p.publisher]) {
        if (n && slugify(n) === slug) return n;
      }
    }
  }
  return slug.replace(/-/g, " ");
}
