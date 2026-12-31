// Core domain types for MAPMA. These mirror the Supabase schema in
// supabase/migrations/0001_init.sql so the front end and DB stay in sync.

export type VerificationStatus = "draft" | "pending" | "verified" | "flagged";

export const CATEGORIES = [
  "Architecture",
  "Daily Life",
  "Markets",
  "Railways",
  "Ports",
  "Colonial Era",
  "Independence Era",
  "Amazigh Heritage",
  "Jewish Heritage",
  "Cinema",
  "Transportation",
  "Family Archives",
] as const;

export type Category = (typeof CATEGORIES)[number];

export interface Photo {
  id: string;
  title: string;
  description: string | null;
  imageUrl: string;
  thumbnailUrl: string;
  /** WGS84 longitude / latitude. */
  lng: number;
  lat: number;
  city: string;
  region: string | null;
  /** Best-estimate year; decade is derived for filtering. */
  year: number | null;
  /** True when the year is an approximation (circa), not exact. */
  yearApproximate: boolean;
  decade: number | null;
  categories: Category[];
  tags: string[];
  /** Provenance / credit line, e.g. an archive name. */
  source: string | null;
  /** 0..1 confidence reported by the AI for its suggestions. */
  aiConfidence: number | null;
  status: VerificationStatus;
  uploader: string | null;
  /** Public display name of the contributor (profiles.username), or null. */
  uploaderName: string | null;
  /** ISO timestamp of the last change (sitemap lastmod), when known. */
  updatedAt?: string | null;
  // Shared facets (migration 0007, filled by scripts/facets/fill.mjs).
  /** "photographie" or "carte-postale". */
  kind?: string | null;
  /** "portrait", "paysage" or "carre", measured on the image. */
  orientation?: string | null;
  photographer?: string | null;
  publisher?: string | null;
  /** Collection or series printed on the card. */
  collection?: string | null;
  /** Today's street name (OSM), from content/facets/streets.json. */
  street?: string | null;
  /** The street name as printed on the photo, when it differs. */
  street_old?: string | null;
  /** Slugs of content/facets/vocab.json people. */
  people?: string[];
  /** Slugs of content/facets/vocab.json trades. */
  trades?: string[];
}

export interface Comment {
  id: string;
  photoId: string;
  /** Public display name; null renders as "Anonymous". */
  authorName: string | null;
  body: string;
  /** ISO timestamp. */
  createdAt: string;
}
