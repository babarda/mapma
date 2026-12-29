// Shapes and helpers of the places catalogue, safe in client components.

export const PLACE_KINDS = [
  "hotel",
  "immeuble",
  "villa",
  "loisirs",
  "commerce",
  "culte",
  "public",
  "ecole",
  "monument",
  "port",
  "place",
  "rue",
  "quartier",
] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

/** A place as the pages link to it, in the language of the page. */
export interface PlaceRef {
  slug: string;
  name: string;
  n: number;
  from: number | null;
  to: number | null;
}

/** One photo of a series, with what the viewer needs. */
export interface PlacePhoto {
  id: string;
  t: string;
  y: number | null;
  /** The year is an estimate. */
  a?: 1;
  th: string;
  src: string;
  /** Path of the photo page, without the language. */
  p: string;
  c: string;
  /** Description and credit line. */
  d?: string;
  so?: string;
  /** Other places on the same photo. */
  o?: string[];
}

type Names = { fr: string; en: string; ar: string };

/** /data/places/<slug>.json */
export interface PlaceFile {
  slug: string;
  photos: PlacePhoto[];
  /** Names and counts of the places quoted in `o`. */
  others: Record<string, Names & { n: number }>;
}

/** /data/places/index.json: every place, and the places of every photo. */
export interface PlaceIndexFile {
  places: (Names & {
    s: string;
    k: PlaceKind;
    c: string;
    n: number;
    f: number | null;
    t: number | null;
    th: string;
    /** Words the search looks into. */
    q: string;
  })[];
  /** First 8 characters of the photo id -> positions in `places`, best first. */
  of: Record<string, number[]>;
}

export const nameIn = (x: Names, locale: string) => (locale === "ar" ? x.ar : locale === "fr" ? x.fr : x.en);

/** Text without accents, capitals or punctuation: "Hôtel d'Excelsior" -> "hotel d excelsior". */
export function fold(s: string | null | undefined): string {
  return (s ?? "")
    .replace(/[œŒ]/g, "oe")
    .replace(/[æÆ]/g, "ae")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Every word typed is somewhere in the (folded) text. */
export const hasWords = (text: string, words: string[]) => words.every((w) => text.includes(w));
