// URL, slug and naming rules shared by server pages, the sitemap and the
// client map. Pure functions only (safe in client components).
import type { Category, Photo } from "./types";

export const SITE_URL = "https://mapma.org";
export const SITE_LOCALES = ["en", "fr", "ar"] as const;
export type SiteLocale = (typeof SITE_LOCALES)[number];

/** Lowercase ASCII slug: accents dropped, apostrophes removed, dashes between words. */
export function slugify(s: string): string {
  const out = s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return out || "item";
}

// ---------------------------------------------------------------------------
// Photo URLs: /photo/<title slug>-<first 8 hex of the uuid>
// ---------------------------------------------------------------------------
export function photoSlug(p: Pick<Photo, "id" | "title" | "city">): string {
  let base = slugify(p.title);
  const city = slugify(p.city || "");
  if (city && city !== "item" && !base.includes(city)) base = `${base}-${city}`;
  return `${base.slice(0, 90).replace(/-+$/g, "")}-${p.id.slice(0, 8).toLowerCase()}`;
}

export function photoPath(p: Pick<Photo, "id" | "title" | "city">): string {
  return `/photo/${photoSlug(p)}`;
}

/** The 8-hex id prefix at the end of a photo slug, or null. */
export function photoIdPrefix(slug: string): string | null {
  const m = decodeURIComponent(slug).match(/([0-9a-f]{8})$/i);
  return m ? m[1].toLowerCase() : null;
}

// ---------------------------------------------------------------------------
// Locale-aware paths (English has no prefix, French /fr, Arabic /ar).
// ---------------------------------------------------------------------------
export function localePath(locale: string, path: string): string {
  const p = path === "/" ? "" : path;
  if (locale === "en") return p || "/";
  return `/${locale}${p}`;
}

export function absoluteUrl(locale: string, path: string): string {
  const lp = localePath(locale, path);
  return lp === "/" ? `${SITE_URL}/` : `${SITE_URL}${lp}`;
}

/** Canonical + hreflang block for generateMetadata. */
export function alternatesFor(locale: string, path: string) {
  return {
    canonical: absoluteUrl(locale, path),
    languages: {
      en: absoluteUrl("en", path),
      fr: absoluteUrl("fr", path),
      ar: absoluteUrl("ar", path),
      "x-default": absoluteUrl("en", path),
    },
  };
}

// ---------------------------------------------------------------------------
// Hubs
// ---------------------------------------------------------------------------
export function decadeOf(p: Pick<Photo, "decade" | "year">): number | null {
  if (p.decade != null) return p.decade;
  if (p.year != null) return Math.floor(p.year / 10) * 10;
  return null;
}

export function decadeSlug(d: number): string {
  return `${d}s`;
}

export function parseDecadeSlug(s: string): number | null {
  const m = s.match(/^(\d{4})s$/);
  return m ? Number(m[1]) : null;
}

/** Message key for a category in the "Categories" catalog namespace. */
export function categoryKey(c: Category | string): string {
  return slugify(c);
}

/**
 * The person who shared a photo, read from its source line:
 * "Pascal Plaza (Casablanca Histoire et Architecture)" -> "Pascal Plaza",
 * "Flandrin, via Pascal Plaza" -> "Pascal Plaza".
 */
export function contributorOf(source: string | null): string | null {
  if (!source) return null;
  const via = source.match(/\bvia\s+(.+)$/i);
  const name = (via ? via[1] : source).replace(/\s*\(.*\)\s*$/, "").trim();
  return name || null;
}

// Same town under two spellings or names. Key = slug of the spelling.
const CITY_ALIASES: Record<string, string> = {
  casblanca: "casablanca",
  "el-mansouria": "mansouria",
};

function cityKey(city: string): string {
  const k = slugify(city.trim());
  return CITY_ALIASES[k] ?? k;
}

/**
 * One display name per town: spellings that only differ by accents,
 * apostrophes or a known typo are merged, and the most used spelling wins
 * (Mohammedia 7 + Mohammedia with accent 10 -> the accented one).
 */
export function canonicalizeCities(photos: Photo[]): Photo[] {
  const counts = new Map<string, Map<string, number>>();
  for (const p of photos) {
    const name = (p.city || "").trim();
    if (!name) continue;
    const key = cityKey(name);
    const m = counts.get(key) ?? new Map<string, number>();
    // An alias spelling never wins the display name.
    const isAlias = slugify(name) in CITY_ALIASES;
    m.set(name, (m.get(name) ?? 0) + (isAlias ? 0 : 1));
    counts.set(key, m);
  }
  const display = new Map<string, string>();
  counts.forEach((m, key) => {
    let best = "";
    let bestN = -1;
    m.forEach((n, name) => {
      if (n > bestN) {
        best = name;
        bestN = n;
      }
    });
    display.set(key, best);
  });
  return photos.map((p) => {
    const name = (p.city || "").trim();
    if (!name) return p;
    return { ...p, city: display.get(cityKey(name)) ?? name };
  });
}

/** "c. 1932", "1932" or null. */
export function yearText(p: Pick<Photo, "year" | "yearApproximate">, circa = "c."): string | null {
  if (p.year == null) return null;
  return p.yearApproximate ? `${circa} ${p.year}` : String(p.year);
}

/** JSON for a <script type="application/ld+json">, safe inside HTML. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

// The licence and inventory line that closes a description, e.g.
// "Licence CC BY-SA 4.0, inventaire Dia 247-07533, cadre recadré."
const RIGHTS = /(?:^|(?<=[.!?»"]\s))(?:Section photographique de l.armée, )?(?:[Ll]icence|Domaine public)\b.*$/;

/** The story of a photo, without the licence line. */
export function storyOf(p: Pick<Photo, "description">): string {
  return (p.description ?? "").replace(/\s+/g, " ").trim().replace(RIGHTS, "").trim();
}

/** Source of a photo followed by its licence line: the credit under the picture. */
export function creditOf(p: Pick<Photo, "description" | "source">): string {
  const rights = (p.description ?? "").replace(/\s+/g, " ").trim().match(RIGHTS)?.[0] ?? "";
  if (!p.source) return rights;
  return rights ? `${p.source.replace(/\.$/, "")}. ${rights}` : p.source;
}
