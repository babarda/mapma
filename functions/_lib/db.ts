// Port of src/lib/db.ts for Cloudflare Pages Functions. Same tables, same
// columns, same values. Only the Supabase branches are kept: the dev JSON
// fallback needs a disk, which Workers do not have.
import { rowToPhoto, type PhotoRow } from "../../src/lib/photoRow";
import type { AdminPhotoUpdate } from "../../src/lib/schemas";
import { canonicalizeCities } from "../../src/lib/seo";
import type { Comment, Photo } from "../../src/lib/types";
import { hasSupabaseAdmin, type Env } from "./env";
import { deleteImage, keyFromUrl } from "./storage";
import { getSupabaseAdmin } from "./supabase";

const PHOTO_SELECT = "*, profiles:uploader_id(username)";

function admin(env: Env) {
  const sb = getSupabaseAdmin(env);
  if (!sb) throw new Error("Database not configured");
  return sb;
}

// Supabase caps every response at 1,000 rows (max-rows), whatever .limit() asks:
// read in pages until a short page comes back.
const PAGE = 1000;
async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{
    data: unknown;
    error: { message: string } | null;
  }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < PAGE) return rows;
  }
}

export interface NewPhoto {
  title: string;
  description: string;
  imageUrl: string;
  thumbnailUrl: string;
  lng: number;
  lat: number;
  city: string;
  region: string | null;
  year: number | null;
  yearApproximate: boolean;
  categories: string[];
  tags: string[];
  source: string | null;
  aiConfidence: number | null;
  uploaderId: string | null;
}

// ---------------------------------------------------------------------------
// Archive snapshot on R2 (same key, same {at, photos} body as the Next build).
// ---------------------------------------------------------------------------
export const SNAPSHOT_KEY = "archive/verified-photos.json";
const SNAPSHOT_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const MEMO_MS = 5 * 60 * 1000;
let memo: { at: number; photos: Photo[] } | null = null;

async function readSnapshot(env: Env): Promise<Photo[] | null> {
  if (!env.IMAGES) return null;
  try {
    const obj = await env.IMAGES.get(SNAPSHOT_KEY);
    if (!obj) return null;
    const body = await obj.json<{ at: number; photos: Photo[] }>();
    if (!body?.photos || Date.now() - body.at > SNAPSHOT_MAX_AGE_MS) return null;
    return body.photos;
  } catch {
    return null;
  }
}

/** Drop the R2 snapshot and the isolate copy; the next read rebuilds it. */
export async function invalidateArchiveSnapshot(env: Env): Promise<void> {
  memo = null;
  try {
    await deleteImage(env, SNAPSHOT_KEY);
  } catch {
    /* absent: nothing to drop */
  }
}

export async function listVerifiedPhotos(env: Env): Promise<Photo[]> {
  if (!hasSupabaseAdmin(env)) return [];
  if (memo && Date.now() - memo.at < MEMO_MS) return memo.photos;
  let photos = await readSnapshot(env);
  if (!photos) {
    photos = await readVerifiedFromDb(env);
    if (env.IMAGES) {
      try {
        await env.IMAGES.put(SNAPSHOT_KEY, JSON.stringify({ at: Date.now(), photos }), {
          httpMetadata: { contentType: "application/json" },
        });
      } catch {
        /* R2 write failed: serve the DB read, retry next time */
      }
    }
  }
  memo = { at: Date.now(), photos };
  return photos;
}

async function readVerifiedFromDb(env: Env): Promise<Photo[]> {
  const sb = admin(env);
  const rows = await readAll<PhotoRow>((from, to) =>
    sb
      .from("photos")
      .select(PHOTO_SELECT)
      .eq("status", "verified")
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to),
  );
  return canonicalizeCities(rows.map(rowToPhoto));
}

// A deleted row leaves nothing to read in the database, so the id is noted on
// R2: the map page drops it until the next rebuild. Kept 90 days, the oldest
// build date /api/photo-changes accepts.
const DELETED_KEY = "archive/deleted-photos.json";
const DELETED_KEEP_MS = 90 * 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function readDeleted(env: Env): Promise<{ id: string; at: number }[]> {
  if (!env.IMAGES) return [];
  const obj = await env.IMAGES.get(DELETED_KEY);
  return obj ? await obj.json<{ id: string; at: number }[]>() : [];
}

async function recordDeleted(env: Env, id: string): Promise<void> {
  if (!env.IMAGES) return;
  try {
    const now = Date.now();
    const kept = (await readDeleted(env)).filter((d) => d.id !== id && now - d.at < DELETED_KEEP_MS);
    await env.IMAGES.put(DELETED_KEY, JSON.stringify([...kept, { id, at: now }]), {
      httpMetadata: { contentType: "application/json" },
    });
  } catch {
    /* the photo is deleted: the next rebuild drops it from the map */
  }
}

/** Rows touched since a date: verified ones in full, the others by id only. */
export async function listPhotoChanges(
  env: Env,
  since: string,
): Promise<{ photos: Photo[]; removed: string[] }> {
  if (!hasSupabaseAdmin(env)) return { photos: [], removed: [] };
  const sb = admin(env);
  const rows = await readAll<PhotoRow>((from, to) =>
    sb
      .from("photos")
      .select(PHOTO_SELECT)
      .gt("updated_at", since)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to),
  );
  const deleted = (await readDeleted(env).catch(() => [])).filter((d) => d.at > Date.parse(since));
  return {
    photos: rows.filter((r) => r.status === "verified").map(rowToPhoto),
    removed: [
      ...rows.filter((r) => r.status !== "verified").map((r) => r.id),
      ...deleted.map((d) => d.id),
    ],
  };
}

/** True when a verified photo has an id starting with these 8 hex digits. */
export async function hasVerifiedPrefix(env: Env, prefix: string): Promise<boolean> {
  if (!hasSupabaseAdmin(env) || !/^[0-9a-f]{8}$/.test(prefix)) return false;
  const { data, error } = await admin(env)
    .from("photos")
    .select("id")
    .eq("status", "verified")
    .gte("id", `${prefix}-0000-0000-0000-000000000000`)
    .lte("id", `${prefix}-ffff-ffff-ffff-ffffffffffff`)
    .limit(1);
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export async function listPhotosByUploader(env: Env, uploaderId: string): Promise<Photo[]> {
  if (!hasSupabaseAdmin(env)) return [];
  const sb = admin(env);
  const rows = await readAll<PhotoRow>((from, to) =>
    sb
      .from("photos")
      .select("*")
      .eq("uploader_id", uploaderId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to),
  );
  return rows.map(rowToPhoto);
}

// Same insert as src/lib/db.ts insertPhoto: every column, status verified.
export async function insertPhoto(env: Env, input: NewPhoto): Promise<Photo> {
  const sb = admin(env);
  if (input.uploaderId) {
    // Ensure a profile row exists to satisfy the FK.
    await sb.from("profiles").upsert({ id: input.uploaderId }, { onConflict: "id" });
  }
  const { data, error } = await sb
    .from("photos")
    .insert({
      title: input.title,
      description: input.description,
      image_url: input.imageUrl,
      thumbnail_url: input.thumbnailUrl,
      lng: input.lng,
      lat: input.lat,
      city: input.city,
      region: input.region,
      year: input.year,
      year_approximate: input.yearApproximate,
      categories: input.categories,
      tags: input.tags,
      source: input.source,
      ai_confidence: input.aiConfidence,
      status: "verified",
      uploader_id: input.uploaderId,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return rowToPhoto(data as PhotoRow);
}

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------
interface CommentRow {
  id: string;
  photo_id: string;
  author_name: string | null;
  body: string;
  created_at: string;
}

function rowToComment(r: CommentRow): Comment {
  return {
    id: r.id,
    photoId: r.photo_id,
    authorName: r.author_name,
    body: r.body,
    createdAt: r.created_at,
  };
}

export async function listComments(env: Env, photoId: string): Promise<Comment[]> {
  if (!hasSupabaseAdmin(env)) return [];
  const { data, error } = await admin(env)
    .from("comments")
    .select("id, photo_id, author_name, body, created_at")
    .eq("photo_id", photoId)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) throw new Error(error.message);
  return (data as CommentRow[]).map(rowToComment);
}

export async function insertComment(
  env: Env,
  input: { photoId: string; authorId: string | null; authorName: string | null; body: string },
): Promise<Comment> {
  const { data, error } = await admin(env)
    .from("comments")
    .insert({
      photo_id: input.photoId,
      author_id: input.authorId,
      author_name: input.authorName,
      body: input.body,
    })
    .select("id, photo_id, author_name, body, created_at")
    .single();
  if (error) throw new Error(error.message);
  return rowToComment(data as CommentRow);
}

// ---------------------------------------------------------------------------
// Profiles
// ---------------------------------------------------------------------------
export async function getDisplayName(env: Env, userId: string): Promise<string | null> {
  if (!hasSupabaseAdmin(env)) return null;
  const { data, error } = await admin(env)
    .from("profiles")
    .select("username")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.username as string | null) ?? null;
}

export async function setDisplayName(
  env: Env,
  userId: string,
  username: string | null,
): Promise<string | null> {
  if (!hasSupabaseAdmin(env)) return username;
  const { data, error } = await admin(env)
    .from("profiles")
    .upsert({ id: userId, username }, { onConflict: "id" })
    .select("username")
    .single();
  if (error) throw new Error(error.message);
  return (data?.username as string | null) ?? null;
}

export async function getUserRole(env: Env, userId: string): Promise<string | null> {
  if (!hasSupabaseAdmin(env)) return null;
  const { data, error } = await admin(env)
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.role as string | null) ?? null;
}

export async function isAdmin(env: Env, userId: string): Promise<boolean> {
  return (await getUserRole(env, userId)) === "admin";
}

export async function setUserRole(env: Env, userId: string, role: string): Promise<string> {
  const { data, error } = await admin(env)
    .from("profiles")
    .upsert({ id: userId, role }, { onConflict: "id" })
    .select("role")
    .single();
  if (error) throw new Error(error.message);
  return (data?.role as string) ?? role;
}

export interface AdminAccount {
  id: string;
  email: string | null;
  username: string | null;
  role: string;
  photoCount: number;
  createdAt: string;
  lastSignInAt: string | null;
}

export async function listAccounts(env: Env): Promise<AdminAccount[]> {
  if (!hasSupabaseAdmin(env)) return [];
  const sb = admin(env);

  const { data: usersData, error: usersErr } = await sb.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (usersErr) throw new Error(usersErr.message);
  const users = usersData.users;

  const { data: profs, error: profErr } = await sb.from("profiles").select("id, username, role");
  if (profErr) throw new Error(profErr.message);
  const profMap = new Map(
    (profs as { id: string; username: string | null; role: string | null }[]).map((p) => [p.id, p]),
  );

  const photoRows = await readAll<{ uploader_id: string | null }>((from, to) =>
    sb.from("photos").select("uploader_id").order("id", { ascending: true }).range(from, to),
  );
  const photoCounts = new Map<string, number>();
  for (const row of photoRows) {
    if (!row.uploader_id) continue;
    photoCounts.set(row.uploader_id, (photoCounts.get(row.uploader_id) ?? 0) + 1);
  }

  return users
    .map((u) => {
      const prof = profMap.get(u.id);
      return {
        id: u.id,
        email: u.email ?? null,
        username: prof?.username ?? null,
        role: prof?.role ?? "member",
        photoCount: photoCounts.get(u.id) ?? 0,
        createdAt: u.created_at,
        lastSignInAt: u.last_sign_in_at ?? null,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// ---------------------------------------------------------------------------
// Admin photo management
// ---------------------------------------------------------------------------
export async function listAllPhotos(env: Env): Promise<Photo[]> {
  if (!hasSupabaseAdmin(env)) return [];
  const sb = admin(env);
  const rows = await readAll<PhotoRow>((from, to) =>
    sb
      .from("photos")
      .select(PHOTO_SELECT)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to),
  );
  return rows.map(rowToPhoto);
}

export async function updatePhotoAdmin(
  env: Env,
  id: string,
  fields: AdminPhotoUpdate,
): Promise<Photo | null> {
  if (!UUID.test(id)) return null;
  const sb = admin(env);
  const patch: Record<string, unknown> = {};
  if (fields.title !== undefined) patch.title = fields.title;
  if (fields.description !== undefined) patch.description = fields.description;
  if (fields.city !== undefined) patch.city = fields.city;
  if (fields.region !== undefined) patch.region = fields.region;
  if (fields.lng !== undefined) patch.lng = fields.lng;
  if (fields.lat !== undefined) patch.lat = fields.lat;
  if (fields.year !== undefined) patch.year = fields.year;
  if (fields.yearApproximate !== undefined) patch.year_approximate = fields.yearApproximate;
  if (fields.categories !== undefined) patch.categories = fields.categories;
  if (fields.tags !== undefined) patch.tags = fields.tags;
  if (fields.source !== undefined) patch.source = fields.source;
  if (fields.status !== undefined) patch.status = fields.status;
  patch.updated_at = new Date().toISOString();

  const { data, error } = await sb
    .from("photos")
    .update(patch)
    .eq("id", id)
    .select(PHOTO_SELECT)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? rowToPhoto(data as PhotoRow) : null;
}

export async function deletePhotoById(env: Env, id: string): Promise<void> {
  const sb = admin(env);
  const { data, error } = await sb
    .from("photos")
    .select("image_url, thumbnail_url")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return;

  const { error: delErr } = await sb.from("photos").delete().eq("id", id);
  if (delErr) throw new Error(delErr.message);
  await recordDeleted(env, id);

  for (const url of [data.image_url as string, data.thumbnail_url as string]) {
    const key = url ? keyFromUrl(url) : null;
    if (key) {
      try {
        await deleteImage(env, key);
      } catch {
        /* leave orphaned object rather than fail the delete */
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Static rebuild trigger (replaces revalidateTag("photos")).
// ---------------------------------------------------------------------------
export async function requestRebuild(env: Env): Promise<void> {
  const token = env.GITHUB_DISPATCH_TOKEN;
  if (!token) return;
  const repo = env.GITHUB_REPO || "babarda/mapma";
  try {
    await fetch(`https://api.github.com/repos/${repo}/dispatches`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/vnd.github+json",
        "content-type": "application/json",
        "user-agent": "mapma-pages-functions",
        "x-github-api-version": "2022-11-28",
      },
      body: JSON.stringify({ event_type: "rebuild" }),
    });
  } catch {
    /* rebuild trigger is best effort */
  }
}
