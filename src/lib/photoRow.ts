import type { Photo } from "./types";

// Maps a Supabase `photos` row (snake_case) to the front-end Photo type.
export interface PhotoRow {
  id: string;
  title: string;
  description: string | null;
  image_url: string;
  thumbnail_url: string;
  lng: number;
  lat: number;
  city: string;
  region: string | null;
  year: number | null;
  year_approximate: boolean | null;
  decade: number | null;
  categories: string[] | null;
  tags: string[] | null;
  source: string | null;
  ai_confidence: number | null;
  status: Photo["status"];
  uploader_id: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  kind?: string | null;
  orientation?: string | null;
  photographer?: string | null;
  publisher?: string | null;
  collection?: string | null;
  street?: string | null;
  street_old?: string | null;
  people?: string[] | null;
  trades?: string[] | null;
  // Optional embedded profile from a PostgREST join
  // (`select("*, profiles:uploader_id(username)")`). A to-one relationship
  // returns an object or null, but we tolerate an array just in case.
  profiles?:
    | { username: string | null }
    | { username: string | null }[]
    | null;
}

function uploaderName(r: PhotoRow): string | null {
  const p = r.profiles;
  if (!p) return null;
  const row = Array.isArray(p) ? p[0] : p;
  return row?.username ?? null;
}

export function rowToPhoto(r: PhotoRow): Photo {
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    imageUrl: r.image_url,
    thumbnailUrl: r.thumbnail_url,
    lng: r.lng,
    lat: r.lat,
    city: r.city,
    region: r.region,
    year: r.year,
    yearApproximate: r.year_approximate ?? false,
    decade: r.decade,
    categories: (r.categories ?? []) as Photo["categories"],
    tags: r.tags ?? [],
    source: r.source,
    aiConfidence: r.ai_confidence,
    status: r.status,
    uploader: r.uploader_id,
    uploaderName: uploaderName(r),
    updatedAt: r.updated_at ?? r.created_at ?? null,
    kind: r.kind ?? null,
    orientation: r.orientation ?? null,
    photographer: r.photographer ?? null,
    publisher: r.publisher ?? null,
    collection: r.collection ?? null,
    street: r.street ?? null,
    street_old: r.street_old ?? null,
    people: r.people ?? [],
    trades: r.trades ?? [],
  };
}
