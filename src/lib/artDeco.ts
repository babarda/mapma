import "server-only";

import fs from "node:fs";
import path from "node:path";
import { cache } from "react";

import { getIndex } from "./archive";
import { slugify } from "./seo";
import type { Photo } from "./types";

// Art deco section. One JSON file per building in content/art-deco/: edit the
// file, run scripts/art_deco_images.py, push. The archive photos under each
// building are read from the live archive by tag, so they grow on their own.

export interface Credit {
  who: string;
  url: string;
  licence: string;
  licenceUrl: string;
}
export interface Figure {
  img: string;
  cap: string;
  credit?: Credit;
}
export interface TextBlock {
  h?: string;
  p: string[];
}
export interface Look {
  img: string;
  box: number[];
  text: string;
}
export interface Paper {
  img: string;
  title: string;
  date: string;
  text: string;
}
/** A sourced line: the note gives the short source (author, title, year, page). */
export interface Sourced {
  note: string;
}
export interface IdentityRow extends Sourced {
  label: string;
  value: string;
}
/** A dated event. The date stays free French text: "vers 1932", "années 1970". */
export interface DatedRow extends Sourced {
  date: string;
  text: string;
}
export interface Person extends Sourced {
  role: string;
  name: string;
  text: string;
}
export interface ArchiBlock extends Sourced {
  title: string;
  text: string;
}
export interface Site {
  text: ({ p: string } & Sourced)[];
  figures: ({ label: string; value: string } & Sourced)[];
}
export interface Drawing {
  title: string;
  content: string;
}
export type Ref = { t: string; u?: string };
export interface Bibliography {
  presse: Ref[];
  livres: Ref[];
  web: Ref[];
}
/** Inventory of every picture found. Only public=true pictures are shown. */
export interface ImageEntry {
  file: string;
  caption: string;
  credit: string;
  date: string;
  rights: string;
  public: boolean;
}
export interface Building {
  slug: string;
  name: string;
  architect: string;
  years: string;
  address: string;
  updated: string;
  summary: string;
  tags: string[];
  sky: { img: string; pos: string; grow: number; height: number; shape: number };
  facts: [string, string][];
  lead: Figure & { p: string[] };
  rows: (Figure | TextBlock)[][];
  look: Look[];
  documents: Paper[];
  sources: Ref[];
  // Reference dossier (27 Dec 2026). Optional: a building without them keeps the short page.
  identity?: IdentityRow[];
  chronology?: DatedRow[];
  people?: Person[];
  architecture?: ArchiBlock[];
  site?: Site;
  drawings?: Drawing[];
  life?: DatedRow[];
  today?: ({ text: string } & Sourced)[];
  memories?: string[];
  bibliography?: Bibliography;
  images?: ImageEntry[];
  /** Photographers of pictures that carry no free licence, shown with the sources. */
  photo_credits?: string[];
}
export interface ArtDecoIndex {
  intro: string;
  buildings: string[];
  papers: { slug: string; img: string; title: string; date: string }[];
}

const DIR = path.join(process.cwd(), "content", "art-deco");
// French punctuation and thousands stay on the line of the word they follow.
const NBSP = "\\u00a0";
const french = (s: string) =>
  s
    .replace(/ ([:;?!»])/g, `${NBSP}$1`)
    .replace(/« /g, `«${NBSP}`)
    .replace(/(\d) (\d{3})(?!\d)/g, `$1${NBSP}$2`);
const read = <T>(name: string): T =>
  JSON.parse(french(fs.readFileSync(path.join(DIR, `${name}.json`), "utf-8"))) as T;

export const getSection = cache(() => read<ArtDecoIndex>("index"));
export const getSizes = cache(() => read<Record<string, [number, number]>>("images"));
export const getBuildings = cache(() => getSection().buildings.map((s) => read<Building>(s)));

export const imageUrl = (name: string) => `/images/art-deco/${name}.jpg`;
/** Name of an inventory picture in public/images/art-deco/ (always saved as .jpg). */
export const imageKey = (file: string) => file.replace(/\.[a-z0-9]+$/i, "");
export const plain = (s: string) => s.replace(/\*/g, "");

const tagKey = (s: string) => slugify(s.replace(/[œŒ]/g, "oe"));

/** Archive photos of a building, and its subject page when it has one. */
export async function archivePhotosOf(b: Building): Promise<{ photos: Photo[]; topic?: string }> {
  const idx = await getIndex();
  const keys = new Set(b.tags.map(tagKey));
  const photos = idx.photos
    .filter((p) => slugify(p.city || "") === "casablanca" && p.tags.some((t) => keys.has(tagKey(t))))
    .sort((x, y) => (x.year ?? 9999) - (y.year ?? 9999) || x.title.localeCompare(y.title, "fr"));
  const topic = idx.topics.find((h) => keys.has(tagKey(h.name)))?.slug;
  return { photos, topic };
}

// ---------- the three maps (volumes, plan, 1915-1955) ----------
// content/art-deco/map.json carries the 40 buildings of the district. The ten
// with a dossier take their name, architect and text from their own file.

interface MapItem {
  k: string;
  short: string;
  listed: boolean;
  c: [number, number];
  top: number;
  tip: [number, number];
  az: number;
  foot: number[][];
  kind?: string;
  s?: number;
  e?: number;
  date?: string;
  /** The end of the works is not settled: `date` is printed instead of a year. */
  about?: boolean;
  name?: string;
  architect?: string;
  address?: string;
  fact?: string;
  slug?: string;
  n: number;
  walk: number;
}
interface MapFile {
  items: MapItem[];
  walks: { name: string; m: number; line: number[] }[];
  streets: { n: string; a: [number, number]; b: [number, number] }[];
}

/** Two or more names on one line, except the brothers Suraqui who signed together. */
const architectsOf = (s: string) =>
  s === "Joseph et Elias Suraqui" ? [s] : s.split(/, | et /).map((x) => x.trim()).filter(Boolean);

/** Licences of the pictures shown, one per photographer. */
const creditsOf = (b: Building, shown: string[]) => {
  const by = new Map<string, Credit>();
  for (const f of [b.lead, ...b.rows.flat()]) if ("img" in f && f.credit && shown.includes(f.img)) by.set(f.credit.who, f.credit);
  return [...by.values()];
};

/** English and Arabic wording of the maps, keyed like map.json. French has none. */
interface MapWords {
  names: Record<string, string>;
  streets: Record<string, string>;
  walks: string[];
  items: Record<string, { short: string; name: string; date?: string; address?: string; text?: string; facts?: [string, string][]; alt?: string }>;
}
// A range such as 1934-1935 keeps its order inside an Arabic sentence.
const isolate = <T>(x: T): T => JSON.parse(JSON.stringify(x).replace(/\d+-\d+/g, "\u2066$&\u2069")) as T;
const wordsOf = (locale: string): MapWords | null => {
  if (locale !== "en" && locale !== "ar") return null;
  const w = JSON.parse(fs.readFileSync(path.join(DIR, `map.${locale}.json`), "utf-8")) as MapWords;
  return locale === "ar" ? isolate(w) : w;
};
const AND: Record<string, [string, string]> = { fr: [", ", " et "], en: [", ", " and "], ar: ["، ", " و"] };

export const getMap = cache((locale: string) => {
  const m = read<MapFile>("map");
  const w = wordsOf(locale);
  const [comma, and] = AND[locale] ?? AND.fr;
  const by = new Map(getBuildings().map((b) => [b.slug, b]));
  const items = m.items.map((i) => {
    const b = i.slug ? by.get(i.slug) : undefined;
    const o = w?.items[i.k];
    const signed = b?.architect ?? i.architect ?? "";
    const architects = (signed ? architectsOf(signed) : []).map((a) => w?.names[a] ?? a);
    const architect = architects.length > 1 ? architects.slice(0, -1).join(comma) + and + architects[architects.length - 1] : architects[0] ?? "";
    const facts = b ? b.facts.filter(([l]) => !/^(Architectes?|Protection)$/.test(l)).slice(0, 4) : [];
    const date = o?.date ?? (i.date && locale === "ar" ? isolate(i.date) : i.date);
    const pictures = b
      ? b.rows
          .flat()
          .filter((r): r is Figure => "img" in r)
          .map((r) => r.img)
          .filter((x) => x !== b.lead.img)
          .slice(0, 3)
      : [];
    return {
      ...i,
      short: o?.short ?? i.short,
      name: o?.name ?? b?.name ?? i.name ?? i.short,
      date,
      architect,
      architects,
      /** Last names of the two who sign most often, for the small cards. */
      signed: architect.replace(/(Marius|Jean|ماريوس|جان) /g, ""),
      /** Architect and date on one line. */
      line: [architect, date].filter(Boolean).join(comma),
      address: o?.address ?? b?.address ?? i.address ?? "",
      text: o?.text ?? b?.summary ?? i.fact ?? "",
      facts: o?.facts ?? facts,
      /** The facts already carry a date. */
      dated: facts.some(([l]) => /^(Dates?|Chantier|Ouverture)$/.test(l)),
      photo: b ? imageUrl(b.lead.img) : "",
      photoAlt: b ? plain(o?.alt ?? b.lead.cap) : "",
      pictures: pictures.map(imageUrl),
      credits: b ? creditsOf(b, [b.lead.img, ...pictures]) : [],
    };
  });
  return {
    items,
    walks: m.walks.map((x, n) => ({ ...x, name: w?.walks[n] ?? x.name })),
    streets: m.streets.map((s) => ({ ...s, n: w?.streets[s.n] ?? s.n })),
  };
});

export type MapBuilding = ReturnType<typeof getMap>["items"][number];
export type MapData = ReturnType<typeof getMap>;
