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
  sources: { t: string; u?: string }[];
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
