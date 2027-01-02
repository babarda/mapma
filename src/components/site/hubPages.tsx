import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Map as MapIcon } from "lucide-react";

import { Link } from "@/i18n/navigation";
import { getPlaces, placeName } from "@/lib/places";
import { fold } from "@/lib/placeTypes";
import { getIndex, paginate, MIN_TOPIC, PAGE_SIZE, type ArchiveIndex, type Hub } from "@/lib/archive";
import {
  absoluteUrl,
  alternatesFor,
  decadeOf,
  decadeSlug,
  localePath,
  photoPath,
  slugify,
} from "@/lib/seo";
import { shareMeta } from "@/lib/share";
import { personnageOf, tradeLabel } from "@/lib/facets";
import {
  Breadcrumbs,
  HubList,
  JsonLd,
  Pager,
  PageShell,
  PhotoGrid,
  SiteFooter,
  SiteHeader,
} from "./SiteChrome";

export type HubKind =
  | "city"
  | "decade"
  | "theme"
  | "topic"
  | "contributor"
  | "metier"
  | "photographe"
  | "personne"
  | "collection"
  | "rue"
  | "format"
  | "type";

const KIND = {
  city: { list: "cities", base: "/city/", index: "/cities", nav: "cities" },
  decade: { list: "decades", base: "/decade/", index: "/decades", nav: "decades" },
  theme: { list: "themes", base: "/theme/", index: "/themes", nav: "themes" },
  topic: { list: "topics", base: "/topic/", index: "/topics", nav: "topics" },
  contributor: { list: "contributors", base: "/contributor/", index: "/contributors", nav: "contributors" },
  metier: { list: "metiers", base: "/metier/", index: "/metiers", nav: "metiers" },
  photographe: { list: "photographes", base: "/photographe/", index: "/photographes", nav: "photographes" },
  personne: { list: "personnes", base: "/personne/", index: "/personnes", nav: "personnes" },
  collection: { list: "collections", base: "/collection/", index: "/collections", nav: "collections" },
  rue: { list: "rues", base: "/rue/", index: "/rues", nav: "rues" },
  format: { list: "formats", base: "/format/", index: "/formats", nav: "formats" },
  type: { list: "types", base: "/type/", index: "/types", nav: "types" },
} as const;

type Tr = Awaited<ReturnType<typeof getTranslations>>;

async function translators(locale: string) {
  return {
    t: await getTranslations({ locale, namespace: "Hub" }),
    tn: await getTranslations({ locale, namespace: "Nav" }),
    tcat: await getTranslations({ locale, namespace: "Categories" }),
  };
}

function hubs(idx: ArchiveIndex, kind: HubKind): Hub[] {
  return idx[KIND[kind].list];
}

/** Display name of a hub in the page language. */
function displayName(kind: HubKind, h: Hub, t: Tr, tcat: Tr, locale = "fr"): string {
  if (kind === "decade") return t("decadeLabel", { decade: Number(h.name) });
  if (kind === "theme") return tcat(h.slug);
  if (kind === "metier") return tradeLabel(h.slug, locale);
  if (kind === "rue") return `${h.name}, ${h.photos[0]?.city ?? ""}`;
  if (kind === "format") return t(`format_${h.slug}`);
  if (kind === "type") return t(`type_${h.slug}`);
  return h.name;
}

/** A credit page names a publisher when the photos credit the name as publisher. */
function creditRole(h: Hub): "publisher" | "photographer" {
  const pub = h.photos.filter((p) => p.publisher === h.name).length;
  return pub > h.photos.length / 2 ? "publisher" : "photographer";
}

function citiesIn(photos: Hub["photos"]): number {
  return new Set(photos.map((p) => p.city)).size;
}

function texts(kind: HubKind, h: Hub, t: Tr, tcat: Tr, locale = "fr") {
  const v = {
    count: h.photos.length,
    from: h.from ?? "?",
    to: h.to ?? "?",
    one: h.from === h.to ? "yes" : "no",
  };
  switch (kind) {
    case "city":
      return { title: t("cityTitle", { city: h.name }), intro: t("cityIntro", { ...v, city: h.name }) };
    case "decade":
      return {
        title: t("decadeTitle", { decade: Number(h.name) }),
        intro: t("decadeIntro", { ...v, cities: citiesIn(h.photos) }),
      };
    case "theme":
      return {
        title: t("themeTitle", { theme: tcat(h.slug) }),
        intro: t("themeIntro", { ...v, theme: tcat(h.slug) }),
      };
    case "topic":
      return { title: t("topicTitle", { topic: h.name }), intro: t("topicIntro", { ...v, topic: h.name }) };
    case "contributor":
      return {
        title: t("contributorTitle", { name: h.name }),
        intro: t("contributorIntro", { ...v, name: h.name }),
      };
    case "metier": {
      const trade = tradeLabel(h.slug, locale);
      return { title: t("metierTitle", { trade }), intro: t("metierIntro", { ...v, trade }) };
    }
    case "photographe": {
      const role = creditRole(h);
      return { title: t("photographeTitle", { name: h.name, role }), intro: t("photographeIntro", { ...v, name: h.name, role }) };
    }
    case "personne":
      return { title: t("personneTitle", { name: h.name }), intro: t("personneIntro", { ...v, name: h.name }) };
    case "collection":
      return { title: t("collectionTitle", { name: h.name }), intro: t("collectionIntro", { ...v, name: h.name, cities: citiesIn(h.photos) }) };
    case "rue": {
      const city = h.photos[0]?.city ?? "";
      const olds = Array.from(new Set(h.photos.map((p) => p.street_old).filter((x): x is string => !!x)));
      // French article and kind from the street word: le Boulevard, la Rue, l'Avenue; a Place is a square.
      const w = fold(h.name).split(/[\s-]/)[0];
      const what = /^(place|square|rond|parc|jardin|plaza)$/.test(w) ? "square" : "street";
      const art = /^[aeiouyh]/.test(w) ? "l'" : /^(rue|place|route|corniche|plaza|calle|avenida)$/.test(w) ? "la " : "le ";
      return {
        title: t("rueTitle", { street: h.name, city, what }),
        intro: t("rueIntro", { ...v, street: h.name, city, art, hasOld: olds.length ? "yes" : "no", old: olds.join(", ") }),
      };
    }
    case "format": {
      const format = t(`format_${h.slug}`);
      return { title: t("formatTitle", { format }), intro: t("formatIntro", { ...v, format }) };
    }
    case "type": {
      const type = t(`type_${h.slug}`);
      return { title: t("typeTitle", { type }), intro: t("typeIntro", { ...v, type }) };
    }
  }
}

/** Map link pre-filtered on this hub (read by the home page). */
function mapHref(kind: HubKind, h: Hub): string {
  switch (kind) {
    case "city":
      return `/?city=${encodeURIComponent(h.name)}`;
    case "decade":
      return `/?from=${h.name}&to=${Number(h.name) + 9}`;
    case "theme":
      return `/?theme=${encodeURIComponent(h.name)}`;
    case "topic":
      return `/?tag=${encodeURIComponent(h.photos[0]?.tags.find((x) => slugify(x) === h.slug) ?? h.name)}`;
    case "contributor":
      return `/?q=${encodeURIComponent(h.name)}`;
    default:
      return `/?${kind}=${encodeURIComponent(h.slug)}`;
  }
}

// ---------------------------------------------------------------------------
// Static export: the slugs (and pages 2..N) of every hub
// ---------------------------------------------------------------------------
const ALL_KINDS: HubKind[] = ["city", "decade", "theme", "topic", "contributor", "metier", "photographe", "personne", "collection", "rue", "format", "type"];

export async function hubStaticParams(kind: HubKind, _locale?: string) {
  const idx = await getIndex();
  return hubs(idx, kind).map((h) => ({ slug: h.slug }));
}

export async function hubPageStaticParams() {
  const idx = await getIndex();
  const out: { kind: HubKind; slug: string; page: string }[] = [];
  for (const kind of ALL_KINDS) {
    for (const h of hubs(idx, kind)) {
      const total = Math.ceil(h.photos.length / PAGE_SIZE);
      for (let p = 2; p <= total; p++) out.push({ kind, slug: h.slug, page: String(p) });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Detail page (one city, decade, theme, subject or contributor)
// ---------------------------------------------------------------------------
export async function hubDetailMetadata(
  kind: HubKind,
  locale: string,
  slug: string,
  pageParam?: string | string[],
): Promise<Metadata> {
  const idx = await getIndex();
  const h = hubs(idx, kind).find((x) => x.slug === slug);
  if (!h) return {};
  const { t, tcat } = await translators(locale);
  const { title, intro } = texts(kind, h, t, tcat, locale);
  const { page } = paginate(h.photos, pageParam);
  const path = `${KIND[kind].base}${slug}${page > 1 ? `?page=${page}` : ""}`;
  // A subject that repeats a facet page names that page as canonical.
  const same = kind === "topic" ? idx.topicSameAs.get(slug) : undefined;
  return {
    title: page > 1 ? `${title} (${t("page", { page, total: Math.ceil(h.photos.length / 48) })})` : title,
    description: intro.length > 158 ? `${intro.slice(0, 155).replace(/\s+\S*$/, "")}...` : intro,
    alternates: alternatesFor(locale, same ?? path),
    ...shareMeta({
      locale,
      path,
      title,
      description: intro,
      image: h.photos[0] ? { url: h.photos[0].imageUrl, alt: h.photos[0].title } : undefined,
    }),
  };
}

export async function HubDetail({
  kind,
  locale,
  slug,
  pageParam,
}: {
  kind: HubKind;
  locale: string;
  slug: string;
  pageParam?: string | string[];
}) {
  setRequestLocale(locale);
  const idx = await getIndex();
  const h = hubs(idx, kind).find((x) => x.slug === slug);
  if (!h) notFound();
  const { t, tn, tcat } = await translators(locale);
  const { title, intro } = texts(kind, h, t, tcat, locale);
  const { page, total, items } = paginate(h.photos, pageParam);
  const personnage = kind === "metier" || kind === "personne" ? personnageOf(kind, h.slug) : null;
  const cfg = KIND[kind];

  // Side facts: decades, cities and subjects inside this hub.
  const decadeCounts = new Map<number, number>();
  const cityCounts = new Map<string, number>();
  const topicCounts = new Map<string, number>();
  for (const p of h.photos) {
    const d = decadeOf(p);
    if (d != null) decadeCounts.set(d, (decadeCounts.get(d) ?? 0) + 1);
    cityCounts.set(p.city, (cityCounts.get(p.city) ?? 0) + 1);
    for (const tag of p.tags) {
      const s = slugify(tag);
      if (idx.topicSlugs.has(s) && !(kind === "topic" && s === h.slug) && idx.topicSameAs.get(s) !== `${KIND[kind].base}${h.slug}`) {
        topicCounts.set(s, (topicCounts.get(s) ?? 0) + 1);
      }
    }
  }
  const decadeLinks = Array.from(decadeCounts.entries())
    .sort((a, b) => a[0] - b[0])
    .filter(([d]) => idx.decades.some((x) => x.slug === decadeSlug(d)))
    .map(([d, n]) => ({ href: `/decade/${decadeSlug(d)}`, name: t("decadeLabel", { decade: d }), count: n }));
  const cityLinks = Array.from(cityCounts.entries())
    .filter(([c]) => idx.citySlug.has(c))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([c, n]) => ({ href: `/city/${idx.citySlug.get(c)}`, name: c, count: n }));
  const topicLinks = Array.from(topicCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 18)
    .map(([s, n]) => ({
      href: idx.topicSameAs.get(s) ?? `/topic/${s}`,
      name: idx.topics.find((x) => x.slug === s)?.name ?? s,
      count: n,
    }));

  // A subject that is a place of the catalogue: all its photos are there, by date.
  const name = fold(h.name);
  const main = [...cityCounts].sort((a, b) => b[1] - a[1])[0]?.[0];
  const place =
    kind === "topic"
      ? (await getPlaces()).list.find((x) => x.city === main && x.alias.includes(name))
      : undefined;
  const tb = await getTranslations({ locale, namespace: "Place" });

  const url = absoluteUrl(locale, `${cfg.base}${slug}`);
  const ld = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": url,
    url,
    name: title,
    description: intro,
    isPartOf: { "@type": "WebSite", name: "MAPMA", url: "https://mapma.org/" },
    ...(kind === "city"
      ? { about: { "@type": "Place", name: h.name, address: { "@type": "PostalAddress", addressLocality: h.name, addressCountry: "MA" } } }
      : {}),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: h.photos.length,
      itemListElement: items.slice(0, 24).map((p, i) => ({
        "@type": "ListItem",
        position: (page - 1) * 48 + i + 1,
        url: absoluteUrl(locale, photoPath(p)),
        name: p.title,
      })),
    },
  };

  return (
    <>
      <SiteHeader locale={locale} active={cfg.nav} />
      <PageShell>
        <Breadcrumbs
          locale={locale}
          items={[
            { name: tn("home"), href: "/" },
            { name: tn(cfg.nav), href: cfg.index },
            { name: displayName(kind, h, t, tcat, locale) },
          ]}
        />
        <h1 className="mt-4 font-display text-3xl leading-tight text-ink sm:text-4xl">{title}</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink/75">{intro}</p>
        <a
          href={`${localePath(locale, "/")}${mapHref(kind, h).slice(1)}`}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-sepia-700 px-4 py-2 text-sm font-medium text-parchment transition hover:bg-sepia-800"
        >
          <MapIcon className="h-4 w-4" /> {t("seeOnMap")}
        </a>
        {personnage && (
          <p className="mt-4 text-sm">
            <Link
              href={`/personnages/${personnage}`}
              className="inline-block py-1.5 text-ink underline decoration-sepia-300 underline-offset-4 hover:decoration-ink"
            >
              {t("personnageLink")}
            </Link>
          </p>
        )}
        {place && (
          <p className="mt-4 text-sm">
            <Link
              href={`/place/${place.slug}`}
              className="inline-block py-1.5 text-ink underline decoration-sepia-300 underline-offset-4 hover:decoration-ink"
            >
              {tb("allOfPlace", { name: placeName(place, locale), count: place.photos.length })}
            </Link>
          </p>
        )}

        <div className="mt-8">
          <PhotoGrid photos={items} eager={8} />
          <Pager locale={locale} basePath={`${cfg.base}${slug}`} page={page} total={total} />
        </div>

        <div className="mt-12 grid gap-10 lg:grid-cols-3">
          {kind !== "decade" && decadeLinks.length > 1 && (
            <section>
              <h2 className="font-display text-xl text-ink">{t("byDecade")}</h2>
              <div className="mt-3">
                <HubList items={decadeLinks} />
              </div>
            </section>
          )}
          {kind !== "city" && cityLinks.length > 0 && (
            <section>
              <h2 className="font-display text-xl text-ink">{t("inCities")}</h2>
              <div className="mt-3">
                <HubList items={cityLinks} />
              </div>
            </section>
          )}
          {topicLinks.length > 0 && (
            <section className="lg:col-span-2">
              <h2 className="font-display text-xl text-ink">{t("topTopics")}</h2>
              <div className="mt-3">
                <HubList items={topicLinks} />
              </div>
            </section>
          )}
        </div>
      </PageShell>
      <SiteFooter locale={locale} />
      <JsonLd data={ld} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Index pages (/cities, /decades, /themes, /topics, /contributors)
// ---------------------------------------------------------------------------
async function indexTexts(kind: HubKind, idx: ArchiveIndex, t: Tr) {
  const years = idx.photos.map((p) => p.year).filter((y): y is number => y != null);
  const from = years.length ? Math.min(...years) : "?";
  const to = years.length ? Math.max(...years) : "?";
  switch (kind) {
    case "city":
      return {
        title: t("citiesTitle"),
        intro: t("citiesIntro", { count: idx.photos.length, cities: idx.cities.length }),
      };
    case "decade":
      return { title: t("decadesTitle"), intro: t("decadesIntro", { from, to }) };
    case "theme":
      return { title: t("themesTitle"), intro: t("themesIntro") };
    case "topic":
      return { title: t("topicsTitle"), intro: t("topicsIntro", { min: MIN_TOPIC }) };
    case "contributor":
      return { title: t("contributorsTitle"), intro: t("contributorsIntro") };
    case "metier":
      return { title: t("metiersTitle"), intro: t("metiersIntro") };
    case "photographe":
      return { title: t("photographesTitle"), intro: t("photographesIntro") };
    case "personne":
      return { title: t("personnesTitle"), intro: t("personnesIntro") };
    case "collection":
      return { title: t("collectionsTitle"), intro: t("collectionsIntro") };
    case "rue":
      return { title: t("ruesTitle"), intro: t("ruesIntro") };
    case "format":
      return { title: t("formatsTitle"), intro: t("formatsIntro") };
    case "type":
      return { title: t("typesTitle"), intro: t("typesIntro") };
  }
}

export async function hubIndexMetadata(kind: HubKind, locale: string): Promise<Metadata> {
  const idx = await getIndex();
  const { t } = await translators(locale);
  const { title, intro } = await indexTexts(kind, idx, t);
  return {
    title,
    description: intro,
    alternates: alternatesFor(locale, KIND[kind].index),
    ...shareMeta({ locale, path: KIND[kind].index, title, description: intro }),
  };
}

export async function HubIndex({ kind, locale }: { kind: HubKind; locale: string }) {
  setRequestLocale(locale);
  const idx = await getIndex();
  const { t, tn, tcat } = await translators(locale);
  const { title, intro } = await indexTexts(kind, idx, t);
  const cfg = KIND[kind];
  const list = hubs(idx, kind);
  const items = list.map((h) => ({
    href: `${cfg.base}${h.slug}`,
    name: displayName(kind, h, t, tcat, locale),
    count: h.photos.length,
  }));

  // A cover photo per hub for the first 12 (largest) entries.
  const covers = list.slice(0, kind === "decade" ? 20 : 12).map((h) => ({ h, p: h.photos[Math.floor(h.photos.length / 2)] }));

  return (
    <>
      <SiteHeader locale={locale} active={cfg.nav} />
      <PageShell>
        <Breadcrumbs locale={locale} items={[{ name: tn("home"), href: "/" }, { name: tn(cfg.nav) }]} />
        <h1 className="mt-4 font-display text-3xl leading-tight text-ink sm:text-4xl">{title}</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink/75">{intro}</p>

        <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {covers.map(({ h, p }, i) => (
            <li key={h.slug}>
              <Link
                href={`${cfg.base}${h.slug}`}
                className="group block overflow-hidden rounded-lg border border-sepia-200 bg-white shadow-frame transition hover:border-sepia-400"
              >
                {p && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.thumbnailUrl}
                    alt={p.title}
                    loading={i < 8 ? "eager" : "lazy"}
                    className="aspect-[4/3] w-full object-cover"
                  />
                )}
                <span className="flex items-baseline justify-between gap-2 px-3 py-2">
                  <span className="font-display text-base text-ink">{displayName(kind, h, t, tcat, locale)}</span>
                  <span className="text-xs tabular-nums text-sepia-600">{h.photos.length}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>

        {items.length > covers.length && (
          <section className="mt-10">
            <h2 className="font-display text-xl text-ink">
              {kind === "city" ? t("allCities") : kind === "topic" ? t("allTopics") : title}
            </h2>
            <div className="mt-3">
              <HubList items={items} />
            </div>
          </section>
        )}
      </PageShell>
      <SiteFooter locale={locale} />
    </>
  );
}
