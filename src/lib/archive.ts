import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";

import { listVerifiedPhotos } from "./db";
import { facetKeys } from "./facets";
import type { Category, Photo } from "./types";
import {
  categoryKey,
  contributorOf,
  decadeOf,
  decadeSlug,
  photoIdPrefix,
  slugify,
} from "./seo";

// Minimum photos before a hub gets its own page (thin pages hurt the site).
export const MIN_CITY = 3;
export const MIN_DECADE = 5;
export const MIN_THEME = 3;
export const MIN_TOPIC = 8;
export const MIN_CONTRIBUTOR = 5;
// Facets (31 Dec 2026): a trade, a person or a credit opens a page from 2 photos.
export const MIN_FACET = 2;

// The verified archive, shared by every page for 10 minutes. Falls back to a
// direct read when the data cache refuses the entry (for example over 2 MB).
// The development server stops on an entry over 2 MB, so it reads directly.
const loadArchive =
  process.env.NODE_ENV === "production"
    ? unstable_cache(() => listVerifiedPhotos(), ["mapma-archive-v1"], {
        revalidate: 600,
        tags: ["photos"],
      })
    : listVerifiedPhotos;

export const getArchive = cache(async (): Promise<Photo[]> => {
  try {
    return await loadArchive();
  } catch {
    return listVerifiedPhotos();
  }
});

export interface Hub {
  slug: string;
  name: string;
  photos: Photo[];
  from: number | null;
  to: number | null;
}

function byYear(a: Photo, b: Photo): number {
  const ya = a.year ?? 9999;
  const yb = b.year ?? 9999;
  return ya - yb || a.title.localeCompare(b.title, "fr");
}

function makeHub(slug: string, name: string, photos: Photo[]): Hub {
  const sorted = [...photos].sort(byYear);
  const years = sorted.map((p) => p.year).filter((y): y is number => y != null);
  return {
    slug,
    name,
    photos: sorted,
    from: years.length ? Math.min(...years) : null,
    to: years.length ? Math.max(...years) : null,
  };
}

function group(
  photos: Photo[],
  keysOf: (p: Photo) => { slug: string; name: string }[],
  min: number,
): Hub[] {
  const map = new Map<string, { name: string; photos: Photo[] }>();
  for (const p of photos) {
    for (const k of keysOf(p)) {
      const g = map.get(k.slug) ?? { name: k.name, photos: [] };
      g.photos.push(p);
      map.set(k.slug, g);
    }
  }
  const hubs: Hub[] = [];
  map.forEach((g, slug) => {
    if (g.photos.length >= min) hubs.push(makeHub(slug, g.name, g.photos));
  });
  return hubs.sort((a, b) => b.photos.length - a.photos.length || a.name.localeCompare(b.name));
}

export interface ArchiveIndex {
  photos: Photo[];
  byPrefix: Map<string, Photo>;
  cities: Hub[];
  decades: Hub[];
  themes: Hub[];
  topics: Hub[];
  contributors: Hub[];
  metiers: Hub[];
  photographes: Hub[];
  personnes: Hub[];
  collections: Hub[];
  rues: Hub[];
  formats: Hub[];
  types: Hub[];
  citySlug: Map<string, string>;
  topicSlugs: Set<string>;
  /** Subject slug -> facet page that already holds every one of its photos ("carte-postale" -> /type/carte-postale). */
  topicSameAs: Map<string, string>;
  contributorSlugs: Set<string>;
}

export const getIndex = cache(async (): Promise<ArchiveIndex> => {
  const photos = await getArchive();

  const byPrefix = new Map<string, Photo>();
  for (const p of photos) byPrefix.set(p.id.slice(0, 8).toLowerCase(), p);

  const cities = group(
    photos,
    (p) => (p.city ? [{ slug: slugify(p.city), name: p.city }] : []),
    MIN_CITY,
  );
  const decades = group(
    photos,
    (p) => {
      const d = decadeOf(p);
      return d == null ? [] : [{ slug: decadeSlug(d), name: String(d) }];
    },
    MIN_DECADE,
  ).sort((a, b) => Number(a.name) - Number(b.name));
  const themes = group(
    photos,
    (p) => p.categories.map((c: Category) => ({ slug: categoryKey(c), name: c })),
    MIN_THEME,
  );
  const contributors = group(
    photos,
    (p) => {
      const n = contributorOf(p.source);
      return n ? [{ slug: slugify(n), name: n }] : [];
    },
    MIN_CONTRIBUTOR,
  );

  // Subjects = tags, minus tags that only repeat a city, a contributor or a
  // decade ("Casablanca", "Pascal Plaza", "Annees 1950").
  const allCitySlugs = new Set(photos.map((p) => slugify(p.city || "")));
  const contribNameSlugs = new Set(
    photos.map((p) => contributorOf(p.source)).filter(Boolean).map((n) => slugify(n as string)),
  );
  const topics = group(
    photos,
    (p) => {
      const seen = new Set<string>();
      const out: { slug: string; name: string }[] = [];
      for (const t of p.tags) {
        const s = slugify(t);
        if (seen.has(s)) continue;
        seen.add(s);
        if (allCitySlugs.has(s) || contribNameSlugs.has(s)) continue;
        if (/^annees-\d{4}s?$/.test(s) || /^\d{4}s?$/.test(s)) continue;
        out.push({ slug: s, name: t.trim() });
      }
      return out;
    },
    MIN_TOPIC,
  );

  const metiers = group(photos, (p) => facetKeys(p, "metier"), MIN_FACET);
  const photographes = group(photos, (p) => facetKeys(p, "photographe"), MIN_FACET);
  const personnes = group(photos, (p) => facetKeys(p, "personne"), MIN_FACET);
  const collections = group(photos, (p) => facetKeys(p, "collection"), MIN_FACET);
  const rues = group(photos, (p) => facetKeys(p, "rue"), MIN_FACET);
  const formats = group(photos, (p) => facetKeys(p, "format"), 1);
  const types = group(photos, (p) => facetKeys(p, "type"), 1);

  // A subject that repeats a facet value points to the facet page, only when
  // that page holds every photo of the subject (no photo lost on the way).
  const topicSameAs = new Map<string, string>();
  const families: [Hub[], string][] = [
    [types, "/type/"],
    [photographes, "/photographe/"],
    [collections, "/collection/"],
    [metiers, "/metier/"],
    [personnes, "/personne/"],
  ];
  for (const h of topics) {
    const cands: [Hub, string][] = [];
    for (const [list, base] of families) {
      const f = list.find((x) => x.slug === h.slug);
      if (f) cands.push([f, `${base}${f.slug}`]);
    }
    for (const f of rues) if (slugify(f.name) === h.slug) cands.push([f, `/rue/${f.slug}`]);
    for (const [f, href] of cands) {
      const ids = new Set(f.photos.map((p) => p.id));
      if (h.photos.every((p) => ids.has(p.id))) {
        topicSameAs.set(h.slug, href);
        break;
      }
    }
  }

  return {
    photos,
    byPrefix,
    metiers,
    photographes,
    personnes,
    collections,
    rues,
    formats,
    types,
    cities,
    decades,
    themes,
    topics,
    contributors,
    citySlug: new Map(cities.map((h) => [h.name, h.slug])),
    topicSlugs: new Set(topics.map((h) => h.slug)),
    topicSameAs,
    contributorSlugs: new Set(contributors.map((h) => h.slug)),
  };
});

export async function findPhotoBySlug(slug: string): Promise<Photo | null> {
  const prefix = photoIdPrefix(slug);
  if (!prefix) return null;
  const idx = await getIndex();
  return idx.byPrefix.get(prefix) ?? null;
}

export const PAGE_SIZE = 48;

export function paginate<T>(items: T[], pageParam: string | string[] | undefined) {
  const total = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const raw = Number(Array.isArray(pageParam) ? pageParam[0] : pageParam);
  const page = Number.isFinite(raw) && raw >= 1 ? Math.min(Math.floor(raw), total) : 1;
  return { page, total, items: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) };
}
