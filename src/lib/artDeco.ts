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
  where: string;
}
export interface Archive {
  holder: string;
  items: string[];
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
  open_questions?: string[];
  archives?: Archive[];
  bibliography?: Bibliography;
  images?: ImageEntry[];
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
