import "server-only";

import fs from "node:fs";
import path from "node:path";

import { getArchive } from "./archive";
import { getMap, type MapData } from "./artDeco";
import { creditOf, photoPath, storyOf } from "./seo";
import { fold, nameIn, type PlaceFile, type PlaceIndexFile, type PlaceKind, type PlacePhoto, type PlaceRef } from "./placeTypes";
import type { Photo } from "./types";

// Catalogue of buildings, streets, squares and quarters. content/places.json
// holds the names a place is known by; each build files every photo of the
// archive under its places, so a new photo joins its series on its own.

/** A place gets its page from this number of photos. */
export const MIN_PLACE = 2;

export interface PlaceDef {
  slug: string;
  kind: PlaceKind;
  city: string;
  fr: string;
  en: string;
  ar: string;
  /** Former names. */
  old?: string;
  /** Names to look for, already folded. */
  alias: string[];
  /** Key of the building on the art deco maps. */
  k?: string;
  /** Phrases that look like the place and are something else. */
  without?: string[];
  /** Tags that rule the photo out, or of which one is required. */
  unless?: string[];
  needs?: string[];
  /** Nothing older than this year. */
  after?: number;
  /** Photos filed or left out by hand. */
  add?: string[];
  remove?: string[];
}

export interface PlaceHub extends PlaceDef {
  photos: Photo[];
  from: number | null;
  to: number | null;
  cover: Photo;
  /** Places on the same photos, most frequent first. */
  near: { slug: string; n: number }[];
}

export interface Places {
  list: PlaceHub[];
  bySlug: Map<string, PlaceHub>;
  /** Places of a photo, the one the photo is about first. */
  of: Map<string, PlaceHub[]>;
}

const WIDE: PlaceKind[] = ["place", "rue", "quartier", "port"];
// Names too common in titles: these need the tag.
const TAG_ONLY = new Set(["port-de-casablanca", "front-de-mer-agadir"]);

interface Keys {
  p: Photo;
  city: string;
  tags: Set<string>;
  title: string;
}

/** Position of the place in the title, -1 when only the tags name it, null when it is not there. */
function find(d: PlaceDef, x: Keys, city: string): number | null {
  let title = x.title;
  for (const w of d.without ?? []) title = title.split(` ${w} `).join(" ~ ");
  const at = d.alias.map((a) => title.indexOf(` ${a} `)).filter((i) => i >= 0);
  const inTitle = at.length ? Math.min(...at) : -1;
  if (d.add?.includes(x.p.id)) return inTitle;
  if (x.city !== city || d.remove?.includes(x.p.id)) return null;
  const tagged = d.alias.some((a) => x.tags.has(a));
  const titled = inTitle >= 0 && d.kind !== "quartier" && !TAG_ONLY.has(d.slug);
  if (!tagged && !titled) return null;
  if (d.unless?.some((t) => x.tags.has(t))) return null;
  if (d.needs && !d.needs.some((t) => x.tags.has(t))) return null;
  if (d.after && (x.p.year ?? 0) < d.after) return null;
  return inTitle;
}

const byYear = (a: Photo, b: Photo) =>
  (a.year ?? 9999) - (b.year ?? 9999) || a.title.localeCompare(b.title, "fr") || a.id.localeCompare(b.id);

function build(photos: Photo[]): Places {
  const defs = JSON.parse(fs.readFileSync(path.join(process.cwd(), "content", "places.json"), "utf-8")) as PlaceDef[];
  const keys: Keys[] = photos.map((p) => ({
    p,
    city: fold(p.city),
    tags: new Set(p.tags.map(fold)),
    title: ` ${fold(p.title)} `,
  }));
  const found = new Map<string, { d: PlaceDef; at: number }[]>();
  const count = new Map<string, number>();
  for (const d of defs) {
    const city = fold(d.city);
    for (const x of keys) {
      const at = find(d, x, city);
      if (at === null) continue;
      found.set(x.p.id, [...(found.get(x.p.id) ?? []), { d, at }]);
      count.set(d.slug, (count.get(d.slug) ?? 0) + 1);
    }
  }
  const kept = defs.filter((d) => (count.get(d.slug) ?? 0) >= MIN_PLACE);
  const keep = new Set(kept.map((d) => d.slug));
  // The subject of a photo: a place its title names, a building before a
  // street, the first one named, then the rarest.
  const order = new Map<string, string[]>();
  const titled = new Map<string, number>();
  found.forEach((list, id) => {
    const l = list.filter((x) => keep.has(x.d.slug));
    if (!l.length) return;
    const rank = (x: { d: PlaceDef; at: number }) => (x.at >= 0 ? 0 : 2) + (WIDE.includes(x.d.kind) ? 1 : 0);
    l.sort((a, b) => rank(a) - rank(b) || a.at - b.at || count.get(a.d.slug)! - count.get(b.d.slug)!);
    order.set(id, l.map((x) => x.d.slug));
    if (l[0].at >= 0) titled.set(id, l.length);
  });

  const sorted = [...photos].sort(byYear);
  const series = new Map<string, Photo[]>(kept.map((d) => [d.slug, []]));
  for (const p of sorted) for (const s of order.get(p.id) ?? []) series.get(s)!.push(p);

  const list: PlaceHub[] = kept.map((d) => {
    const ps = series.get(d.slug)!;
    const years = ps.map((p) => p.year).filter((y): y is number => y != null);
    const mid = years.length ? years[Math.floor(years.length / 2)] : 0;
    // Cover: a photo about this place, with as few others as possible.
    const cost = (p: Photo) =>
      (order.get(p.id)![0] === d.slug ? 0 : 1000) + (titled.get(p.id) ?? 20) * 40 + Math.abs((p.year ?? 1800) - mid);
    const cover = ps.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    const n = new Map<string, number>();
    for (const p of ps) for (const s of order.get(p.id)!) if (s !== d.slug) n.set(s, (n.get(s) ?? 0) + 1);
    return {
      ...d,
      photos: ps,
      from: years.length ? years[0] : null,
      to: years.length ? years[years.length - 1] : null,
      cover,
      near: [...n].map(([slug, c]) => ({ slug, n: c })).sort((a, b) => b.n - a.n || a.slug.localeCompare(b.slug)),
    };
  });
  list.sort((a, b) => b.photos.length - a.photos.length || a.fr.localeCompare(b.fr, "fr"));
  const bySlug = new Map(list.map((h) => [h.slug, h]));
  const of = new Map<string, PlaceHub[]>();
  order.forEach((slugs, id) => of.set(id, slugs.map((s) => bySlug.get(s)!)));
  return { list, bySlug, of };
}

// One matching per state of the archive, shared by the thousands of pages of a build.
let memo: { key: string; places: Places } | null = null;

export async function getPlaces(): Promise<Places> {
  const photos = await getArchive();
  let last = "";
  for (const p of photos) if (p.updatedAt && p.updatedAt > last) last = p.updatedAt;
  const key = `${photos.length} ${last}`;
  if (memo?.key !== key) memo = { key, places: build(photos) };
  return memo.places;
}

export const placeName = (h: PlaceDef, locale: string) => nameIn(h, locale);

export const placeRef = (h: PlaceHub, locale: string): PlaceRef => ({
  slug: h.slug,
  name: nameIn(h, locale),
  n: h.photos.length,
  from: h.from,
  to: h.to,
});

/** `full` adds the texts and the other places, for the viewer. */
export function placePhoto(p: Photo, full?: { of: Places["of"]; self: string }): PlacePhoto {
  const o = full?.of.get(p.id)?.map((h) => h.slug).filter((s) => s !== full.self);
  return {
    id: p.id,
    t: p.title,
    y: p.year,
    ...(p.yearApproximate ? { a: 1 as const } : {}),
    th: p.thumbnailUrl,
    src: p.imageUrl,
    p: photoPath(p),
    c: p.city,
    ...(full && storyOf(p) ? { d: storyOf(p) } : {}),
    ...(full && creditOf(p) ? { so: creditOf(p) } : {}),
    ...(o?.length ? { o } : {}),
  };
}

export async function placeFile(slug: string): Promise<PlaceFile | null> {
  const { bySlug, of } = await getPlaces();
  const h = bySlug.get(slug);
  if (!h) return null;
  return {
    slug,
    photos: h.photos.map((p) => placePhoto(p, { of, self: slug })),
    others: Object.fromEntries(
      h.near.map(({ slug: s }) => {
        const x = bySlug.get(s)!;
        return [s, { fr: x.fr, en: x.en, ar: x.ar, n: x.photos.length }];
      }),
    ),
  };
}

export async function placeIndexFile(): Promise<PlaceIndexFile> {
  const { list, of } = await getPlaces();
  const pos = new Map(list.map((h, i) => [h.slug, i]));
  const ids: PlaceIndexFile["of"] = {};
  of.forEach((hs, id) => {
    ids[id.slice(0, 8).toLowerCase()] = hs.map((h) => pos.get(h.slug)!);
  });
  return {
    places: list.map((h) => ({
      s: h.slug,
      k: h.kind,
      c: h.city,
      fr: h.fr,
      en: h.en,
      ar: h.ar,
      n: h.photos.length,
      f: h.from,
      t: h.to,
      th: h.cover.thumbnailUrl,
      q: searchText(h),
    })),
    of: ids,
  };
}

export const searchText = (h: PlaceDef) =>
  [...new Set([fold(h.fr), fold(h.en), fold(h.ar), fold(h.old), fold(h.city), ...h.alias])].filter(Boolean).join(" | ");

/** Photo of a map building without a page: an archive photo, or a credited free-licence one. */
interface MapPhoto {
  id?: string;
  src?: string;
  th?: string;
  tip?: string;
  who?: string;
  url?: string;
  licence?: string;
  licenceUrl?: string;
}
const mapPhotos = () =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), "content", "art-deco", "map-photos.json"), "utf-8")) as Record<string, MapPhoto>;

/** The art deco maps, each building with the photos we hold of it and a real photo of its own. */
export async function getMapWithPlaces(locale: string): Promise<MapData> {
  const { list } = await getPlaces();
  const by = new Map(list.filter((h) => h.k).map((h) => [h.k, placeRef(h, locale)]));
  const archive = new Map((await getArchive()).map((p) => [p.id, p]));
  const defs = mapPhotos();
  const pre = locale === "en" ? "" : `/${locale}`;
  const m = getMap(locale);
  const items = m.items.map((i) => {
    const place = by.get(i.k);
    if (i.photo) return { ...i, place };
    const d = defs[i.k];
    const p = d?.id ? archive.get(d.id) : undefined;
    if (p)
      return {
        ...i,
        place,
        photo: p.imageUrl,
        thumb: p.thumbnailUrl,
        card: p.thumbnailUrl,
        photoAlt: i.name,
        credits: [{ who: creditOf(p) || "MAPMA", url: pre + photoPath(p), licence: "", licenceUrl: "" }],
      };
    if (d?.src && d.th && d.who && d.url)
      return {
        ...i,
        place,
        photo: d.src,
        thumb: d.th,
        card: d.tip ?? d.src,
        photoAlt: i.name,
        credits: [{ who: d.who, url: d.url, licence: d.licence ?? "", licenceUrl: d.licenceUrl ?? "" }],
      };
    // Every building of the maps shows a real photo: a missing one stops the build.
    throw new Error(`Art deco map: no photo for ${i.k} (${i.name}), see content/art-deco/map-photos.json`);
  });
  return { ...m, items };
}
