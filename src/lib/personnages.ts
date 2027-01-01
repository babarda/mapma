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
  /** Reading of the picture (GLM, then eye): who it shows and whether the face can be seen. */
  basis?: { glm?: { shows?: string; face_clear?: boolean } };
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
  /** Wall cover: img of a picture that shows the person alone, null when none is known (name tile). */
  cover?: string | null;
  /** CSS object-position of the cover in the 4:5 wall frame, default "50% 20%". */
  coverPos?: string;
  /** Cut of the cover picture that frames the person alone (a portrait inset or one numbered man of a group card). */
  coverImg?: { img: string; w: number; h: number };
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

/**
 * The picture shown on the wall. A cover is a portrait: the person alone, face visible.
 * A scene, a crowd or a tent never stands for a person (Badr, 31 Dec: "is this a portrait?").
 * Order: explicit cover, then person alone with a clear face, then person alone; trade and type
 * records may also take a group with clear faces. No portrait: null, the wall shows a name tile.
 */
export function coverOf(p: Personnage): Portrait | null {
  if (p.cover === null) return null;
  if (p.cover) {
    const c = p.photos.find((x) => x.img === p.cover);
    return c ? (p.coverImg ? { ...c, ...p.coverImg } : c) : null;
  }
  const g = (x: Portrait) => x.basis?.glm;
  const alone = (x: Portrait) => g(x)?.shows === "person_alone";
  return (
    p.photos.find((x) => alone(x) && g(x)?.face_clear) ??
    p.photos.find(alone) ??
    (p.category === "types" ? p.photos.find((x) => g(x)?.face_clear) : undefined) ??
    null
  );
}

export const personnageImg = (img: string) => `/personnages/${img}.webp`;

/** The eras of the filter, oldest first. */
export const ERAS: { key: string; from: number; to: number }[] = [
  { key: "alaouites", from: 1600, to: 1859 },
  { key: "reformes", from: 1860, to: 1911 },
  { key: "protectorat", from: 1912, to: 1955 },
  { key: "independance", from: 1956, to: 2000 },
];
