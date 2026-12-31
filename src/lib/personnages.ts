import "server-only";

import fs from "node:fs";
import path from "node:path";
import { cache } from "react";

// Personnages section (portrait wall). One JSON file per person in content/personnages/,
// pictures in public/personnages/. Built by photo_pipeline/mapma_batch/personnages/build_content.py.
// Author: Badr Abardazzou, 2026-12-30.

export type Category = "sultan" | "prince" | "caid" | "vizir" | "independance" | "types";
// "types": unnamed typical portraits (water seller, guard, musician...), one record per trade or type (Badr, 30 Dec).
export const CATEGORIES: Category[] = ["sultan", "prince", "caid", "vizir", "independance", "types"];

export interface Credit {
  who: string;
  url: string;
  licence: string;
  licenceUrl?: string;
}
export interface Portrait {
  img: string;
  w: number;
  h: number;
  cap: string;
  date?: string;
  year?: number;
  kind: "photo" | "painting" | "engraving" | "postcard";
  credit: Credit;
}
export interface Personnage {
  slug: string;
  name: string;
  nameAr?: string;
  category: Category;
  role: string;
  born?: string;
  died?: string;
  /** Free French text for the card: "règne 1672 à 1727", "1870 à 1956". */
  span: string;
  /** Era used by the filter: the year the person became prominent. */
  era: number;
  summary: string;
  facts: [string, string][];
  sources: { label: string; url: string }[];
  photos: Portrait[];
  updated: string;
}

const DIR = path.join(process.cwd(), "content", "personnages");

export const getPersonnages = cache((): Personnage[] => {
  if (!fs.existsSync(DIR)) return [];
  return fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith(".json") && !f.startsWith("_"))
    .map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) as Personnage)
    .filter((p) => p.photos.length > 0)
    .sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.era - b.era);
});

export const getPersonnage = (slug: string) => getPersonnages().find((p) => p.slug === slug);

export const personnageImg = (img: string) => `/personnages/${img}.webp`;

/** The eras of the filter, oldest first. */
export const ERAS: { key: string; from: number; to: number }[] = [
  { key: "alaouites", from: 1600, to: 1859 },
  { key: "reformes", from: 1860, to: 1911 },
  { key: "protectorat", from: 1912, to: 1955 },
  { key: "independance", from: 1956, to: 2000 },
];
